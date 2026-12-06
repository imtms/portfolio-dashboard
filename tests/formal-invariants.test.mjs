import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import matter from "gray-matter";
import { getAllArticles, getArticleBySlug, parseArticleSource } from "../src/lib/articles.js";
import { createHeadingIdGenerator, extractMarkdownHeadings, slugifyHeading } from "../src/lib/markdownHeadings.js";
import { buildCurrencyHoldings, selectAccountIds } from "../src/lib/portfolioData.js";
import { sliceByRange } from "../src/lib/chartTheme.js";

function makeRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// INV-1: Currency Partition Conservation + Prototype Safety + Non-Finite Safety
test("INV-1: buildCurrencyHoldings resists prototype keys, non-finite inputs, and conserves 100% mass on non-negative portfolios", () => {
  // Counterexample 1a regression: prototype keys previously crashed with TypeError on `{}` lookup
  const protoKeys = ["__proto__", "constructor", "toString", "valueOf", "hasOwnProperty", "prototype"];
  const protoHoldings = protoKeys.map((currency) => ({
    assetProfile: { currency, assetClass: "EQUITY" },
    valueInBaseCurrency: 100,
  }));
  const protoResult = buildCurrencyHoldings(protoHoldings);
  assert.equal(protoResult.length, protoKeys.length);
  const protoSum = protoResult.reduce((s, x) => s + x.percentage, 0);
  assert.ok(Math.abs(protoSum - 100) < 1e-9);

  // Counterexample 1b regression: Infinity / NaN previously produced NaN percentages
  const infResult = buildCurrencyHoldings([
    { assetProfile: { currency: "USD" }, quantity: 1, valueInBaseCurrency: Infinity },
    { assetProfile: { currency: "EUR" }, quantity: 1, valueInBaseCurrency: 100 },
    { assetProfile: { currency: "HKD" }, quantity: 1, valueInBaseCurrency: Number.NaN },
  ]);
  for (const row of infResult) assert.ok(Number.isFinite(row.percentage));
  assert.equal(infResult.find((r) => r.currency === "EUR").percentage, 100);

  // Formal proof verification on 500 random non-negative portfolios with sum > 0
  const rng = makeRng(10001);
  const fxPool = ["USD", "CNY", "EUR", "HKD", "SGD", "JPY", "CHF", "GBP"];
  for (let trial = 0; trial < 500; trial += 1) {
    const n = 1 + Math.floor(rng() * 25);
    const holdings = Array.from({ length: n }, () => ({
      assetProfile: { currency: fxPool[Math.floor(rng() * fxPool.length)] },
      valueInBaseCurrency: 0.01 + rng() * 100_000,
    }));
    const out = buildCurrencyHoldings(holdings);
    let sum = 0;
    for (const item of out) {
      assert.ok(item.percentage >= 0 && item.percentage <= 100 + 1e-12);
      sum += item.percentage;
    }
    assert.ok(Math.abs(sum - 100) < 1e-9, `expected sum=100, got ${sum}`);
  }

  // Documented boundary counterexample: negative margin balance breaks 0 <= p_c <= 100 (net exposure sums to 100%)
  const margin = buildCurrencyHoldings([
    { assetProfile: { currency: "USD" }, valueInBaseCurrency: 200 },
    { assetProfile: { currency: "EUR" }, valueInBaseCurrency: -100 },
  ]);
  assert.equal(margin.find((x) => x.currency === "USD").percentage, 200);
  assert.equal(margin.find((x) => x.currency === "EUR").percentage, -100);
  assert.equal(margin.reduce((s, x) => s + x.percentage, 0), 100);
});

// INV-2: Account selection algebraic laws (idempotence, commutativity, subset closure, strict sorting)
test("INV-2: selectAccountIds satisfies idempotence, commutativity, trimming, deduplication, and subset closure", () => {
  const rng = makeRng(10002);
  const accounts = [{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }, { id: "d", name: "D" }];
  const allowed = new Set(accounts.map((a) => a.id));

  // Counterexample 2 regression: untrimmed/empty strings when accounts is empty
  assert.deepEqual(selectAccountIds([" a ", "a", "", "   "], []), ["a"]);

  for (let trial = 0; trial < 500; trial += 1) {
    const req = Array.from({ length: Math.floor(rng() * 8) }, () => {
      const choices = ["a", "b", "c", "d", " a ", " b ", "", "   ", "deleted", null, 42];
      return choices[Math.floor(rng() * choices.length)];
    });
    const out = selectAccountIds(req, accounts);
    assert.deepEqual(selectAccountIds(out, accounts), out, "idempotence");
    assert.deepEqual(selectAccountIds([...req].reverse(), accounts), out, "commutativity");
    assert.equal(new Set(out).size, out.length, "uniqueness");
    assert.deepEqual([...out].sort(), out, "strict ascending order");
    assert.ok(out.length > 0 && out.every((id) => allowed.has(id)), "non-empty subset closure");
  }
});

// INV-4: Heading ID injectivity, hyphen trimming, UTF-16 well-formedness & TOC bijection
test("INV-4: createHeadingIdGenerator is strictly injective, hyphen-trimmed, UTF-16 well-formed, and bijective with TOC", () => {
  // Counterexample 4a regression: ["foo", "foo", "foo-1"] previously collided on "foo-1"
  const gen = createHeadingIdGenerator();
  const adversarial = ["foo", "foo", "foo-1", "foo-1", "foo", "---", "   ", `${"a".repeat(71)}🚀`, `${"a".repeat(71)}🚀`];
  const advIds = adversarial.map(gen);
  assert.equal(new Set(advIds).size, advIds.length, `collision in ${JSON.stringify(advIds)}`);
  for (const id of advIds) {
    assert.ok(id.length > 0 && !id.startsWith("-") && !id.endsWith("-"), `malformed id: "${id}"`);
    assert.equal(id.isWellFormed(), true, `unpaired UTF-16 surrogate in "${id}"`);
  }

  // Fuzz 300 multi-heading markdown documents with repeated & collision-prone headings
  const rng = makeRng(10004);
  const stems = ["结论", "估值", "foo", "foo-1", "foo-2", "section", "section-1", "风险 & 对冲", "---", `${"x".repeat(71)}🚀`];
  for (let trial = 0; trial < 300; trial += 1) {
    const count = 2 + Math.floor(rng() * 20);
    const md = Array.from({ length: count }, () => `${rng() < 0.7 ? "##" : "###"} ${stems[Math.floor(rng() * stems.length)]}`).join("\n\nText.\n\n");
    const headings = extractMarkdownHeadings(md, { minLevel: 2, maxLevel: 3 });
    assert.equal(headings.length, count);

    const ids = headings.map((h) => h.id);
    assert.equal(new Set(ids).size, ids.length, "heading IDs must be strictly unique");
    for (const id of ids) {
      assert.equal(id.isWellFormed(), true);
      assert.ok(id.length > 0 && !id.startsWith("-") && !id.endsWith("-"));
    }

    // Verify per-render generator matches TOC 1:1 (Counterexample 4b regression)
    const renderGen = createHeadingIdGenerator();
    assert.deepEqual(headings.map((h) => renderGen(h.text)), ids);
  }

  assert.equal(slugifyHeading("---"), "section");
});

// INV-5: Fast parser + charCode readingTime exact equivalence with gray-matter + regex oracle across all real articles
test("INV-5: fast front-matter parser and readingTime match gray-matter/regex oracle identically on all repo articles", () => {
  const dir = path.join(process.cwd(), "content", "articles");
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".md"));

  const oracleReadingTime = (content) => {
    const latin = (content.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g) || []).length;
    const cjk = (content.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
    return Math.max(1, Math.ceil((latin + cjk) / 320));
  };

  for (const file of files) {
    const src = fs.readFileSync(path.join(dir, file), "utf8");
    const parsed = parseArticleSource(file, src, { requireSummary: true });
    const oracle = matter(src);
    assert.equal(parsed.title, String(oracle.data.title).trim());
    assert.equal(parsed.summary, String(oracle.data.summary).trim());
    assert.deepEqual(parsed.tags, oracle.data.tags.map((t) => String(t).trim()));
    assert.equal(parsed.readingMinutes, oracleReadingTime(oracle.content), `readingTime mismatch on ${file}`);
  }

  // Bijection & total order on getAllArticles / getArticleBySlug
  const all = getAllArticles();
  assert.equal(all.length, files.length);
  for (let i = 0; i < all.length; i += 1) {
    assert.equal(getArticleBySlug(all[i].slug), all[i]);
    if (i > 0) {
      assert.ok(all[i - 1].date > all[i].date || (all[i - 1].date === all[i].date && all[i - 1].title.localeCompare(all[i].title) <= 0));
    }
  }
});

// INV-6: PerformanceChart sliceByRange order preservation, subset closure & edge-case safety
test("INV-6: sliceByRange preserves order, returns a valid subset, and never throws on malformed dates", () => {
  const series = Array.from({ length: 400 }, (_, i) => ({
    date: new Date(Date.UTC(2025, 0, 1 + i)).toISOString().slice(0, 10),
    value: i * 0.1,
  }));
  for (const rangeId of ["1M", "3M", "6M", "YTD", "1Y", "ALL"]) {
    const sliced = sliceByRange(series, rangeId);
    assert.ok(sliced.length >= 2 && sliced.length <= series.length);
    for (let i = 1; i < sliced.length; i += 1) {
      assert.ok(sliced[i - 1].date < sliced[i].date);
    }
  }
  assert.deepEqual(sliceByRange([], "1M"), []);
  assert.deepEqual(sliceByRange([{ date: "not-a-date", value: 1 }], "1M"), [{ date: "not-a-date", value: 1 }]);
});
