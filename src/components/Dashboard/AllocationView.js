import { useCallback, useId, useMemo, useState } from "react";
import { getChartFontFamily, getChartTheme } from "../../lib/chartTheme";
import { useEChart } from "../../lib/useEChart";
import styles from "../../styles/Dashboard.module.css";

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function sortItems(items, sortBy, sortOrder) {
  const factor = sortOrder === "asc" ? 1 : -1;
  return items.toSorted((a, b) => {
    const valA = a[sortBy];
    const valB = b[sortBy];
    return typeof valA === "string" || typeof valB === "string"
      ? factor * collator.compare(String(valA ?? ""), String(valB ?? ""))
      : factor * (Number(valA) - Number(valB));
  });
}

export function SortHeader({ column, numeric = false, sortBy, sortOrder, onSort, children }) {
  const active = sortBy === column;
  return (
    <th scope="col" className={numeric ? styles.numeric : undefined} aria-sort={active ? (sortOrder === "asc" ? "ascending" : "descending") : undefined}>
      <button type="button" className={`${styles.sortButton} ${numeric ? styles.sortButtonNumeric : ""}`} onClick={() => onSort(column)}>
        <span>{children}</span>
        <svg className={styles.sortIcon} viewBox="0 0 12 12" fill="none" aria-hidden="true">
          <path d="M3.5 4.75 6 2.25l2.5 2.5" className={styles.sortArrowAsc} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M3.5 7.25 6 9.75l2.5-2.5" className={styles.sortArrowDesc} stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </th>
  );
}

export function EmptyState({ icon, title, description }) {
  return (
    <div className={styles.emptyState}>
      <div className={styles.emptyIcon} aria-hidden="true">{icon}</div>
      <p className={styles.emptyTitle}>{title}</p>
      <span className={styles.emptyDescription}>{description}</span>
    </div>
  );
}

export default function AllocationView({
  darkMode, title, description, headerExtra, chartTitle, chartMeta, tooltipSuffix, seriesName,
  tableTitle, tableMeta, tableCaption, compactTable = false,
  chartData, sliceLookup, activeCenter, activeSliceKey, setActiveSliceKey, setActiveRowKey,
  columns, defaultSort, textColumns = [], rows, emptyMessage, renderRow,
}) {
  const captionId = useId();
  const [sortBy, setSortBy] = useState(defaultSort);
  const [sortOrder, setSortOrder] = useState("desc");
  const [announcement, setAnnouncement] = useState("");
  const theme = useMemo(() => getChartTheme(darkMode), [darkMode]);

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
        formatter: ({ name, value, color }) =>
          `<div style="display:flex;align-items:center;gap:7px;margin-bottom:3px"><span style="width:7px;height:7px;border-radius:1.5px;background:${color};display:inline-block"></span><strong>${name}</strong></div>`
          + `<span style="color:${theme.muted};font-size:12px">${Number(value).toFixed(2)}% ${tooltipSuffix}</span>`,
      },
      series: [{
        name: seriesName,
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
  }, [chartData, theme, tooltipSuffix, seriesName]);

  const handlers = useMemo(() => ({
    mouseover: (params) => {
      const slice = chartData[params.dataIndex];
      if (!slice) return;
      setActiveRowKey?.(null);
      setActiveSliceKey(slice.key);
    },
    mouseout: () => { setActiveRowKey?.(null); setActiveSliceKey(null); },
    globalout: () => { setActiveRowKey?.(null); setActiveSliceKey(null); },
  }), [chartData, setActiveRowKey, setActiveSliceKey]);

  const { ref: chartRef, dispatch } = useEChart(chartData.length > 0, option, handlers);

  const highlightSlice = useCallback((key, isRow = false) => {
    const entry = sliceLookup.get(key);
    if (!entry) return;
    setActiveSliceKey(entry.key);
    setActiveRowKey?.(isRow ? key : null);
    dispatch({ type: "highlight", seriesIndex: 0, dataIndex: entry.idx });
    if (!isRow) dispatch({ type: "showTip", seriesIndex: 0, dataIndex: entry.idx });
  }, [sliceLookup, setActiveSliceKey, setActiveRowKey, dispatch]);

  const clearHighlight = useCallback((key) => {
    const entry = sliceLookup.get(key);
    if (!entry) return;
    setActiveSliceKey((prev) => (prev === entry.key ? null : prev));
    setActiveRowKey?.((prev) => (prev === key ? null : prev));
    dispatch({ type: "downplay", seriesIndex: 0, dataIndex: entry.idx });
    dispatch({ type: "hideTip" });
  }, [sliceLookup, setActiveSliceKey, setActiveRowKey, dispatch]);

  const sortedRows = useMemo(() => sortItems(rows, sortBy, sortOrder), [rows, sortBy, sortOrder]);

  const handleSort = (column) => {
    const nextOrder = sortBy === column ? (sortOrder === "asc" ? "desc" : "asc") : (textColumns.includes(column) ? "asc" : "desc");
    setSortBy(column);
    setSortOrder(nextOrder);
    const col = columns.find((c) => c.key === column);
    setAnnouncement(`Sorted by ${col?.label || column}, ${nextOrder === "asc" ? "ascending" : "descending"}, ${sortedRows.length} rows`);
  };

  return (
    <div>
      <div className={styles.panelHeader}>
        <div>
          <h2 className={styles.panelTitle}>{title}</h2>
          <p className={styles.panelDescription}>{description}</p>
        </div>
        {headerExtra}
      </div>

      <div className={styles.holdingsLayout}>
        <section className={styles.allocationPanel} aria-label={chartTitle}>
          <div className={styles.subPanelHeader}>
            <h3 className={styles.subPanelTitle}>{chartTitle}</h3>
            <span className={styles.sectionMeta}>{chartMeta}</span>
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
                key={item.key}
                className={`${styles.legendItem} ${activeSliceKey === item.key ? styles.legendItemActive : ""}`}
                onMouseEnter={() => highlightSlice(item.key)}
                onMouseLeave={() => clearHighlight(item.key)}
                onFocus={() => highlightSlice(item.key)}
                onBlur={() => clearHighlight(item.key)}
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
            <h3 className={styles.subPanelTitle}>{tableTitle}</h3>
            <span className={styles.sectionMeta}>{tableMeta}</span>
          </div>
          <div role="status" className="visually-hidden">{announcement}</div>
          <div className={styles.tableContainer} tabIndex={0} role="region" aria-labelledby={captionId}>
            {sortedRows.length > 0 ? (
              <table className={`${styles.customTable} ${compactTable ? styles.compactTable : ""}`}>
                <caption id={captionId} className="visually-hidden">{tableCaption}</caption>
                <thead>
                  <tr>
                    {columns.map((col) => (
                      <SortHeader key={col.key} column={col.key} numeric={col.numeric} sortBy={sortBy} sortOrder={sortOrder} onSort={handleSort}>
                        {col.label}
                      </SortHeader>
                    ))}
                  </tr>
                </thead>
                <tbody>{sortedRows.map((row) => renderRow(row, { highlightSlice, clearHighlight, theme }))}</tbody>
              </table>
            ) : (
              <div className={styles.emptyTableMessage}>{emptyMessage}</div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
