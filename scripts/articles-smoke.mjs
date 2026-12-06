import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getAllArticles, getArticleBySlug, parseArticleSource } from "../src/lib/articles.js";

const directory = path.join(process.cwd(), "content", "articles");
const files = fs.readdirSync(directory).filter((name) => name.endsWith(".md"));
assert.ok(files.length > 0, "content/articles must contain at least one Markdown article");

for (const fileName of files) {
  const source = fs.readFileSync(path.join(directory, fileName), "utf8");
  const parsed = parseArticleSource(fileName, source, { requireSummary: true });
  const loaded = getArticleBySlug(parsed.slug);
  assert.ok(loaded, `${fileName}: getArticleBySlug("${parsed.slug}") must resolve`);
  assert.equal(loaded.title, parsed.title);
}

const articles = getAllArticles();
assert.equal(articles.length, files.length, "getAllArticles must return every Markdown article");
for (let i = 1; i < articles.length; i += 1) {
  const previous = articles[i - 1];
  const current = articles[i];
  const ordered =
    previous.date > current.date ||
    (previous.date === current.date && previous.title.localeCompare(current.title) <= 0);
  assert.ok(ordered, `Articles must be sorted newest first (${previous.slug} before ${current.slug})`);
}

console.log(`Validated ${articles.length} Markdown article(s): ${articles.map((item) => `${item.slug}.md`).join(", ")}`);
