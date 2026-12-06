import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";

const articlesDirectory = path.join(process.cwd(), "content", "articles");
export const ARTICLE_SLUG_PATTERN = /^[a-zA-Z0-9-_]+$/;
export const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

let cacheList = null;
let cacheBySlug = null;
let cacheVersion = 0;
let watcherStarted = false;

export function invalidateArticlesCache() {
  cacheList = null;
  cacheBySlug = null;
  cacheVersion += 1;
}

function ensureWatcher() {
  if (watcherStarted || !fs.existsSync(articlesDirectory)) return;
  watcherStarted = true;
  try {
    fs.watch(articlesDirectory, { persistent: false }, () => invalidateArticlesCache()).unref?.();
  } catch { /* Platforms without fs.watch fall back to manual invalidation. */ }
}

function hasNonWhitespace(str) {
  for (let i = 0; i < str.length; i += 1) {
    if (str.charCodeAt(i) > 32) return true;
  }
  return false;
}

function toIsoDate(value, fileName, fieldName = "date") {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error(`Article ${fileName} has an invalid ${fieldName}`);
    return value.toISOString().slice(0, 10);
  }
  const normalized = String(value).trim();
  if (!ISO_DATE_PATTERN.test(normalized)) {
    throw new Error(`Article ${fileName} has an invalid ${fieldName} (expected YYYY-MM-DD)`);
  }
  const date = new Date(`${normalized}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== normalized) {
    throw new Error(`Article ${fileName} has an invalid ${fieldName}`);
  }
  return normalized;
}

// Single-pass charCode scanner: avoids allocating 10k+ single-char regex match arrays on CJK articles.
export function readingTime(content) {
  let units = 0;
  let inWord = false;
  for (let i = 0; i < content.length; i += 1) {
    const c = content.charCodeAt(i);
    if ((c >= 0x3400 && c <= 0x9fff) || (c >= 0xf900 && c <= 0xfaff)) {
      units += 1;
      inWord = false;
    } else if ((c >= 48 && c <= 57) || (c >= 65 && c <= 90) || (c >= 97 && c <= 122)) {
      if (!inWord) {
        units += 1;
        inWord = true;
      }
    } else if (inWord && (c === 39 || c === 45 || c === 0x2019)) {
      const next = content.charCodeAt(i + 1);
      if (!((next >= 48 && next <= 57) || (next >= 65 && next <= 90) || (next >= 97 && next <= 122))) inWord = false;
    } else {
      inWord = false;
    }
  }
  return Math.max(1, Math.ceil(units / 320));
}

function excerptFrom(content, fallbackTitle) {
  const plainText = content
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/[*_`>#|~-]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!plainText) return fallbackTitle;
  return `${plainText.slice(0, 132).trim()}${plainText.length > 132 ? "…" : ""}`;
}

// Fast-path YAML front matter parser for standard key/value + list blocks; falls back to gray-matter for exotic YAML.
function parseFrontMatterFast(source) {
  const start = source.startsWith("---\n") ? 4 : source.startsWith("---\r\n") ? 5 : -1;
  if (start === -1) return matter(source);
  const endMarker = source.indexOf("\n---", start);
  if (endMarker === -1) return matter(source);
  const afterEnd = endMarker + 4;
  const chAfter = source[afterEnd];
  if (chAfter && chAfter !== "\n" && chAfter !== "\r") return matter(source);

  const header = source.slice(start, endMarker);
  const content = source.slice(chAfter === "\r" && source[afterEnd + 1] === "\n" ? afterEnd + 2 : afterEnd + (chAfter ? 1 : 0));
  const data = {};
  let listKey = null;

  for (const rawLine of header.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    if (trimmed.startsWith("- ")) {
      if (!listKey) return matter(source);
      const item = trimmed.slice(2).trim();
      if (item.startsWith('"') || item.startsWith("'")) return matter(source);
      data[listKey].push(item);
      continue;
    }
    const colon = rawLine.indexOf(":");
    if (colon <= 0 || rawLine[0] === " " || rawLine[0] === "\t") return matter(source);
    const key = rawLine.slice(0, colon).trim();
    const rest = rawLine.slice(colon + 1).trim();
    if (!rest) {
      data[key] = [];
      listKey = key;
    } else {
      listKey = null;
      if (rest.startsWith('"') && rest.endsWith('"') && rest.length >= 2) {
        try { data[key] = JSON.parse(rest); } catch { return matter(source); }
      } else if (rest.startsWith("'") && rest.endsWith("'") && rest.length >= 2) {
        data[key] = rest.slice(1, -1).replace(/''/g, "'");
      } else if (/^[\[{|>!]/.test(rest)) {
        return matter(source);
      } else {
        data[key] = rest;
      }
    }
  }
  return { data, content };
}

export function parseArticleSource(fileName, source, { requireSummary = false } = {}) {
  if (!fileName.endsWith(".md")) throw new Error(`Article ${fileName} must have a .md extension`);
  const slug = fileName.replace(/\.md$/, "");
  if (!ARTICLE_SLUG_PATTERN.test(slug)) {
    throw new Error(`Article ${fileName} has an invalid slug "${slug}" (must match ${ARTICLE_SLUG_PATTERN})`);
  }

  const { data, content } = parseFrontMatterFast(source);
  const title = typeof data.title === "string" ? data.title.trim() : "";
  if (!title) throw new Error(`Article ${fileName} is missing a title`);
  if (!data.date) throw new Error(`Article ${fileName} is missing a date`);
  if (!hasNonWhitespace(content)) throw new Error(`Article ${fileName} must have a non-empty body`);

  const summary = typeof data.summary === "string" ? data.summary.trim() : "";
  if (requireSummary && !summary) throw new Error(`Article ${fileName} is missing a summary`);

  if (data.tags !== undefined && (!Array.isArray(data.tags) || data.tags.some((t) => typeof t !== "string" || !t.trim()))) {
    throw new Error(`Article ${fileName} tags must be an array of non-empty strings`);
  }

  const date = toIsoDate(data.date, fileName, "date");
  const updated = data.updated ? toIsoDate(data.updated, fileName, "updated") : null;
  if (updated && updated < date) throw new Error(`Article ${fileName} has an updated date before its publication date`);

  return {
    slug,
    title,
    date,
    updated,
    summary: summary || excerptFrom(content, title),
    tags: Array.isArray(data.tags) ? data.tags.map((t) => t.trim()) : [],
    readingMinutes: readingTime(content),
    content,
  };
}

function loadArticlesCache() {
  if (cacheList) return { list: cacheList, bySlug: cacheBySlug, version: cacheVersion };
  if (!fs.existsSync(articlesDirectory)) return { list: [], bySlug: new Map(), version: cacheVersion };
  ensureWatcher();
  const names = fs.readdirSync(articlesDirectory).filter((n) => n.endsWith(".md")).sort();
  const list = names
    .map((fileName) => parseArticleSource(fileName, fs.readFileSync(path.join(articlesDirectory, fileName), "utf8")))
    .sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  const bySlug = new Map(list.map((a) => [a.slug, a]));
  cacheList = list;
  cacheBySlug = bySlug;
  cacheVersion += 1;
  return { list, bySlug, version: cacheVersion };
}

export function getArticlesCacheVersion() {
  return loadArticlesCache().version;
}

export function getAllArticles() {
  return loadArticlesCache().list;
}

export function getArticleBySlug(slug) {
  if (typeof slug !== "string" || !ARTICLE_SLUG_PATTERN.test(slug)) return null;
  return loadArticlesCache().bySlug.get(slug) ?? null;
}
