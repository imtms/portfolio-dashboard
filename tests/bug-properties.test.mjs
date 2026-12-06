import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { parseArticleSource } from "../src/lib/articles.js";
import { cacheKey, getPortfolioData } from "../src/lib/portfolioCache.js";
import { buildCurrencyHoldings, buildStockHoldings, fetchPortfolioData, selectAccountIds } from "../src/lib/portfolioData.js";
import cronHandler from "../src/pages/api/cron/refresh.js";
import { escapeXml } from "../src/pages/sitemap.xml.js";

// Deterministic PRNG (Mulberry32) so property tests are 100% reproducible.
function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];
const shuffle = (rng, arr) => {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

const originalFetch = globalThis.fetch;
const originalEnv = { ...process.env };
const contextSymbol = Symbol.for("@vercel/request-context");
const originalContext = globalThis[contextSymbol];

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis[contextSymbol] = originalContext;
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) delete process.env[key];
  }
  Object.assign(process.env, originalEnv);
});

// Bug 411bdde: fix data api (strict field projection + UTF-8 preservation)
test("property [411bdde]: buildStockHoldings projects strictly 4 keys and preserves UTF-8 strings", () => {
  const rng = makeRng(411001);
  const unicodeNames = ["美的集团", "宁德时代 CATL", "Alphabet Inc.", "腾讯控股 0700.HK", "Siemens Energy — Omterra", "🚀 ETF"];
  const expectedKeys = ["allocationInPercentage", "name", "netPerformancePercent", "symbol"];

  for (let trial = 0; trial < 300; trial += 1) {
    const count = 1 + Math.floor(rng() * 12);
    const holdings = Array.from({ length: count }, (_, i) => ({
      assetProfile: {
        symbol: `SYM${i}`,
        name: pick(rng, unicodeNames),
        assetClass: "EQUITY",
        assetSubClass: "STOCK",
        currency: "USD",
        internalSecret: "DO_NOT_LEAK",
      },
      quantity: 1 + Math.floor(rng() * 100),
      valueInBaseCurrency: 100 + rng() * 10_000,
      netPerformancePercent: (rng() - 0.5) * 2,
      allocationInPercentage: rng(),
      rawAccountNumber: `ACC-${trial}-${i}`,
    }));

    const out = buildStockHoldings(holdings);
    assert.equal(out.length, count);
    for (let i = 0; i < count; i += 1) {
      assert.deepEqual(Object.keys(out[i]).sort(), expectedKeys);
      assert.equal(out[i].name, holdings[i].assetProfile.name);
      assert.ok(Number.isFinite(out[i].netPerformancePercent));
      assert.ok(Number.isFinite(out[i].allocationInPercentage));
    }
  }
});

// Bug 5319543: percent scaling (*100) on chart series
test("property [5319543]: fetchPortfolioData scales every chart return by 100 and guards non-finite values", async () => {
  const rng = makeRng(5319543);
  Object.assign(process.env, {
    NODE_ENV: "test",
    USE_MOCK_DATA: "false",
    ACCESS_TOKEN: "tok",
    AUTH_API_ENDPOINT: "https://up.test/auth",
    HOLDINGS_API_ENDPOINT: "https://up.test/holdings",
    PERFORMANCE_API_ENDPOINT: "https://up.test/perf",
    ACCOUNTS: "Main:a",
  });

  for (let trial = 0; trial < 50; trial += 1) {
    const rawChart = Array.from({ length: 1 + Math.floor(rng() * 10) }, (_, i) => ({
      date: `2026-01-${String(i + 1).padStart(2, "0")}`,
      netPerformanceInPercentage: rng() < 0.15 ? null : (rng() - 0.5) * 2,
    }));
    globalThis.fetch = async (url) => {
      if (String(url).includes("/auth")) return Response.json({ authToken: "jwt" });
      if (String(url).includes("/holdings")) return Response.json({ holdings: [] });
      return Response.json({ chart: rawChart });
    };
    const data = await fetchPortfolioData(["a"]);
    assert.equal(data.chart.length, rawChart.length);
    for (let i = 0; i < rawChart.length; i += 1) {
      const expected = Number.isFinite(Number(rawChart[i].netPerformanceInPercentage))
        ? Number(rawChart[i].netPerformanceInPercentage) * 100
        : 0;
      assert.equal(data.chart[i].netPerformanceInPercentage, expected);
    }
  }
});

// Bugs f3ce3c6 + 70b83f5 + c99c799: non-equity positions kept, liquidity/cash excluded from stocks but included in currencies, nested === flat
test("property [f3ce3c6/70b83f5/c99c799]: asset-class filtering and flat/nested profile equivalence", () => {
  const rng = makeRng(70835);
  const nonCashClasses = ["EQUITY", "FIXED_INCOME", "COMMODITY", "CRYPTO", "ETF", "REAL_ESTATE"];
  const cashVariants = [
    { assetClass: "LIQUIDITY", assetSubClass: "CASH" },
    { assetClass: "liquidity", assetSubClass: "MMF" },
    { assetClass: "OTHER", assetSubClass: "cash" },
  ];
  const currencies = ["USD", "CNY", "EUR", "HKD", "SGD"];

  for (let trial = 0; trial < 300; trial += 1) {
    const count = 1 + Math.floor(rng() * 15);
    const flat = [];
    const nested = [];
    let expectedStockCount = 0;

    for (let i = 0; i < count; i += 1) {
      const isCash = rng() < 0.35;
      const clsInfo = isCash
        ? pick(rng, cashVariants)
        : { assetClass: pick(rng, nonCashClasses), assetSubClass: "SECURITY" };
      if (!isCash) expectedStockCount += 1;
      const base = {
        symbol: `S${i}`,
        name: `Asset ${i}`,
        currency: pick(rng, currencies),
        ...clsInfo,
      };
      const metrics = {
        quantity: 1 + Math.floor(rng() * 50),
        valueInBaseCurrency: 10 + Math.floor(rng() * 5000),
        netPerformancePercent: (rng() - 0.5),
        allocationInPercentage: rng(),
      };
      flat.push({ ...base, ...metrics });
      nested.push({ assetProfile: base, ...metrics });
    }

    const stocksFlat = buildStockHoldings(flat);
    const stocksNested = buildStockHoldings(nested);
    assert.deepEqual(stocksFlat, stocksNested);
    assert.equal(stocksFlat.length, expectedStockCount);

    const fxFlat = buildCurrencyHoldings(flat);
    const fxNested = buildCurrencyHoldings(nested);
    assert.deepEqual(fxFlat, fxNested);
    assert.ok(fxFlat.length >= 1);
  }
});

// Bug 5827e63: hide zero-balance holdings (quantity/units/shares === 0, or absent quantity with value === 0)
test("property [5827e63]: zero-balance holdings never appear; whitespace quantities fall back to value", () => {
  const rng = makeRng(582763);
  const qtyKeys = ["quantity", "units", "shares"];

  for (let trial = 0; trial < 300; trial += 1) {
    const key = pick(rng, qtyKeys);
    const zeroHolding = {
      assetProfile: { symbol: "ZERO", name: "Sold", assetClass: "EQUITY", currency: "USD" },
      [key]: pick(rng, [0, "0", -0]),
      valueInBaseCurrency: pick(rng, [0, 500]),
      allocationInPercentage: 0.25,
      netPerformancePercent: 0.4,
    };
    assert.deepEqual(buildStockHoldings([zeroHolding]), []);
    assert.deepEqual(buildCurrencyHoldings([zeroHolding]), []);

    const noQtyZeroVal = {
      assetProfile: { symbol: "ZVAL", name: "Empty", assetClass: "EQUITY", currency: "EUR" },
      valueInBaseCurrency: 0,
      allocationInPercentage: 0.1,
    };
    assert.deepEqual(buildStockHoldings([noQtyZeroVal]), []);
    assert.deepEqual(buildCurrencyHoldings([noQtyZeroVal]), []);

    const whitespaceQtyActive = {
      assetProfile: { symbol: "LIVE", name: "Active", assetClass: "EQUITY", currency: "USD" },
      [key]: "   ",
      valueInBaseCurrency: 100 + Math.floor(rng() * 1000),
      allocationInPercentage: 0.5,
    };
    assert.equal(buildStockHoldings([whitespaceQtyActive]).length, 1);
    assert.equal(buildCurrencyHoldings([whitespaceQtyActive])[0].percentage, 100);
  }
});

// Bugs 1b564a3 + bc2c169 + a253517: account selection canonicalization, cache key isolation & cron auth
test("property [a253517]: cacheKey is invariant to account permutations and sensitive to every isolation field", () => {
  const rng = makeRng(253517);
  const accounts = [{ id: "acc-a", name: "A" }, { id: "acc-b", name: "B" }, { id: "acc-c", name: "C" }];
  Object.assign(process.env, {
    VERCEL_PROJECT_ID: "p1",
    VERCEL_ENV: "production",
    USE_MOCK_DATA: "false",
    ACCESS_TOKEN: "secret-1",
    AUTH_API_ENDPOINT: "https://a.test/auth",
    HOLDINGS_API_ENDPOINT: "https://a.test/h",
    PERFORMANCE_API_ENDPOINT: "https://a.test/p",
    ACCOUNTS: JSON.stringify(accounts),
  });

  for (let trial = 0; trial < 200; trial += 1) {
    const subset = accounts.filter(() => rng() < 0.6).map((a) => a.id);
    const noisy = shuffle(rng, [...subset, ...subset, "unknown", "  ", subset[0] ? ` ${subset[0]} ` : ""]);
    const canonical1 = selectAccountIds(subset, accounts);
    const canonical2 = selectAccountIds(noisy, accounts);
    assert.deepEqual(canonical1, canonical2);
    assert.equal(cacheKey(canonical1), cacheKey(canonical2));
  }

  const baseKey = cacheKey(["acc-a"]);
  const envDims = [
    ["VERCEL_PROJECT_ID", "p2"],
    ["VERCEL_ENV", "preview"],
    ["USE_MOCK_DATA", "true"],
    ["ACCESS_TOKEN", "secret-2"],
    ["AUTH_API_ENDPOINT", "https://b.test/auth"],
    ["HOLDINGS_API_ENDPOINT", "https://b.test/h"],
    ["PERFORMANCE_API_ENDPOINT", "https://b.test/p"],
    ["ACCOUNTS", "Other:x"],
  ];
  for (const [k, v] of envDims) {
    const prev = process.env[k];
    process.env[k] = v;
    assert.notEqual(cacheKey(["acc-a"]), baseKey, `mutating ${k} must change cacheKey`);
    process.env[k] = prev;
  }
});

test("property [a253517]: cron rejects arbitrary unauthorized headers and non-GET methods", async () => {
  const rng = makeRng(991122);
  process.env.CRON_SECRET = "super-secret-token-123456";
  const badMethods = ["POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
  const badAuths = [
    undefined, "", "Bearer ", "Bearer wrong", "Basic super-secret-token-123456",
    "super-secret-token-123456", "Bearer super-secret-token-123456 ", "bearer super-secret-token-123456",
  ];

  for (let trial = 0; trial < 80; trial += 1) {
    const method = rng() < 0.35 ? pick(rng, badMethods) : "GET";
    const authorization = method === "GET"
      ? (rng() < 0.5 ? pick(rng, badAuths) : `Bearer rand-${Math.floor(rng() * 1e9)}`)
      : `Bearer ${process.env.CRON_SECRET}`;
    const res = { statusCode: null, headers: {}, body: null, setHeader(k, v) { this.headers[k] = v; }, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
    await cronHandler({ method, query: {}, headers: { authorization } }, res);
    assert.equal(res.statusCode, method === "GET" ? 401 : 405);
  }
});

test("property [a253517/corrupt-cache]: corrupted or missing cached updatedAt is always treated as stale", async () => {
  Object.assign(process.env, {
    NODE_ENV: "test", USE_MOCK_DATA: "false", ACCESS_TOKEN: "tok",
    AUTH_API_ENDPOINT: "https://u.test/auth", HOLDINGS_API_ENDPOINT: "https://u.test/h",
    PERFORMANCE_API_ENDPOINT: "https://u.test/p", ACCOUNTS: "A:a",
  });
  const corruptValues = [undefined, null, "", "not-a-date", "2020-01-01T00:00:00Z", 12345];
  for (const badUpdatedAt of corruptValues) {
    const bg = [];
    globalThis[contextSymbol] = {
      get: () => ({
        cache: {
          async get() { return { stockHoldings: [], currencyHoldings: [], chart: [], accounts: [{ id: "a", name: "A" }], selectedAccountIds: ["a"], updatedAt: badUpdatedAt }; },
          async set() {},
        },
        waitUntil(p) { bg.push(p); },
      }),
    };
    globalThis.fetch = async (url) => {
      if (String(url).includes("/auth")) return Response.json({ authToken: "jwt" });
      if (String(url).includes("/h")) return Response.json({ holdings: [] });
      return Response.json({ chart: [] });
    };
    const result = await getPortfolioData(["a"]);
    assert.equal(result.isStale, true, `updatedAt=${JSON.stringify(badUpdatedAt)} must be stale`);
    assert.equal(bg.length, 1, `updatedAt=${JSON.stringify(badUpdatedAt)} must trigger background refresh`);
    await Promise.allSettled(bg);
  }
});

// Bug 5d870e3: article validation & XML escaping
test("property [5d870e3]: parseArticleSource enforces strict dates/updated/slugs and escapeXml leaves no raw metacharacters", () => {
  const rng = makeRng(58703);
  const badDates = ["2026-02-29", "2026-02-30", "2026-13-01", "2026-00-10", "2026-04-31", "2026/08/06", "Aug 6, 2026"];
  for (const d of badDates) {
    assert.throws(() => parseArticleSource("ok-slug.md", `---\ntitle: "T"\ndate: "${d}"\n---\nBody`));
  }

  for (let trial = 0; trial < 150; trial += 1) {
    const year = 2024 + Math.floor(rng() * 4);
    const month = 1 + Math.floor(rng() * 12);
    const day = 1 + Math.floor(rng() * 28);
    const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const offsetDays = Math.floor(rng() * 40) - 15;
    const updDate = new Date(Date.UTC(year, month - 1, day + offsetDays)).toISOString().slice(0, 10);
    const src = `---\ntitle: "Note ${trial}"\ndate: "${date}"\nupdated: "${updDate}"\ntags:\n  - T1\n---\n\n![cover](https://example.com/a.png)`;

    if (updDate < date) {
      assert.throws(() => parseArticleSource(`note-${trial}.md`, src));
    } else {
      const parsed = parseArticleSource(`note-${trial}.md`, src);
      assert.equal(parsed.date, date);
      assert.equal(parsed.updated, updDate);
      assert.ok(parsed.summary.length > 0, "summary fallback must never be empty even for image-only markdown");
      assert.ok(parsed.readingMinutes >= 1);
    }
  }

  const alphabet = "abc123/<>&'\"?=-_";
  for (let trial = 0; trial < 200; trial += 1) {
    const raw = Array.from({ length: 1 + Math.floor(rng() * 40) }, () => alphabet[Math.floor(rng() * alphabet.length)]).join("");
    const escaped = escapeXml(raw);
    assert.doesNotMatch(escaped, /[<>"']/);
    assert.doesNotMatch(escaped, /&(?!(?:lt|gt|amp|apos|quot);)/);
  }
});
