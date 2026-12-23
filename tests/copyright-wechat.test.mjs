import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  absoluteUrl,
  buildWeChatShareText,
  copyrightOwner,
  defaultOgImage,
  defaultWeChatImage,
  getCopyrightNotice,
  siteName,
} from "../src/lib/site.js";
import handler, { isAllowedShareUrl, signWeChatJsApi } from "../src/pages/api/wechat-signature.js";

const root = process.cwd();

test("site metadata exposes TMs copyright and formatted WeChat share text", () => {
  assert.equal(copyrightOwner, "TMs");
  assert.match(getCopyrightNotice("zh-CN"), /© \d{4}(?:–\d{4})? TMs · TMs Portfolio 版权所有/);
  assert.match(getCopyrightNotice("en"), /© \d{4}(?:–\d{4})? TMs · TMs Portfolio\. All rights reserved\./);

  const snippet = buildWeChatShareText({
    title: "深度研报 | TMs Portfolio",
    description: "全球龙头深度研究",
    url: absoluteUrl("/reports"),
  });
  assert.ok(snippet.includes("深度研报 | TMs Portfolio"));
  assert.ok(snippet.includes("全球龙头深度研究"));
  assert.ok(snippet.includes(absoluteUrl("/reports")));
  assert.ok(snippet.includes(`—— ${siteName} (© ${copyrightOwner})`));
});

test("static brand icons and WeChat/OG share images exist and meet WeChat size limits", () => {
  const assets = [
    "public/favicon.svg",
    "public/favicon.png",
    "public/apple-touch-icon.png",
    path.join("public", defaultWeChatImage.replace(/^\//, "")),
    path.join("public", defaultOgImage.replace(/^\//, "")),
  ];
  for (const rel of assets) {
    const full = path.join(root, rel);
    assert.ok(fs.existsSync(full), `Missing static asset: ${rel}`);
    assert.ok(fs.statSync(full).size > 0, `Empty static asset: ${rel}`);
  }
  const wechatThumbBytes = fs.statSync(path.join(root, "public", defaultWeChatImage.replace(/^\//, ""))).size;
  assert.ok(wechatThumbBytes < 300 * 1024, `WeChat share thumbnail should stay under 300KB (got ${wechatThumbBytes})`);
});

test("signWeChatJsApi matches the official WeChat JS-SDK SHA-1 test vector and strips URL fragments", () => {
  const sig = signWeChatJsApi({
    ticket: "sM4AOVdWfPE4DxkXGEs8VMCPGGVi4C3VM0P37wVUCFvkVAy_90u5h9nbSlYy3-Sl-HhTdfl2fzFy1AOcHKP7qg",
    nonceStr: "Wm3WZYTPz0wzccnW",
    timestamp: 1414587457,
    url: "http://mp.weixin.qq.com?params=value",
  });
  assert.equal(sig, "0f9de62fce790f9a083d5c99e95740ceb90c27ed");

  const sigWithHash = signWeChatJsApi({
    ticket: "sM4AOVdWfPE4DxkXGEs8VMCPGGVi4C3VM0P37wVUCFvkVAy_90u5h9nbSlYy3-Sl-HhTdfl2fzFy1AOcHKP7qg",
    nonceStr: "Wm3WZYTPz0wzccnW",
    timestamp: 1414587457,
    url: "http://mp.weixin.qq.com?params=value#section-2",
  });
  assert.equal(sigWithHash, sig);
});

test("isAllowedShareUrl permits site origin and request host while blocking foreign or non-HTTP URLs", () => {
  assert.equal(isAllowedShareUrl(absoluteUrl("/reports")), true);
  assert.equal(isAllowedShareUrl("http://localhost:3000/reports", "localhost:3000"), true);
  assert.equal(isAllowedShareUrl("https://evil.example.com/phish", "www.mengshi.de"), false);
  assert.equal(isAllowedShareUrl("javascript:alert(1)", "www.mengshi.de"), false);
  assert.equal(isAllowedShareUrl("", "www.mengshi.de"), false);
});

test("/api/wechat-signature gracefully disables when env vars are unset and rejects invalid URLs when set", async () => {
  const makeRes = () => ({
    statusCode: null,
    headers: {},
    body: null,
    setHeader(key, value) { this.headers[key.toLowerCase()] = value; },
    status(code) { this.statusCode = code; return this; },
    json(payload) { this.body = payload; return this; },
  });

  const prevId = process.env.WECHAT_APP_ID;
  const prevSecret = process.env.WECHAT_APP_SECRET;
  delete process.env.WECHAT_APP_ID;
  delete process.env.WECHAT_APP_SECRET;

  try {
    const res1 = makeRes();
    await handler({ method: "GET", query: { url: absoluteUrl("/reports") }, headers: {} }, res1);
    assert.equal(res1.statusCode, 200);
    assert.equal(res1.headers["cache-control"], "private, no-store");
    assert.deepEqual(res1.body, { enabled: false });

    process.env.WECHAT_APP_ID = "wx_test_id";
    process.env.WECHAT_APP_SECRET = "wx_test_secret";
    const res2 = makeRes();
    await handler({ method: "GET", query: { url: "https://evil.example.com/" }, headers: { host: "www.mengshi.de" } }, res2);
    assert.equal(res2.statusCode, 400);
    assert.equal(res2.body.enabled, false);
  } finally {
    if (prevId === undefined) delete process.env.WECHAT_APP_ID;
    else process.env.WECHAT_APP_ID = prevId;
    if (prevSecret === undefined) delete process.env.WECHAT_APP_SECRET;
    else process.env.WECHAT_APP_SECRET = prevSecret;
  }
});
