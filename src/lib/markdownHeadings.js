const headingCache = new Map();

export function slugifyHeading(text) {
  const cleaned = String(text || "")
    .toLowerCase()
    .replace(/[`*_~[\]()<>]/g, "")
    .replace(/[^\p{L}\p{N}\s-]/gu, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
  // Code-point slice prevents splitting UTF-16 astral surrogate pairs; strip trailing/leading hyphens.
  const bounded = Array.from(cleaned).slice(0, 72).join("").replace(/^-+|-+$/g, "");
  return bounded || "section";
}

export function createHeadingIdGenerator() {
  const used = new Set();
  const nextSuffix = new Map();
  return (text) => {
    const base = slugifyHeading(text);
    if (!used.has(base)) {
      used.add(base);
      nextSuffix.set(base, 1);
      return base;
    }
    let suffix = nextSuffix.get(base) || 1;
    let candidate = `${base}-${suffix}`;
    while (used.has(candidate)) {
      suffix += 1;
      candidate = `${base}-${suffix}`;
    }
    used.add(candidate);
    nextSuffix.set(base, suffix + 1);
    return candidate;
  };
}

export function extractTextFromNode(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractTextFromNode).join("");
  return typeof node === "object" && node.props ? extractTextFromNode(node.props.children) : "";
}

export function extractMarkdownHeadings(markdown, { minLevel = 2, maxLevel = 3 } = {}) {
  if (!markdown) return [];
  const key = `${minLevel}:${maxLevel}:${markdown.length}:${markdown.slice(0, 64)}:${markdown.slice(-64)}`;
  const cached = headingCache.get(key);
  if (cached && cached.source === markdown) return cached.headings;

  const nextId = createHeadingIdGenerator();
  const headings = [];
  let inCodeBlock = false;
  let pos = 0;
  const len = markdown.length;

  while (pos < len) {
    let end = markdown.indexOf("\n", pos);
    if (end === -1) end = len;
    const rawLine = end > pos && markdown.charCodeAt(end - 1) === 13 ? markdown.slice(pos, end - 1) : markdown.slice(pos, end);
    pos = end + 1;

    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const c0 = trimmed.charCodeAt(0);
    if ((c0 === 96 && trimmed.startsWith("```")) || (c0 === 126 && trimmed.startsWith("~~~"))) {
      inCodeBlock = !inCodeBlock;
      continue;
    }
    if (inCodeBlock || c0 !== 35) continue;

    let level = 0;
    while (level < 6 && trimmed.charCodeAt(level) === 35) level += 1;
    if (level < minLevel || level > maxLevel || trimmed.charCodeAt(level) !== 32) continue;

    const text = trimmed
      .slice(level + 1)
      .replace(/\s+#+\s*$/, "")
      .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
      .replace(/[`*_~]/g, "")
      .trim();
    if (text) headings.push({ id: nextId(text), level, text });
  }

  if (headingCache.size > 64) headingCache.clear();
  headingCache.set(key, { source: markdown, headings });
  return headings;
}
