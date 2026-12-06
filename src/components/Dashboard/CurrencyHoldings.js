import { useMemo, useState } from "react";
import { getChartTheme } from "../../lib/chartTheme";
import AllocationView, { EmptyState } from "./AllocationView";
import styles from "../../styles/Dashboard.module.css";

const COLUMNS = [
  { key: "currency", label: "Currency" },
  { key: "percentage", label: "Weight", numeric: true },
];

export default function CurrencyHoldings({ holdings, darkMode }) {
  const [activeCurrency, setActiveCurrency] = useState(null);
  const theme = useMemo(() => getChartTheme(darkMode), [darkMode]);

  const { chartData, sliceLookup } = useMemo(() => {
    const lookup = new Map();
    const slices = holdings.toSorted((a, b) => b.percentage - a.percentage).map((h, idx) => {
      const color = theme.series[idx % theme.series.length];
      lookup.set(h.currency, { idx, key: h.currency, color });
      return { key: h.currency, name: h.currency, value: Number(h.percentage.toFixed(2)), itemStyle: { color } };
    });
    return { chartData: slices, sliceLookup: lookup };
  }, [holdings, theme]);

  const activeCenter = useMemo(() => {
    const slice = activeCurrency && chartData.find((item) => item.key === activeCurrency);
    return slice
      ? { primary: `${slice.value.toFixed(1)}%`, secondary: slice.name, color: slice.itemStyle.color }
      : { primary: `${holdings.length}`, secondary: "Currencies", color: null };
  }, [activeCurrency, chartData, holdings.length]);

  if (!holdings.length) {
    return (
      <EmptyState
        icon={<svg width="18" height="18" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="8" stroke="currentColor" strokeWidth="1.6" /><path d="M15 9.5h-5a2 2 0 0 0 0 4h4a2 2 0 0 1 0 4H9M12 7v2.5M12 17.5V20" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" /></svg>}
        title="No currency exposure"
        description="Currency weights will appear when holdings data is available."
      />
    );
  }

  return (
    <AllocationView
      darkMode={darkMode}
      title="Capital by denomination"
      description="Base-currency value grouped by each instrument's denomination."
      chartTitle="Exposure breakdown"
      chartMeta="100% total"
      tooltipSuffix="exposure"
      seriesName="Currency allocation"
      tableTitle="Currency ledger"
      tableMeta="Sortable"
      tableCaption="Portfolio currency exposure weights"
      compactTable
      chartData={chartData}
      sliceLookup={sliceLookup}
      activeCenter={activeCenter}
      activeSliceKey={activeCurrency}
      setActiveSliceKey={setActiveCurrency}
      columns={COLUMNS}
      defaultSort="percentage"
      textColumns={["currency"]}
      rows={holdings}
      renderRow={(h, { highlightSlice, clearHighlight }) => {
        const color = sliceLookup.get(h.currency)?.color || theme.series[0];
        return (
          <tr key={h.currency} className={activeCurrency === h.currency ? styles.rowActive : undefined} onMouseEnter={() => highlightSlice(h.currency, true)} onMouseLeave={() => clearHighlight(h.currency)}>
            <th scope="row" className={styles.symbolCell}>
              <span className={styles.currencyBadge}><span className={styles.currencyDot} style={{ background: color }} aria-hidden="true" />{h.currency}</span>
            </th>
            <td className={`${styles.numeric} ${styles.numberCell}`}>
              <span className={styles.allocationCell}>
                <span className={styles.allocationTrack} aria-hidden="true"><span className={styles.allocationFill} style={{ width: `${Math.max(4, Math.min(100, h.percentage))}%`, background: color }} /></span>
                <span className={styles.allocationValue}>{h.percentage.toFixed(2)}%</span>
              </span>
            </td>
          </tr>
        );
      }}
    />
  );
}
