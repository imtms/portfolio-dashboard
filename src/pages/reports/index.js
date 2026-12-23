import { useId, useMemo, useState } from "react";
import Link from "next/link";
import Navbar from "../../components/Layout/Navbar";
import SeoHead from "../../components/Common/SeoHead";
import ShareBar from "../../components/Common/ShareBar";
import { useTheme } from "../../hooks/useTheme";
import { getAllReports } from "../../lib/reports";
import { absoluteUrl, copyrightCurrentYear, copyrightOwner, defaultOgImage, siteName } from "../../lib/site";
import styles from "../../styles/Reports.module.css";

const REPORT_VOLUMES = [
  { order: 1, key: "科技与 AI 算力", label: "第一卷 · 数字平台与 AI 算力基础设施", shortLabel: "科技与 AI 算力" },
  { order: 2, key: "高端制造与能源", label: "第二卷 · 全球高端制造、能源基建与周期龙头", shortLabel: "高端制造与能源" },
  { order: 3, key: "全球医疗与制药", label: "第三卷 · 全球医疗与创新药边界", shortLabel: "全球医疗与制药" },
];

const formatDate = (date) =>
  new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );

const mosClass = (tone) => {
  if (tone === "positive") return styles.mosPositive;
  if (tone === "negative") return styles.mosNegative;
  return styles.mosNeutral;
};

export default function Reports({ reports }) {
  const { darkMode, toggleDarkMode } = useTheme();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [activeVolume, setActiveVolume] = useState("");
  const [viewMode, setViewMode] = useState("cards");

  const synthesis = useMemo(() => reports.find((r) => r.volumeOrder === 0) || null, [reports]);
  const companyReports = useMemo(() => reports.filter((r) => r.volumeOrder > 0), [reports]);

  const volumeCounts = useMemo(() => {
    const map = new Map();
    for (const r of companyReports) map.set(r.volume, (map.get(r.volume) || 0) + 1);
    return REPORT_VOLUMES.filter((v) => v.order > 0).map((v) => ({ ...v, count: map.get(v.key) || 0 }));
  }, [companyReports]);

  const filteredCompanies = useMemo(() => {
    const q = query.trim().toLowerCase();
    return companyReports.filter(
      (r) =>
        (!activeVolume || r.volume === activeVolume) &&
        (!q || `${r.company} ${r.ticker} ${r.title} ${r.summary} ${r.rating} ${r.tags.join(" ")}`.toLowerCase().includes(q)),
    );
  }, [companyReports, query, activeVolume]);

  const groupedByVolume = useMemo(() => {
    const groups = [];
    for (const vol of REPORT_VOLUMES.filter((v) => v.order > 0)) {
      const items = filteredCompanies.filter((r) => r.volume === vol.key);
      if (items.length > 0) groups.push({ ...vol, items });
    }
    return groups;
  }, [filteredCompanies]);

  const rankedCompanies = useMemo(
    () => [...filteredCompanies].sort((a, b) => (a.rank || 999) - (b.rank || 999)),
    [filteredCompanies],
  );

  const isFiltering = Boolean(query.trim() || activeVolume);
  const pageTitle = `深度研报 | ${siteName}`;
  const pageDesc =
    "十二家全球行业龙头长期基本面与统一严苛 FCFF DCF 估值深度研究合集，涵盖数字平台、AI 算力、高端制造、能源基建与全球医疗制药。";
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: pageTitle,
    description: pageDesc,
    url: absoluteUrl("/reports"),
    image: absoluteUrl(defaultOgImage),
    inLanguage: "zh-CN",
    author: { "@type": "Person", name: copyrightOwner, url: absoluteUrl("/") },
    copyrightHolder: { "@type": "Person", name: copyrightOwner, url: absoluteUrl("/") },
    copyrightYear: copyrightCurrentYear,
  };

  return (
    <>
      <Navbar activeSection="reports" darkMode={darkMode} toggleDarkMode={toggleDarkMode} />
      <SeoHead
        title={pageTitle}
        description={pageDesc}
        path="/reports"
        structuredData={structuredData}
      />
      <main className={styles.page}>
        <section className={styles.masthead}>
          <div className={styles.mastheadLead}>
            <p className={styles.mastheadEyebrow}>Deep Equity Research Compendium</p>
            <h1 id="main-content" tabIndex={-1}>深度研报合集</h1>
            <p>
              基于统一长期全资私有化持有视角、自下而上 10 年期 FCFF DCF 与归母所有者收益（OE）交叉验证体系，系统覆盖十二家全球行业龙头与跨行业综合比较。文中股价、汇率与估值均锚定各自研究基准日，不构成交易指令。
            </p>
            <div style={{ marginBlockStart: "0.9rem" }}>
              <ShareBar title={pageTitle} description={pageDesc} path="/reports" />
            </div>
          </div>
          <div className={styles.archiveStats}>
            <div className={styles.archiveStat}><b>{companyReports.length}</b><span>家全球龙头</span></div>
            <div className={styles.archiveStat}><b>{reports.length}</b><span>篇深度研报</span></div>
          </div>
        </section>

        {synthesis && !isFiltering && (
          <section className={styles.featuredSection} aria-label="综合总论">
            <Link href={`/reports/${synthesis.slug}`} className={styles.featuredCard}>
              <div>
                <div className={styles.featuredBadge}>
                  <span>卷首 · 跨行业综合总论</span>
                  <span aria-hidden="true">·</span>
                  <time dateTime={synthesis.date}>{formatDate(synthesis.date)}</time>
                </div>
                <h2>{synthesis.title}</h2>
                <p>{synthesis.summary}</p>
                <div className={styles.featuredMeta}>
                  <span>{synthesis.readingMinutes} 分钟阅读</span>
                  <span aria-hidden="true">·</span>
                  <span>五大商业模式谱系 · 五大财务核查准则 · 跨币种股债利差 · 2029 共振风险图谱</span>
                </div>
              </div>
              <span className={styles.featuredCta}>阅读综合总论 <span aria-hidden="true">→</span></span>
            </Link>
          </section>
        )}

        <section className={styles.filterBar} aria-label="研报筛选">
          <div className={styles.filterTop}>
            <div className={`search-box ${styles.searchWrap}`}>
              <label htmlFor={searchId} className="visually-hidden">搜索深度研报</label>
              <svg className="search-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
                <path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              <input
                id={searchId}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="搜索公司名称、代码、行业或关键词..."
                className="search-input"
              />
              {query && <button type="button" onClick={() => setQuery("")} className="search-clear" aria-label="清空搜索">×</button>}
            </div>

            <div className={styles.filterControls}>
              <span className={styles.filterCount} role="status">
                {isFiltering ? `匹配 ${filteredCompanies.length} / ${companyReports.length} 家龙头` : ""}
              </span>
              <div className={styles.viewToggle} role="group" aria-label="切换视图">
                <button type="button" className={styles.viewBtn} aria-pressed={viewMode === "cards"} onClick={() => setViewMode("cards")}>
                  分卷卡片
                </button>
                <button type="button" className={styles.viewBtn} aria-pressed={viewMode === "matrix"} onClick={() => setViewMode("matrix")}>
                  估值总览表
                </button>
              </div>
            </div>
          </div>

          <div className={styles.volumeStrip} role="radiogroup" aria-label="按板块筛选">
            <button type="button" role="radio" aria-checked={activeVolume === ""} onClick={() => setActiveVolume("")} className={styles.volumeTab}>
              <span>全部板块</span><span className={styles.volumeTabCount}>{companyReports.length}</span>
            </button>
            {volumeCounts.map((vol) => (
              <button
                key={vol.key}
                type="button"
                role="radio"
                aria-checked={activeVolume === vol.key}
                onClick={() => setActiveVolume((cur) => (cur === vol.key ? "" : vol.key))}
                className={styles.volumeTab}
              >
                <span>{vol.shortLabel}</span><span className={styles.volumeTabCount}>{vol.count}</span>
              </button>
            ))}
          </div>
        </section>

        {filteredCompanies.length === 0 ? (
          <section className={styles.emptyState}>
            <h2>没有找到匹配的研报</h2>
            <p>尝试更换关键词或切换其他行业板块。</p>
            <button type="button" className={styles.resetButton} onClick={() => { setQuery(""); setActiveVolume(""); }}>
              清空筛选条件
            </button>
          </section>
        ) : viewMode === "matrix" ? (
          <section className={styles.matrixSection} aria-label="统一严苛估值总览表">
            <div className="table-scroll" tabIndex={0} role="region" aria-label="十二大龙头统一严苛估值总览表">
              <table className={styles.matrixTable}>
                <thead>
                  <tr>
                    <th>排位</th>
                    <th>标的</th>
                    <th>代码</th>
                    <th>基准日</th>
                    <th className={styles.numCell}>锚定市价</th>
                    <th className={styles.numCell}>严苛 DCF 基准</th>
                    <th className={styles.numCell}>安全边际</th>
                    <th className={styles.numCell}>隐含 IRR</th>
                    <th className={styles.numCell}>悲观下行</th>
                    <th>商业定性</th>
                  </tr>
                </thead>
                <tbody>
                  {rankedCompanies.map((r) => (
                    <tr key={r.slug}>
                      <td>#{r.rank}</td>
                      <td>
                        <Link href={`/reports/${r.slug}`} className={styles.tableLink}>{r.company}</Link>
                      </td>
                      <td><code>{r.ticker}</code></td>
                      <td><time dateTime={r.updated || r.date}>{r.updated || r.date}</time></td>
                      <td className={styles.numCell}>{r.price}</td>
                      <td className={styles.numCell}>{r.dcf}</td>
                      <td className={styles.numCell}>
                        <span className={`${styles.mosPill} ${mosClass(r.mosTone)}`}>{r.mos}</span>
                      </td>
                      <td className={styles.numCell}>{r.irr}</td>
                      <td className={styles.numCell}>{r.bearDownside || "—"}</td>
                      <td>{r.rating}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        ) : (
          groupedByVolume.map((group) => (
            <section className={styles.volumeSection} key={group.key} aria-label={group.label}>
              <header className={styles.volumeHeader}>
                <h2>{group.label}</h2>
                <span>{group.items.length} 篇深度报告</span>
              </header>
              <div className={styles.cardGrid}>
                {group.items.map((r) => (
                  <Link href={`/reports/${r.slug}`} className={styles.reportCard} key={r.slug}>
                    <div className={styles.cardTop}>
                      <span className={styles.tickerTag}>{r.ticker}</span>
                      <span className={`${styles.mosPill} ${mosClass(r.mosTone)}`}>MoS {r.mos}</span>
                    </div>
                    <h3>{r.company}</h3>
                    <p className={styles.cardSummary}>{r.summary}</p>
                    <div className={styles.cardMetrics}>
                      <div className={styles.metricCell}>
                        <span className={styles.metricLabel}>锚定市价</span>
                        <span className={styles.metricValue}>{r.price}</span>
                      </div>
                      <div className={styles.metricCell}>
                        <span className={styles.metricLabel}>严苛 DCF</span>
                        <span className={styles.metricValue}>{r.dcf}</span>
                      </div>
                      <div className={styles.metricCell}>
                        <span className={styles.metricLabel}>隐含 IRR</span>
                        <span className={styles.metricValue}>{r.irr}</span>
                      </div>
                    </div>
                    <div className={styles.cardFoot}>
                      <span><time dateTime={r.updated || r.date}>{r.updated || r.date}</time> · {r.readingMinutes} 分钟</span>
                      <span className={styles.readLink}>阅读全文 <span aria-hidden="true">↗</span></span>
                    </div>
                  </Link>
                ))}
              </div>
            </section>
          ))
        )}
      </main>
    </>
  );
}

export function getStaticProps() {
  return {
    props: {
      reports: getAllReports().map(({ content: _content, ...report }) => report),
    },
  };
}
