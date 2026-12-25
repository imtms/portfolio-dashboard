import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { ARTICLE_SLUG_PATTERN, ISO_DATE_PATTERN, readingTime } from "./articles.js";

const reportsDirectory = path.join(process.cwd(), "content", "reports");

export const REPORT_VOLUMES = [
  { order: 0, key: "综合总论", label: "卷首 · 综合总论", shortLabel: "综合总论" },
  { order: 1, key: "科技与 AI 算力", label: "第一卷 · 数字平台、AI 算力与半导体设备", shortLabel: "科技与 AI 算力" },
  { order: 2, key: "高端制造与能源", label: "第二卷 · 全球高端制造、电网基建与周期龙头", shortLabel: "高端制造与能源" },
  { order: 3, key: "全球医疗与制药", label: "第三卷 · 全球医疗与创新药边界", shortLabel: "全球医疗与制药" },
  { order: 4, key: "全球消费与品牌", label: "第四卷 · 全球消费品与多品牌运营", shortLabel: "全球消费与品牌" },
];

let cacheList = null;
let cacheBySlug = null;
let cacheVersion = 0;
let watcherStarted = false;

export function invalidateReportsCache() {
  cacheList = null;
  cacheBySlug = null;
  cacheVersion += 1;
}

function ensureWatcher() {
  if (watcherStarted || !fs.existsSync(reportsDirectory)) return;
  watcherStarted = true;
  try {
    fs.watch(reportsDirectory, { persistent: false }, () => invalidateReportsCache()).unref?.();
  } catch { /* Platforms without fs.watch fall back to manual invalidation. */ }
}

function toIsoDate(value, fileName, fieldName = "date") {
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw new Error(`Report ${fileName} has an invalid ${fieldName}`);
    return value.toISOString().slice(0, 10);
  }
  const normalized = String(value).trim();
  if (!ISO_DATE_PATTERN.test(normalized)) {
    throw new Error(`Report ${fileName} has an invalid ${fieldName} (expected YYYY-MM-DD)`);
  }
  const date = new Date(`${normalized}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== normalized) {
    throw new Error(`Report ${fileName} has an invalid ${fieldName}`);
  }
  return normalized;
}

function requireString(data, key, fileName) {
  const val = typeof data[key] === "string" ? data[key].trim() : "";
  if (!val) throw new Error(`Report ${fileName} is missing required string field "${key}"`);
  return val;
}

export function parseReportSource(fileName, source) {
  if (!fileName.endsWith(".md")) throw new Error(`Report ${fileName} must have a .md extension`);
  const slug = fileName.replace(/\.md$/, "");
  if (!ARTICLE_SLUG_PATTERN.test(slug)) {
    throw new Error(`Report ${fileName} has an invalid slug "${slug}"`);
  }

  const { data, content } = matter(source);
  const title = requireString(data, "title", fileName);
  const company = requireString(data, "company", fileName);
  const ticker = requireString(data, "ticker", fileName);
  const volume = requireString(data, "volume", fileName);
  const summary = requireString(data, "summary", fileName);
  const price = requireString(data, "price", fileName);
  const dcf = requireString(data, "dcf", fileName);
  const mos = requireString(data, "mos", fileName);
  const irr = requireString(data, "irr", fileName);
  const rating = requireString(data, "rating", fileName);

  if (!data.date) throw new Error(`Report ${fileName} is missing a date`);
  const date = toIsoDate(data.date, fileName, "date");
  const updated = data.updated ? toIsoDate(data.updated, fileName, "updated") : null;
  if (updated && updated < date) throw new Error(`Report ${fileName} has an updated date before its publication date`);

  if (!content.trim()) throw new Error(`Report ${fileName} must have a non-empty body`);

  const volumeOrder = Number(data.volumeOrder);
  const reportOrder = Number(data.reportOrder);
  if (!Number.isInteger(volumeOrder) || volumeOrder < 0) {
    throw new Error(`Report ${fileName} has invalid volumeOrder`);
  }
  if (!Number.isInteger(reportOrder) || reportOrder < 0) {
    throw new Error(`Report ${fileName} has invalid reportOrder`);
  }

  const mosTone = ["positive", "negative", "neutral"].includes(data.mosTone) ? data.mosTone : "neutral";
  const tags = Array.isArray(data.tags) ? data.tags.map((t) => String(t).trim()).filter(Boolean) : [];
  const bearDownside = typeof data.bearDownside === "string" ? data.bearDownside.trim() : "";

  return {
    slug,
    title,
    company,
    ticker,
    volume,
    volumeOrder,
    reportOrder,
    date,
    updated,
    price,
    dcf,
    mos,
    mosTone,
    irr,
    bearDownside,
    rating,
    summary,
    tags,
    readingMinutes: readingTime(content),
    content,
  };
}

function loadReportsCache() {
  if (cacheList) return { list: cacheList, bySlug: cacheBySlug, version: cacheVersion };
  if (!fs.existsSync(reportsDirectory)) return { list: [], bySlug: new Map(), version: cacheVersion };
  ensureWatcher();
  const names = fs.readdirSync(reportsDirectory).filter((n) => n.endsWith(".md")).sort();
  const list = names
    .map((fileName) => parseReportSource(fileName, fs.readFileSync(path.join(reportsDirectory, fileName), "utf8")))
    .sort((a, b) => a.volumeOrder - b.volumeOrder || a.reportOrder - b.reportOrder || a.slug.localeCompare(b.slug));
  const bySlug = new Map(list.map((r) => [r.slug, r]));
  cacheList = list;
  cacheBySlug = bySlug;
  cacheVersion += 1;
  return { list, bySlug, version: cacheVersion };
}

export function getReportsCacheVersion() {
  return loadReportsCache().version;
}

export function getAllReports() {
  return loadReportsCache().list;
}

export function getReportBySlug(slug) {
  if (typeof slug !== "string" || !ARTICLE_SLUG_PATTERN.test(slug)) return null;
  return loadReportsCache().bySlug.get(slug) ?? null;
}

export function getAdjacentReports(slug) {
  const list = getAllReports();
  const index = list.findIndex((r) => r.slug === slug);
  if (index === -1) return { prev: null, next: null };
  const slim = (r) => (r ? { slug: r.slug, company: r.company, title: r.title, volume: r.volume } : null);
  return {
    prev: slim(index > 0 ? list[index - 1] : null),
    next: slim(index < list.length - 1 ? list[index + 1] : null),
  };
}
