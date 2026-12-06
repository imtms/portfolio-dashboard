import { useId, useMemo, useState } from "react";
import { getChartTheme } from "../../lib/chartTheme";
import AllocationView, { EmptyState } from "./AllocationView";
import styles from "../../styles/Dashboard.module.css";

const MAX_NAMED_SLICES = 7;
const OTHER_SLICE_KEY = "__OTHER__";
const COLUMNS = [
  { key: "symbol", label: "Symbol" },
  { key: "name", label: "Instrument" },
  { key: "netPerformancePercent", label: "Return", numeric: true },
  { key: "allocationInPercentage", label: "Weight", numeric: true },
];

export default function StockHoldings({ holdings, darkMode }) {
  const filterId = useId();
  const [query, setQuery] = useState("");
  const [activeSliceKey, setActiveSliceKey] = useState(null);
  const [activeRowSymbol, setActiveRowSymbol] = useState(null);
  const theme = useMemo(() => getChartTheme(darkMode), [darkMode]);

  const { chartData, sliceLookup, otherCount, maxAllocation } = useMemo(() => {
    const sorted = holdings.toSorted((a, b) => b.allocationInPercentage - a.allocationInPercentage);
    const shouldGroup = sorted.length > MAX_NAMED_SLICES + 1;
    const primary = shouldGroup ? sorted.slice(0, MAX_NAMED_SLICES) : sorted;
    const tail = shouldGroup ? sorted.slice(MAX_NAMED_SLICES) : [];
    const lookup = new Map();
    const slices = primary.map((h, idx) => {
      const color = theme.series[idx % theme.series.length];
      lookup.set(h.symbol, { idx, key: h.symbol, color });
      return { key: h.symbol, name: h.symbol, value: Number((h.allocationInPercentage * 100).toFixed(2)), itemStyle: { color } };
    });
    if (tail.length > 0) {
      const otherWeight = tail.reduce((sum, item) => sum + item.allocationInPercentage, 0);
      const otherIdx = slices.length;
      slices.push({ key: OTHER_SLICE_KEY, name: `Other (${tail.length})`, value: Number((otherWeight * 100).toFixed(2)), itemStyle: { color: theme.other } });
      for (const h of tail) lookup.set(h.symbol, { idx: otherIdx, key: OTHER_SLICE_KEY, color: theme.other });
      lookup.set(OTHER_SLICE_KEY, { idx: otherIdx, key: OTHER_SLICE_KEY, color: theme.other });
    }
    return { chartData: slices, sliceLookup: lookup, otherCount: tail.length, maxAllocation: sorted[0]?.allocationInPercentage || 0 };
  }, [holdings, theme]);

  const activeCenter = useMemo(() => {
    if (activeRowSymbol) {
      const h = holdings.find((item) => item.symbol === activeRowSymbol);
      if (h) return { primary: `${(h.allocationInPercentage * 100).toFixed(1)}%`, secondary: h.symbol, color: sliceLookup.get(h.symbol)?.color || theme.other };
    }
    if (activeSliceKey) {
      const s = chartData.find((item) => item.key === activeSliceKey);
      if (s) return { primary: `${s.value.toFixed(1)}%`, secondary: s.name, color: s.itemStyle.color };
    }
    return { primary: `${holdings.length}`, secondary: "Positions", color: null };
  }, [activeRowSymbol, activeSliceKey, holdings, chartData, sliceLookup, theme.other]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? holdings.filter((h) => h.symbol.toLowerCase().includes(q) || h.name.toLowerCase().includes(q)) : holdings;
  }, [holdings, query]);

  if (!holdings.length) {
    return (
      <EmptyState
        icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M5 19V9M12 19V5M19 19v-7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>}
        title="No asset holdings"
        description="Holdings will appear when the selected account has invested assets."
      />
    );
  }

  return (
    <AllocationView
      darkMode={darkMode}
      title="Equity allocation"
      description="Relative position sizing and instrument-level performance."
      headerExtra={(
        <div className={`search-box ${styles.searchWrap}`}>
          <label htmlFor={filterId} className="visually-hidden">Filter asset holdings</label>
          <svg className="search-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" /><path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
          <input id={filterId} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter symbol or name..." className="search-input" />
          {query && <button type="button" onClick={() => setQuery("")} className="search-clear" aria-label="Clear filter">×</button>}
        </div>
      )}
      chartTitle="Weight breakdown"
      chartMeta={otherCount > 0 ? `Top ${MAX_NAMED_SLICES} + Other` : `${holdings.length} positions`}
      tooltipSuffix="weight"
      seriesName="Stock allocation"
      tableTitle={`Holdings ledger ${query.trim() ? `(${filtered.length}/${holdings.length})` : ""}`.trim()}
      tableMeta="Relative bars · Sortable"
      tableCaption="Equity holdings allocation and return"
      chartData={chartData}
      sliceLookup={sliceLookup}
      activeCenter={activeCenter}
      activeSliceKey={activeSliceKey}
      setActiveSliceKey={setActiveSliceKey}
      setActiveRowKey={setActiveRowSymbol}
      columns={COLUMNS}
      defaultSort="allocationInPercentage"
      textColumns={["symbol", "name"]}
      rows={filtered}
      emptyMessage={`No positions match “${query.trim()}”.`}
      renderRow={(h, { highlightSlice, clearHighlight }) => {
        const info = sliceLookup.get(h.symbol);
        const dotColor = info?.color || theme.other;
        const barColor = info?.key === OTHER_SLICE_KEY ? theme.other : dotColor;
        const width = maxAllocation > 0 ? Math.max(4, Math.min(100, (h.allocationInPercentage / maxAllocation) * 100)) : 0;
        const positive = h.netPerformancePercent >= 0;
        const active = activeRowSymbol ? activeRowSymbol === h.symbol : Boolean(activeSliceKey && info?.key === activeSliceKey);
        return (
          <tr key={`${h.symbol}-${h.name}`} className={active ? styles.rowActive : undefined} onMouseEnter={() => highlightSlice(h.symbol, true)} onMouseLeave={() => clearHighlight(h.symbol)}>
            <th scope="row" className={styles.symbolCell}>
              <span className={styles.symbolWithDot}>
                <span className={styles.currencyDot} style={{ background: dotColor }} aria-hidden="true" />
                <a className={styles.symbolLink} href={`https://xh.tms.im/${encodeURIComponent(h.symbol.trim())}`} target="_blank" rel="noopener noreferrer" aria-label={`Analyze ${h.symbol} on Xiheng`}>
                  {h.symbol}<span className={styles.symbolArrow} aria-hidden="true">↗</span>
                </a>
              </span>
            </th>
            <td className={styles.nameCell} title={h.name}>{h.name}</td>
            <td className={`${styles.numeric} ${styles.numberCell}`}>
              <span className={`${styles.returnPill} ${positive ? styles.returnPillPositive : styles.returnPillNegative}`}>
                {positive ? "+" : ""}{(h.netPerformancePercent * 100).toFixed(2)}%
              </span>
            </td>
            <td className={`${styles.numeric} ${styles.numberCell}`}>
              <span className={styles.allocationCell}>
                <span className={styles.allocationTrack} aria-hidden="true"><span className={styles.allocationFill} style={{ width: `${width}%`, background: barColor }} /></span>
                <span className={styles.allocationValue}>{(h.allocationInPercentage * 100).toFixed(2)}%</span>
              </span>
            </td>
          </tr>
        );
      }}
    />
  );
}
