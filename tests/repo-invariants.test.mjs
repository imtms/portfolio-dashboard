import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { test } from "node:test";

const root = process.cwd();

function readText(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...walkFiles(full));
    else results.push(full);
  }
  return results;
}

test("Dockerfile.browser.dev Playwright version matches package-lock.json", () => {
  const lockfile = JSON.parse(readText("package-lock.json"));
  const lockedVersion = lockfile.packages?.["node_modules/@playwright/test"]?.version;
  assert.ok(lockedVersion, "package-lock.json must lock @playwright/test");

  const dockerfile = readText("Dockerfile.browser.dev");
  const match = dockerfile.match(/playwright@([0-9]+\.[0-9]+\.[0-9]+)/);
  assert.ok(match, "Dockerfile.browser.dev must pin an explicit playwright@<version>");
  assert.equal(
    match[1],
    lockedVersion,
    `Dockerfile.browser.dev pins playwright@${match[1]}, but package-lock.json locks ${lockedVersion}`,
  );
});

test("compose.dev.yaml isolates container node_modules and .next volumes with nocopy", () => {
  const compose = readText("compose.dev.yaml");
  assert.match(compose, /target:\s*\/workspace\/node_modules[\s\S]*?nocopy:\s*true/);
  assert.match(compose, /target:\s*\/workspace\/\.next[\s\S]*?nocopy:\s*true/);
});

test("vercel.json uses schedules (not legacy crons) targeting real API routes", () => {
  const vercel = JSON.parse(readText("vercel.json"));
  assert.equal(vercel.crons, undefined, "Use vercel.json schedules instead of legacy crons");
  assert.ok(vercel.schedules && Object.keys(vercel.schedules).length > 0, "vercel.json must define schedules");

  for (const [name, schedule] of Object.entries(vercel.schedules)) {
    assert.ok(schedule.path?.startsWith("/api/"), `Schedule ${name} must target an /api/ path`);
    const routeFile = path.join(root, "src", "pages", `${schedule.path.slice(1)}.js`);
    assert.ok(fs.existsSync(routeFile), `Schedule ${name} target ${schedule.path} must exist at ${routeFile}`);
    assert.equal(schedule.requestMethod, "GET", `Schedule ${name} must use GET matching the handler`);
  }
});

test("server-only secrets are never referenced via NEXT_PUBLIC_ environment variables", () => {
  const forbidden = /\bNEXT_PUBLIC_(?:CRON_SECRET|ACCESS_TOKEN|AUTH_API_ENDPOINT|HOLDINGS_API_ENDPOINT|PERFORMANCE_API_ENDPOINT|WECHAT_APP_SECRET)\b/;
  for (const file of walkFiles(path.join(root, "src"))) {
    const content = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(content, forbidden, `${path.relative(root, file)} must not reference server secrets as NEXT_PUBLIC_`);
  }
});

test("all internal Next.js <Link href> paths in src/ resolve to real pages", () => {
  const pagesDir = path.join(root, "src", "pages");
  const routeFiles = walkFiles(pagesDir)
    .filter((file) => /\.(js|jsx|ts|tsx)$/.test(file))
    .map((file) => {
      const rel = path.relative(pagesDir, file).replace(/\.(js|jsx|ts|tsx)$/, "");
      if (rel === "index") return "/";
      return `/${rel.replace(/\/index$/, "")}`;
    });

  const staticRoutes = new Set(routeFiles.filter((route) => !route.includes("[")));
  const dynamicMatchers = routeFiles
    .filter((route) => route.includes("["))
    .map((route) => new RegExp(`^${route.replace(/\[[^\]]+\]/g, "[^/]+")}$`));

  const linkRegex = /<Link\b[^>]*\bhref="(\/[^"#?]*)/g;
  for (const file of walkFiles(path.join(root, "src"))) {
    if (!/\.(js|jsx|ts|tsx)$/.test(file)) continue;
    const content = fs.readFileSync(file, "utf8");
    for (const match of content.matchAll(linkRegex)) {
      const href = match[1];
      const resolved = staticRoutes.has(href) || dynamicMatchers.some((re) => re.test(href));
      assert.ok(resolved, `${path.relative(root, file)} links to nonexistent internal route "${href}"`);
    }
  }
});

test("package.json node script targets exist on disk", () => {
  const pkg = JSON.parse(readText("package.json"));
  for (const [name, command] of Object.entries(pkg.scripts || {})) {
    const match = command.match(/^node\s+([^\s*]+\.[cm]?js)\b/);
    if (match) {
      assert.ok(
        fs.existsSync(path.join(root, match[1])),
        `package.json script "${name}" references missing file "${match[1]}"`,
      );
    }
  }
});

test("every API route rejects unsupported methods with 405, Allow, private no-store, and no secret leakage", async () => {
  const apiDir = path.join(root, "src", "pages", "api");
  const apiFiles = walkFiles(apiDir).filter((file) => /\.(js|mjs)$/.test(file));
  assert.ok(apiFiles.length > 0, "expected at least one API route");

  const sentinelCron = "sentinel-cron-secret-value-999";
  const sentinelToken = "sentinel-access-token-value-888";
  const prevCron = process.env.CRON_SECRET;
  const prevToken = process.env.ACCESS_TOKEN;
  process.env.CRON_SECRET = sentinelCron;
  process.env.ACCESS_TOKEN = sentinelToken;

  try {
    for (const file of apiFiles) {
      const mod = await import(pathToFileURL(file).href);
      const handler = mod.default;
      assert.equal(typeof handler, "function", `${path.relative(root, file)} must export a default handler`);

      for (const method of ["PUT", "PATCH", "DELETE", "OPTIONS"]) {
        const res = {
          statusCode: null,
          headers: {},
          body: null,
          setHeader(key, value) { this.headers[key.toLowerCase()] = value; },
          status(code) { this.statusCode = code; return this; },
          json(payload) { this.body = payload; return this; },
          end(payload) { this.body = payload; return this; },
        };
        await handler({ method, query: {}, headers: {} }, res);
        const rel = path.relative(root, file);
        assert.equal(res.statusCode, 405, `${rel} must return 405 for ${method}`);
        assert.ok(res.headers.allow, `${rel} must set Allow header on 405 for ${method}`);
        assert.equal(res.headers["cache-control"], "private, no-store", `${rel} must set Cache-Control: private, no-store on ${method}`);
        const serialized = JSON.stringify({ headers: res.headers, body: res.body });
        assert.ok(!serialized.includes(sentinelCron), `${rel} leaked CRON_SECRET`);
        assert.ok(!serialized.includes(sentinelToken), `${rel} leaked ACCESS_TOKEN`);
      }
    }
  } finally {
    if (prevCron === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = prevCron;
    if (prevToken === undefined) delete process.env.ACCESS_TOKEN;
    else process.env.ACCESS_TOKEN = prevToken;
  }
});
