import { getAllArticles, getArticlesCacheVersion } from "../lib/articles.js";
import { absoluteUrl } from "../lib/site.js";

const XML_ESCAPES = { "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" };
export const escapeXml = (value) => value.replace(/[<>&'"]/g, (ch) => XML_ESCAPES[ch]);

let cachedVersion = -1;
let cachedXml = "";

export default function Sitemap() {
  return null;
}

export function getServerSideProps({ res }) {
  const version = getArticlesCacheVersion();
  if (version !== cachedVersion || !cachedXml) {
    const pages = [
      { path: "/" },
      { path: "/articles" },
      ...getAllArticles().map((a) => ({ path: `/articles/${a.slug}`, updated: a.updated })),
    ];
    const entries = pages.map(({ path, updated }) =>
      `  <url><loc>${escapeXml(absoluteUrl(path))}</loc>${updated ? `<lastmod>${updated}</lastmod>` : ""}</url>`);
    cachedXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join("\n")}\n</urlset>\n`;
    cachedVersion = version;
  }
  res.setHeader("Content-Type", "application/xml; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.end(cachedXml);
  return { props: {} };
}
