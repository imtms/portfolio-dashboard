import assert from "node:assert/strict";
import { test } from "node:test";
import { getAllArticles, getArticleBySlug, parseArticleSource } from "../src/lib/articles.js";
import { getAllReports } from "../src/lib/reports.js";
import { extractMarkdownHeadings } from "../src/lib/markdownHeadings.js";
import { absoluteUrl } from "../src/lib/site.js";
import { getServerSideProps as getRobotsProps } from "../src/pages/robots.txt.js";
import { getServerSideProps as getSitemapProps } from "../src/pages/sitemap.xml.js";

test("parseArticleSource validates slug, front matter dates, tags, and updated >= date", () => {
  const valid = parseArticleSource(
    "sample-note.md",
    `---\ntitle: "Sample"\ndate: "2026-08-06"\nupdated: "2026-11-17"\nsummary: "Short summary"\ntags:\n  - TagA\n---\n\nBody text.`,
    { requireSummary: true },
  );
  assert.equal(valid.slug, "sample-note");
  assert.equal(valid.date, "2026-08-06");
  assert.equal(valid.updated, "2026-11-17");
  assert.deepEqual(valid.tags, ["TagA"]);

  const sameDay = parseArticleSource(
    "same-day.md",
    `---\ntitle: "Same Day"\ndate: "2026-08-06"\nupdated: "2026-08-06"\nsummary: "Summary"\n---\n\nBody text.`,
    { requireSummary: true },
  );
  assert.equal(sameDay.date, "2026-08-06");
  assert.equal(sameDay.updated, "2026-08-06");

  const withoutUpdated = parseArticleSource(
    "no-updated.md",
    `---\ntitle: "No Updated"\ndate: "2026-08-06"\nsummary: "Summary"\n---\n\nBody text.`,
    { requireSummary: true },
  );
  assert.equal(withoutUpdated.updated, null);

  assert.throws(
    () => parseArticleSource("bad slug.md", `---\ntitle: "x"\ndate: "2026-08-06"\n---\nBody`),
    /invalid slug/,
  );
  assert.throws(
    () => parseArticleSource("bad-date.md", `---\ntitle: "x"\ndate: "2026-02-30"\n---\nBody`),
    /invalid date/,
  );
  assert.throws(
    () => parseArticleSource("bad-updated.md", `---\ntitle: "x"\ndate: "2026-08-06"\nupdated: "2026-08-05"\n---\nBody`),
    /before its publication date/,
  );
  assert.throws(
    () => parseArticleSource("bad-tags.md", `---\ntitle: "x"\ndate: "2026-08-06"\ntags: "not-an-array"\n---\nBody`),
    /tags must be an array/,
  );
  assert.throws(
    () => parseArticleSource("no-summary.md", `---\ntitle: "x"\ndate: "2026-08-06"\n---\nBody`, { requireSummary: true }),
    /missing a summary/,
  );
});

test("getArticleBySlug rejects invalid slugs and resolves all real articles", () => {
  assert.equal(getArticleBySlug("../README"), null);
  assert.equal(getArticleBySlug("nonexistent-slug"), null);
  const all = getAllArticles();
  assert.ok(all.length > 0);
  for (const article of all) {
    const fetched = getArticleBySlug(article.slug);
    assert.equal(fetched?.slug, article.slug);
  }
});

test("robots.txt and sitemap.xml derive canonical URLs from src/lib/site.js and only emit lastmod when updated exists", () => {
  const makeRes = () => {
    const res = {
      headers: {},
      body: "",
      setHeader(key, value) { this.headers[key] = value; },
      end(chunk) { this.body += chunk; },
    };
    return res;
  };

  const robotsRes = makeRes();
  getRobotsProps({ res: robotsRes });
  assert.match(robotsRes.headers["Content-Type"], /text\/plain/);
  assert.match(robotsRes.body, /^User-agent: \*$/m);
  assert.match(robotsRes.body, /^Allow: \/$/m);
  assert.match(robotsRes.body, /^Disallow: \/api\/$/m);
  assert.ok(robotsRes.body.includes(`Sitemap: ${absoluteUrl("/sitemap.xml")}`));

  const sitemapRes = makeRes();
  getSitemapProps({ res: sitemapRes });
  assert.match(sitemapRes.headers["Content-Type"], /application\/xml/);
  const entries = [...sitemapRes.body.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)];
  const articles = getAllArticles();
  const reports = getAllReports();
  assert.equal(entries.length, articles.length + reports.length + 3);
  for (const article of articles) {
    const match = entries.find((entry) => entry[1] === absoluteUrl(`/articles/${article.slug}`));
    assert.ok(match, `sitemap must include /articles/${article.slug}`);
    assert.equal(match[2], article.updated || undefined, "sitemap lastmod must only reflect explicit article.updated");
  }
  for (const report of reports) {
    const match = entries.find((entry) => entry[1] === absoluteUrl(`/reports/${report.slug}`));
    assert.ok(match, `sitemap must include /reports/${report.slug}`);
    assert.equal(match[2], report.updated || undefined, "sitemap lastmod must only reflect explicit report.updated");
  }
});

test("extractMarkdownHeadings ignores code fences and deduplicates repeated heading ids", () => {
  const md = [
    "## 概述",
    "```md",
    "## Not a heading",
    "```",
    "### 子节",
    "## 概述",
  ].join("\n");
  assert.deepEqual(extractMarkdownHeadings(md), [
    { id: "概述", level: 2, text: "概述" },
    { id: "子节", level: 3, text: "子节" },
    { id: "概述-1", level: 2, text: "概述" },
  ]);
});
