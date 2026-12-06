import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { echarts } from "../../lib/echarts";
import { getChartFontFamily, getChartTheme } from "../../lib/chartTheme";
import SortHeader from "./TableSortHeader";
import styles from "../../styles/Dashboard.module.css";

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const COLUMN_LABELS = {
  currency: "Currency",
  percentage: "Weight",
};

function EmptyState() {
  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyIcon} aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" /><path d="M15 9.5h-5a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H9M12 7v2.5M12 17.5V20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>
      </div>
      <p className={styles.emptyTitle}>No currency exposure</p>
      <span className={styles.emptyDescription}>Currency weights will appear when holdings data is available.</span>
    </div>
  );
}

export default function CurrencyHoldings({ holdings, darkMode }) {
  const chartRef = useRef(null);
  const chartInstance = useRef(null);
  const captionId = useId();
  const [sortBy, setSortBy] = useState("percentage");
  const [sortOrder, setSortOrder] = useState("desc");
  const [sortAnnouncement, setSortAnnouncement] = useState("");
  const [activeCurrency, setActiveCurrency] = useState(null);

  const hasHoldings = holdings.length > 0;
  const theme = useMemo(() => getChartTheme(darkMode), [darkMode]);

  const chartData = useMemo(() => holdings
    .toSorted((a, b) => b.percentage - a.percentage)
    .map((holding, index) => ({
      value: Number(holding.percentage.toFixed(2)),
      name: holding.currency,
      itemStyle: { color: theme.series[index % theme.series.length] },
    })), [holdings, theme]);

  const indexByCurrency = useMemo(() => {
    const map = new Map();
    chartData.forEach((item, idx) => map.set(item.name, { idx, color: item.itemStyle.color }));
    return map;
  }, [chartData]);

  const activeCenter = useMemo(() => {
    if (activeCurrency) {
      const slice = chartData.find((item) => item.name === activeCurrency);
      if (slice) {
        return {
          primary: `${slice.value.toFixed(1)}%`,
          secondary: slice.name,
          color: slice.itemStyle.color,
        };
      }
    }
    return {
      primary: `${holdings.length}`,
      secondary: "Currencies",
      color: null,
    };
  }, [activeCurrency, chartData, holdings.length]);

  const option = useMemo(() => {
    const chartFont = getChartFontFamily();
    const reduceMotion = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    return {
      animation: !reduceMotion,
      animationDuration: 360,
      animationDurationUpdate: 240,
      tooltip: {
        trigger: "item",
        backgroundColor: theme.tooltip,
        borderColor: theme.border,
        borderWidth: 1,
        borderRadius: 6,
        padding: [8, 12],
        extraCssText: `box-shadow: 0 10px 26px ${theme.shadow}; font-variant-numeric: tabular-nums;`,
        textStyle: { color: theme.foreground, fontFamily: chartFont, fontSize: 13 },
        formatter: ({ name, value, color }) => (
          `<div style="display:flex;align-items:center;gap:7px;margin-bottom:3px"><span style="width:7px;height:7px;border-radius:1.5px;background:${color};display:inline-block"></span><strong>${name}</strong></div>`
          + `<span style="color:${theme.muted};font-size:12px">${Number(value).toFixed(2)}% exposure</span>`
        ),
      },
      series: [{
        name: "Currency allocation",
        type: "pie",
        radius: ["63%", "83%"],
        center: ["50%", "50%"],
        minAngle: 2,
        padAngle: 2,
        itemStyle: { borderRadius: 3, borderColor: theme.surface, borderWidth: 2 },
        label: { show: false },
        labelLine: { show: false },
        emphasis: { scaleSize: 5 },
        data: chartData,
      }],
    };
  }, [chartData, theme]);

  useEffect(() => {
    if (!chartRef.current || !hasHoldings) return undefined;
    const instance = echarts.init(chartRef.current);
    chartInstance.current = instance;
    const observer = new ResizeObserver(() => instance.resize());
    observer.observe(chartRef.current);
    return () => {
      observer.disconnect();
      instance.dispose();
      chartInstance.current = null;
    };
  }, [hasHoldings]);

  useEffect(() => {
    if (!chartInstance.current || !hasHoldings) return undefined;
    const instance = chartInstance.current;
    instance.setOption(option, { notMerge: true });

    const handleMouseOver = (params) => {
      const slice = chartData[params.dataIndex];
      if (slice) setActiveCurrency(slice.name);
    };
    const handleMouseOut = () => setActiveCurrency(null);

    instance.on("mouseover", handleMouseOver);
    instance.on("mouseout", handleMouseOut);
    instance.on("globalout", handleMouseOut);
    return () => {
      instance.off("mouseover", handleMouseOver);
      instance.off("mouseout", handleMouseOut);
      instance.off("globalout", handleMouseOut);
    };
  }, [option, chartData, hasHoldings]);

  const highlightSlice = useCallback((currency, isRow = false) => {
    setActiveCurrency(currency);
    const entry = indexByCurrency.get(currency);
    if (entry !== undefined && chartInstance.current) {
      chartInstance.current.dispatchAction({ type: "highlight", seriesIndex: 0, dataIndex: entry.idx });
      if (!isRow) {
        chartInstance.current.dispatchAction({ type: "showTip", seriesIndex: 0, dataIndex: entry.idx });
      }
    }
  }, [indexByCurrency]);

  const clearHighlight = useCallback((currency) => {
    setActiveCurrency((prev) => (prev === currency ? null : prev));
    const entry = indexByCurrency.get(currency);
    if (entry !== undefined && chartInstance.current) {
      chartInstance.current.dispatchAction({ type: "downplay", seriesIndex: 0, dataIndex: entry.idx });
      chartInstance.current.dispatchAction({ type: "hideTip" });
    }
  }, [indexByCurrency]);

  const sortedHoldings = useMemo(() => {
    const factor = sortOrder === "asc" ? 1 : -1;
    return holdings.toSorted((a, b) => {
      const valA = a[sortBy];
      const valB = b[sortBy];
      if (typeof valA === "string" || typeof valB === "string") {
        return factor * collator.compare(String(valA ?? ""), String(valB ?? ""));
      }
      return factor * (Number(valA) - Number(valB));
    });
  }, [holdings, sortBy, sortOrder]);

  const handleSort = (column) => {
    const nextOrder = sortBy === column
      ? (sortOrder === "asc" ? "desc" : "asc")
      : (column === "currency" ? "asc" : "desc");
    setSortBy(column);
    setSortOrder(nextOrder);
    const label = COLUMN_LABELS[column] || column;
    const direction = nextOrder === "asc" ? "ascending" : "descending";
    setSortAnnouncement(`Sorted by ${label}, ${direction}, ${sortedHoldings.length} rows`);
  };

  if (!hasHoldings) return <EmptyState />;

  return (
    <div>
      <div className={styles.panelHeader}>
        <div>
          <h2 className={styles.panelTitle}>Capital by denomination</h2>
          <p className={styles.panelDescription}>Base-currency value grouped by each instrument&apos;s denomination.</p>
        </div>
      </div>

      <div className={styles.holdingsLayout}>
        <section className={styles.allocationPanel} aria-label="Exposure breakdown">
          <div className={styles.subPanelHeader}>
            <h3 className={styles.subPanelTitle}>Exposure breakdown</h3>
            <span className={styles.sectionMeta}>100% total</span>
          </div>
          <div className={styles.donutStage}>
            <div ref={chartRef} className={styles.donutContainer} aria-hidden="true" />
            <div className={styles.donutCenter} aria-hidden="true">
              <strong className={styles.donutCenterValue}>{activeCenter.primary}</strong>
              <span className={styles.donutCenterLabel}>
                {activeCenter.color && <span className={styles.donutCenterDot} style={{ background: activeCenter.color }} />}
                {activeCenter.secondary}
              </span>
            </div>
          </div>
          <div className={styles.chartLegend}>
            {chartData.map((item) => (
              <button
                type="button"
                className={`${styles.legendItem} ${activeCurrency === item.name ? styles.legendItemActive : ""}`}
                key={item.name}
                onMouseEnter={() => highlightSlice(item.name)}
                onMouseLeave={() => clearHighlight(item.name)}
                onFocus={() => highlightSlice(item.name)}
                onBlur={() => clearHighlight(item.name)}
              >
                <span className={styles.legendName}>
                  <span className={styles.legendDot} style={{ background: item.itemStyle.color }} aria-hidden="true" />
                  <span className={styles.legendText}>{item.name}</span>
                </span>
                <span className={styles.legendValue}>{item.value.toFixed(2)}%</span>
              </button>
            ))}
          </div>
        </section>

        <section className={styles.tablePanel}>
          <div className={styles.subPanelHeader}>
            <h3 className={styles.subPanelTitle}>Currency ledger</h3>
            <span className={styles.sectionMeta}>Sortable</span>
          </div>
          <div role="status" className="visually-hidden">{sortAnnouncement}</div>
          <div className={styles.tableContainer} tabIndex={0} role="region" aria-labelledby={captionId}>
            <table className={`${styles.customTable} ${styles.compactTable}`}>
              <caption id={captionId} className="visually-hidden">Portfolio currency exposure weights</caption>
              <thead>
                <tr>
                  <SortHeader column="currency" sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort}>Currency</SortHeader>
                  <SortHeader column="percentage" numeric sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort}>Weight</SortHeader>
                </tr>
              </thead>
              <tbody>
                {sortedHoldings.map((holding) => {
                  const color = indexByCurrency.get(holding.currency)?.color || theme.series[0];
                  return (
                    <tr
                      key={holding.currency}
                      className={activeCurrency === holding.currency ? styles.rowActive : undefined}
                      onMouseEnter={() => highlightSlice(holding.currency, true)}
                      onMouseLeave={() => clearHighlight(holding.currency)}
                    >
                      <th scope="row" className={styles.symbolCell}>
                        <span className={styles.currencyBadge}>
                          <span className={styles.currencyDot} style={{ background: color }} aria-hidden="true" />
                          {holding.currency}
                        </span>
                      </th>
                      <td className={`${styles.numeric} ${styles.numberCell}`}>
                        <span className={styles.allocationCell}>
                          <span className={styles.allocationTrack} aria-hidden="true">
                            <span className={styles.allocationFill} style={{ width: `${Math.max(4, Math.min(100, holding.percentage))}%`, background: color }} />
                          </span>
                          <span className={styles.allocationValue}>{holding.percentage.toFixed(2)}%</span>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
