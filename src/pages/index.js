import { useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePortfolioData } from "../hooks/usePortfolioData";
import { useTheme } from "../hooks/useTheme";
import Navbar from "../components/Layout/Navbar";
import LoadingSpinner from "../components/Common/LoadingSpinner";
import SeoHead from "../components/Common/SeoHead";
import ShareBar from "../components/Common/ShareBar";
import ResearchReport from "../components/Dashboard/ResearchReport";
import { absoluteUrl, copyrightCurrentYear, copyrightOwner, defaultOgImage, siteName } from "../lib/site";
import styles from "../styles/Dashboard.module.css";

const PerformanceChart = dynamic(() => import("../components/Dashboard/PerformanceChart"), { loading: () => <LoadingSpinner />, ssr: false });
const StockHoldings = dynamic(() => import("../components/Dashboard/StockHoldings"), { loading: () => <LoadingSpinner />, ssr: false });
const CurrencyHoldings = dynamic(() => import("../components/Dashboard/CurrencyHoldings"), { loading: () => <LoadingSpinner />, ssr: false });

const TABS = [
  { id: "performance", label: "Performance", icon: <path d="m3 16 5-5 4 3 7-8M16 6h3v3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /> },
  { id: "stockHoldings", label: "Assets", icon: <path d="M4 18V9M10 18V5M16 18v-7M22 18H2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /> },
  { id: "currencyHoldings", label: "Currencies", icon: <><circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.7" /><path d="M15.5 8.5h-5a2 2 0 0 0 0 4h3a2 2 0 0 1 0 4h-5M12 6.5v2M12 16.5v2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></> },
  { id: "research", label: "Research", icon: <><path d="M6 3.5h9l3 3v14H6a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2Z" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" /><path d="M14 3.5v4h4M8 12h8M8 15.5h6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></> },
];

const fmtPct = (v) => (Number.isFinite(v) ? `${v >= 0 ? "+" : ""}${v.toFixed(2)}%` : "--");
const fmtDrawdown = (v) => (!Number.isFinite(v) ? "--" : Math.abs(v) < 0.005 ? "At peak" : `${v.toFixed(2)}%`);

export default function Home() {
  const portfolio = usePortfolioData();
  const { stockHoldings, currencyHoldings, chart, isLoading, error, updatedAt } = portfolio;
  const { darkMode, toggleDarkMode } = useTheme();
  const [activeTab, setActiveTab] = useState("performance");
  const tabRefs = useRef([]);

  const summary = useMemo(() => {
    const values = chart.map((p) => Number(p?.netPerformanceInPercentage)).filter(Number.isFinite);
    const current = values.length ? values.at(-1) : NaN;
    const peak = values.length ? Math.max(...values) : NaN;
    const topHolding = stockHoldings.reduce((best, h) => (!best || h.allocationInPercentage > best.allocationInPercentage ? h : best), null);
    return { current, peak, drawdown: Number.isFinite(current) && Number.isFinite(peak) ? current - peak : NaN, topHolding };
  }, [chart, stockHoldings]);

  const tabCounts = { stockHoldings: stockHoldings.length || undefined, currencyHoldings: currencyHoldings.length || undefined, research: "19 Dec" };
  const selectTab = (index, focus = false) => {
    setActiveTab(TABS[index].id);
    if (focus) tabRefs.current[index]?.focus();
    tabRefs.current[index]?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  };
  const onTabKeyDown = (event, index) => {
    const next = { ArrowRight: (index + 1) % TABS.length, ArrowLeft: (index - 1 + TABS.length) % TABS.length, Home: 0, End: TABS.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    selectTab(next, true);
  };

  const isAtPeak = Number.isFinite(summary.drawdown) && Math.abs(summary.drawdown) < 0.005;
  const skeleton = isLoading && !chart.length && !stockHoldings.length;
  const kpis = [
    {
      label: "Net return",
      extraClass: Number.isFinite(summary.current) ? (summary.current >= 0 ? styles.summaryItemPositive : styles.summaryItemNegative) : "",
      lead: true,
      tone: Number.isFinite(summary.current) ? (summary.current >= 0 ? styles.positive : styles.negative) : "",
      value: fmtPct(summary.current),
      sub: chart.length > 0 ? `${chart.length}d tracked` : null,
    },
    {
      label: "From peak",
      tone: Number.isFinite(summary.drawdown) ? (isAtPeak ? styles.positive : styles.negative) : "",
      value: fmtDrawdown(summary.drawdown),
      sub: isAtPeak ? "Period high" : (Number.isFinite(summary.peak) ? `Peak ${fmtPct(summary.peak)}` : null),
    },
    {
      label: "Top position",
      value: summary.topHolding?.symbol || "--",
      sub: summary.topHolding ? `${(summary.topHolding.allocationInPercentage * 100).toFixed(1)}% weight` : null,
    },
    {
      label: "Coverage",
      value: stockHoldings.length || "--",
      sub: `assets · ${currencyHoldings.length} FX`,
    },
  ];

  const homeTitle = "TMs Portfolio | Wealth Console";
  const homeDesc = "Portfolio performance, asset allocation, currency exposure, and latest results research.";
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteName,
    url: absoluteUrl("/"),
    description: homeDesc,
    image: absoluteUrl(defaultOgImage),
    author: { "@type": "Person", name: copyrightOwner, url: absoluteUrl("/") },
    copyrightHolder: { "@type": "Person", name: copyrightOwner, url: absoluteUrl("/") },
    copyrightYear: copyrightCurrentYear,
  };

  return (
    <>
      <SeoHead title={homeTitle} description={homeDesc} path="/" locale="en_US" structuredData={structuredData} />
      <Navbar
        activeSection="portfolio"
        accounts={portfolio.accounts}
        selectedAccountIds={portfolio.selectedAccountIds}
        onSelectAccounts={portfolio.loadDataForAccounts}
        darkMode={darkMode}
        toggleDarkMode={toggleDarkMode}
        onRefresh={portfolio.refreshData}
        isRefreshing={portfolio.isRefreshing}
        refreshDisabled={isLoading}
        updatedAt={updatedAt}
        isStale={portfolio.isStale}
      />

      <main className={styles.page}>
        <h1 id="main-content" tabIndex={-1} className="visually-hidden">TMs Portfolio Wealth Console</h1>
        {error && <p className={styles.dataError} role="alert">{error}{updatedAt && " Showing the last loaded data."}</p>}

        <section className={styles.workspace}>
          <div className={styles.summaryStrip} role="region" aria-label="Portfolio summary">
            {kpis.map((item) => (
              <div key={item.label} className={`${styles.summaryItem} ${item.extraClass || ""}`}>
                <span className={styles.summaryLabel}>{item.label}</span>
                <div className={styles.summaryValueRow}>
                  {skeleton ? <span className={styles.summarySkeleton} aria-hidden="true" /> : (
                    <>
                      <span className={`${item.lead ? styles.summaryValueLead : styles.summaryValue} ${item.tone || ""}`}>{item.value}</span>
                      {item.sub && <span className={styles.summarySub}>{item.sub}</span>}
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className={styles.tabsBar}>
            <div className={styles.navTabs} role="tablist" aria-label="Portfolio views">
              {TABS.map((tab, i) => (
                <button
                  type="button"
                  key={tab.id}
                  id={`tab-${tab.id}`}
                  ref={(n) => { tabRefs.current[i] = n; }}
                  role="tab"
                  aria-selected={activeTab === tab.id}
                  tabIndex={activeTab === tab.id ? 0 : -1}
                  className={styles.tabButton}
                  onClick={() => selectTab(i)}
                  onKeyDown={(e) => onTabKeyDown(e, i)}
                >
                  <svg className={styles.tabIcon} viewBox="0 0 24 24" fill="none" aria-hidden="true">{tab.icon}</svg>
                  <span>{tab.label}</span>
                  {tabCounts[tab.id] !== undefined && <span className={styles.tabCount}>{tabCounts[tab.id]}</span>}
                </button>
              ))}
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <span className={styles.sectionMeta}>Base currency normalized</span>
              <ShareBar title={homeTitle} description={homeDesc} path="/" lang="en" compact />
            </div>
          </div>

          <div className={styles.contentArea} role="tabpanel" aria-labelledby={`tab-${activeTab}`} tabIndex={0}>
            {activeTab === "research" ? <ResearchReport />
              : isLoading ? <LoadingSpinner />
                : activeTab === "stockHoldings" ? <StockHoldings holdings={stockHoldings} darkMode={darkMode} />
                  : activeTab === "currencyHoldings" ? <CurrencyHoldings holdings={currencyHoldings} darkMode={darkMode} />
                    : <PerformanceChart data={chart} darkMode={darkMode} />}
          </div>
        </section>
      </main>
    </>
  );
}
