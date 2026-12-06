import { useMemo, useState } from "react";
import { CHART_RANGES, DAY_MS, getChartFontFamily, getChartTheme, parseChartDate, sliceByRange } from "../../lib/chartTheme";
import { useEChart } from "../../lib/useEChart";
import { EmptyState } from "./AllocationView";
import styles from "../../styles/Dashboard.module.css";

const formatPct = (v) => (Number.isFinite(v) ? `${v >= 0 ? "+" : ""}${v.toFixed(2)}%` : "--");

export default function PerformanceChart({ data, darkMode }) {
  const [range, setRange] = useState("ALL");
  const normalizedData = useMemo(
    () => data.map((p) => ({ date: p?.date ?? "", value: Number(p?.netPerformanceInPercentage) })).filter((p) => Number.isFinite(p.value)),
    [data],
  );
  const visibleData = useMemo(() => sliceByRange(normalizedData, range), [normalizedData, range]);

  const spanDays = useMemo(() => {
    if (normalizedData.length < 2) return 0;
    const first = parseChartDate(normalizedData[0]?.date);
    const last = parseChartDate(normalizedData.at(-1)?.date);
    return first !== null && last !== null ? Math.max(0, (last - first) / DAY_MS) : 0;
  }, [normalizedData]);

  const stats = useMemo(() => {
    if (!visibleData.length) return { delta: NaN, high: NaN, low: NaN };
    let high = -Infinity;
    let low = Infinity;
    for (const p of visibleData) {
      if (p.value > high) high = p.value;
      if (p.value < low) low = p.value;
    }
    return { delta: visibleData.at(-1).value - visibleData[0].value, high, low };
  }, [visibleData]);

  const theme = useMemo(() => getChartTheme(darkMode), [darkMode]);
  const option = useMemo(() => {
    const chartFont = getChartFontFamily();
    const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const lastPoint = visibleData.at(-1);
    const lastValue = lastPoint ? Number(lastPoint.value.toFixed(2)) : null;
    const crossesZero = Number.isFinite(stats.low) && Number.isFinite(stats.high) && stats.low < 0 && stats.high > 0;
    return {
      animation: !reduceMotion,
      animationDuration: 360,
      animationDurationUpdate: 240,
      animationEasing: "cubicOut",
      tooltip: {
        trigger: "axis",
        backgroundColor: theme.tooltip,
        borderColor: theme.border,
        borderWidth: 1,
        borderRadius: 6,
        padding: [10, 14],
        extraCssText: `box-shadow: 0 10px 26px ${theme.shadow}; font-variant-numeric: tabular-nums;`,
        textStyle: { color: theme.foreground, fontFamily: chartFont, fontSize: 13 },
        formatter: (params) => {
          const point = params[0];
          const value = Number(point.value);
          return `<div style="font-size:12px;color:${theme.subtle};margin-bottom:6px">${point.axisValue}</div>`
            + `<div style="display:flex;align-items:center;justify-content:space-between;gap:18px">`
            + `<span style="display:inline-flex;align-items:center;gap:6px;color:${theme.muted};font-size:13px"><span style="width:7px;height:7px;border-radius:999px;background:${theme.accent};display:inline-block"></span>Net return</span>`
            + `<strong style="font-size:14px;font-weight:600;color:${value >= 0 ? theme.positive : theme.negative}">${value >= 0 ? "+" : ""}${value.toFixed(2)}%</strong></div>`;
        },
        axisPointer: { type: "line", lineStyle: { color: theme.pointer, type: "dashed", width: 1 } },
      },
      grid: { left: 14, right: 24, top: 24, bottom: 14, containLabel: true },
      xAxis: {
        type: "category", boundaryGap: false, data: visibleData.map((p) => p.date), axisTick: { show: false },
        axisLabel: { color: theme.muted, fontFamily: chartFont, fontSize: 12, hideOverlap: true, alignMinLabel: "left", alignMaxLabel: "right", margin: 14 },
        axisLine: { lineStyle: { color: theme.grid } },
      },
      yAxis: {
        type: "value", scale: true, axisLine: { show: false }, axisTick: { show: false }, splitNumber: 5,
        axisLabel: { formatter: (v) => `${v > 0 ? "+" : ""}${v}%`, color: theme.muted, fontFamily: chartFont, fontSize: 12 },
        splitLine: { lineStyle: { color: theme.grid, type: "solid" } },
      },
      series: [{
        data: visibleData.map((p) => Number(p.value.toFixed(2))),
        type: "line", smooth: 0.14, showSymbol: false, symbol: "circle", symbolSize: 6,
        lineStyle: { color: theme.accent, width: 2.2 },
        itemStyle: { color: theme.accent, borderColor: theme.surface, borderWidth: 2 },
        emphasis: { focus: "series", scale: true },
        ...(lastPoint ? {
          markPoint: {
            silent: true, symbol: "circle", symbolSize: 8, label: { show: false },
            itemStyle: { color: theme.accent, borderColor: theme.surface, borderWidth: 2, shadowBlur: 10, shadowColor: theme.pointer },
            data: [{ coord: [lastPoint.date, lastValue] }],
          },
        } : {}),
        ...(crossesZero ? {
          markLine: {
            silent: true, symbol: "none", lineStyle: { color: theme.border, type: "dashed", width: 1 },
            label: { show: true, position: "insideEndTop", formatter: "0%", color: theme.subtle, fontFamily: chartFont, fontSize: 11, distance: 4 },
            data: [{ yAxis: 0 }],
          },
        } : {}),
        areaStyle: {
          color: {
            type: "linear", x: 0, y: 0, x2: 0, y2: 1,
            colorStops: [{ offset: 0, color: theme.areaTop }, { offset: 0.55, color: theme.areaMid }, { offset: 1, color: theme.areaBottom }],
          },
        },
      }],
    };
  }, [visibleData, stats.low, stats.high, theme]);

  const { ref: chartRef } = useEChart(visibleData.length > 0, option);

  if (!normalizedData.length) {
    return (
      <EmptyState
        icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="m4 16 5-5 4 3 7-8M17 6h3v3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg>}
        title="No performance history"
        description="Performance observations will appear after the next sync."
      />
    );
  }

  const deltaClass = !Number.isFinite(stats.delta) ? "" : (stats.delta >= 0 ? styles.positive : styles.negative);
  const label = `Cumulative return chart from ${visibleData[0]?.date} to ${visibleData.at(-1)?.date}, range high ${formatPct(stats.high)}, range low ${formatPct(stats.low)}, range delta ${formatPct(stats.delta)}`;

  return (
    <div>
      <div className={styles.panelHeader}>
        <div>
          <h2 className={styles.panelTitle}>Cumulative return</h2>
          <p className={styles.panelDescription}>Time-weighted net performance across the selected scope.</p>
        </div>
        <div className={styles.rangeGroup} role="group" aria-label="Chart timeframe">
          {CHART_RANGES.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={Boolean(item.days && spanDays < item.days * 0.6)}
              onClick={() => setRange(item.id)}
              className={`${styles.rangeButton} ${range === item.id ? styles.rangeButtonActive : ""}`}
              aria-pressed={range === item.id}
            >
              {item.label || item.id}
            </button>
          ))}
        </div>
      </div>
      <div className={styles.chartStage}>
        <div className={styles.chartStatsBar}>
          <div className={styles.chartStatItem}><span className={styles.panelLabel}>Window</span><span className={styles.chartStatValue}>{visibleData[0]?.date} to {visibleData.at(-1)?.date}</span></div>
          <div className={styles.chartStatItem}><span className={styles.panelLabel}>Range high</span><span className={styles.chartStatValue}>{formatPct(stats.high)}</span></div>
          <div className={styles.chartStatItem}><span className={styles.panelLabel}>Range low</span><span className={styles.chartStatValue}>{formatPct(stats.low)}</span></div>
          <div className={styles.chartStatItem}><span className={styles.panelLabel}>Range delta</span><span className={`${styles.chartStatValue} ${deltaClass}`}>{formatPct(stats.delta)}</span></div>
        </div>
        <div ref={chartRef} className={styles.chartContainer} role="img" aria-label={label} />
      </div>
    </div>
  );
}
