export const siteUrl = "https://www.mengshi.de";
export const siteName = "TMs Portfolio";
export const copyrightOwner = "TMs";
export const copyrightStartYear = 2024;
export const copyrightCurrentYear = 2026;
export const defaultOgImage = "/share-og.png";
export const defaultWeChatImage = "/share-wechat.png";

export function absoluteUrl(path = "/") {
  return new URL(path, siteUrl).href;
}

export function getCopyrightRange() {
  return copyrightCurrentYear > copyrightStartYear
    ? `${copyrightStartYear}–${copyrightCurrentYear}`
    : String(copyrightCurrentYear);
}

export function getCopyrightNotice(lang = "zh-CN") {
  const range = getCopyrightRange();
  return lang === "en"
    ? `© ${range} ${copyrightOwner} · ${siteName}. All rights reserved.`
    : `© ${range} ${copyrightOwner} · ${siteName} 版权所有`;
}

export function buildWeChatShareText({ title, description, url }) {
  const lines = [title];
  if (description) lines.push("", description);
  lines.push("", url, `—— ${siteName} (© ${copyrightOwner})`);
  return lines.join("\n");
}
