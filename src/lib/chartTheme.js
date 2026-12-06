const LIGHT = {
  accent: "#0b5d6b", areaTop: "rgba(11, 93, 107, 0.17)", areaMid: "rgba(11, 93, 107, 0.05)",
  areaBottom: "rgba(11, 93, 107, 0.00)", pointer: "rgba(11, 93, 107, 0.36)", foreground: "#101720",
  muted: "#475464", subtle: "#576576", grid: "rgba(16, 23, 32, 0.07)", tooltip: "rgba(255, 255, 255, 0.98)",
  border: "rgba(16, 23, 32, 0.16)", shadow: "rgba(16, 23, 32, 0.11)", surface: "#ffffff",
  positive: "#0b7a4b", negative: "#b91c3c", other: "#8d9aa8",
  series: ["#0b5d6b", "#b86e14", "#3a4f96", "#7b3c7d", "#1f7a9c", "#a84a28", "#506d7a"],
};

const DARK = {
  accent: "#4ac7db", areaTop: "rgba(74, 199, 219, 0.24)", areaMid: "rgba(74, 199, 219, 0.07)",
  areaBottom: "rgba(74, 199, 219, 0.00)", pointer: "rgba(104, 214, 231, 0.44)", foreground: "#f1f5f8",
  muted: "#9aa8b8", subtle: "#8696a8", grid: "rgba(154, 168, 184, 0.10)", tooltip: "rgba(17, 23, 29, 0.98)",
  border: "rgba(154, 168, 184, 0.24)", shadow: "rgba(0, 0, 0, 0.50)", surface: "#11171d",
  positive: "#34d399", negative: "#fb7185", other: "#526273",
  series: ["#4ac7db", "#e8a848", "#7c95e8", "#c984cc", "#5db5e6", "#e88a62", "#86a8b8"],
};

const FALLBACK_FONT = "Inter, -apple-system, BlinkMacSystemFont, sans-serif";
export const getChartTheme = (darkMode) => (darkMode ? DARK : LIGHT);
export const getChartFontFamily = () =>
  (typeof window === "undefined" ? FALLBACK_FONT : getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim() || FALLBACK_FONT);
export const getMonoFontFamily = getChartFontFamily;

export const DAY_MS = 24 * 60 * 60 * 1000;
export const CHART_RANGES = [
  { id: "1M", days: 30 }, { id: "3M", days: 90 }, { id: "6M", days: 180 },
  { id: "YTD", ytd: true }, { id: "1Y", days: 365 }, { id: "ALL", label: "All" },
];

export const parseChartDate = (value) => {
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
};

export function sliceByRange(data, rangeId) {
  if (!data.length || rangeId === "ALL") return data;
  const lastTime = parseChartDate(data.at(-1)?.date);
  if (lastTime === null) return data;
  const range = CHART_RANGES.find((item) => item.id === rangeId);
  const cutoff = rangeId === "YTD"
    ? Date.UTC(new Date(lastTime).getUTCFullYear(), 0, 1)
    : (range?.days ? lastTime - range.days * DAY_MS : null);
  if (cutoff === null) return data;
  const filtered = data.filter((item) => {
    const t = parseChartDate(item.date);
    return t !== null && t >= cutoff;
  });
  return filtered.length >= 2 ? filtered : data;
}
