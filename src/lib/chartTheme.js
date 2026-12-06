// Deterministic institutional color tokens for ECharts.
// Calibrated to pair with the Deep Aegean Petrol accent and architectural stone/ink surfaces,
// avoiding raw gain-green and loss-red so semantic P&L stays unambiguous.

const LIGHT_THEME = {
  accent: "#0b5d6b",
  areaTop: "rgba(11, 93, 107, 0.17)",
  areaMid: "rgba(11, 93, 107, 0.05)",
  areaBottom: "rgba(11, 93, 107, 0.00)",
  pointer: "rgba(11, 93, 107, 0.36)",
  foreground: "#101720",
  muted: "#475464",
  subtle: "#576576",
  grid: "rgba(16, 23, 32, 0.07)",
  tooltip: "rgba(255, 255, 255, 0.98)",
  border: "rgba(16, 23, 32, 0.16)",
  shadow: "rgba(16, 23, 32, 0.11)",
  surface: "#ffffff",
  positive: "#0b7a4b",
  negative: "#b91c3c",
  series: [
    "#0b5d6b", // Deep Aegean Petrol
    "#b86e14", // Burnished Ochre
    "#3a4f96", // Prussian Slate Indigo
    "#7b3c7d", // Deep Mulberry
    "#1f7a9c", // Alpine Cerulean
    "#a84a28", // Sienna Umber
    "#506d7a", // Mineral Slate
  ],
  other: "#8d9aa8",
};

const DARK_THEME = {
  accent: "#4ac7db",
  areaTop: "rgba(74, 199, 219, 0.24)",
  areaMid: "rgba(74, 199, 219, 0.07)",
  areaBottom: "rgba(74, 199, 219, 0.00)",
  pointer: "rgba(104, 214, 231, 0.44)",
  foreground: "#f1f5f8",
  muted: "#9aa8b8",
  subtle: "#8696a8",
  grid: "rgba(154, 168, 184, 0.10)",
  tooltip: "rgba(17, 23, 29, 0.98)",
  border: "rgba(154, 168, 184, 0.24)",
  shadow: "rgba(0, 0, 0, 0.50)",
  surface: "#11171d",
  positive: "#34d399",
  negative: "#fb7185",
  series: [
    "#4ac7db", // Luminous Glacier Petrol
    "#e8a848", // Warm Brass Ochre
    "#7c95e8", // Soft Periwinkle Indigo
    "#c984cc", // Muted Orchid Plum
    "#5db5e6", // Clear Arctic Sky
    "#e88a62", // Warm Copper
    "#86a8b8", // Silver Mineral
  ],
  other: "#526273",
};

export function getChartTheme(darkMode) {
  return darkMode ? DARK_THEME : LIGHT_THEME;
}

export function getChartFontFamily() {
  if (typeof window === "undefined") {
    return "Inter, -apple-system, BlinkMacSystemFont, sans-serif";
  }
  const value = getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim();
  return value || "Inter, -apple-system, BlinkMacSystemFont, sans-serif";
}

// Keep alias for compatibility
export const getMonoFontFamily = getChartFontFamily;
