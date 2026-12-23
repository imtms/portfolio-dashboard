import { useEffect, useRef } from "react";
import Link from "next/link";
import Navbar from "../../components/Layout/Navbar";
import SeoHead from "../../components/Common/SeoHead";
import ShareBar from "../../components/Common/ShareBar";
import ContentCopyright from "../../components/Common/ContentCopyright";
import { DesktopToc, MarkdownBody, MobileToc, useActiveHeading, useMarkdownHeadings } from "../../components/Common/MarkdownTocView";
import { useTheme } from "../../hooks/useTheme";
import { getAdjacentReports, getAllReports, getReportBySlug } from "../../lib/reports";
import { absoluteUrl, copyrightCurrentYear, copyrightOwner, defaultOgImage, defaultWeChatImage, siteName } from "../../lib/site";
import styles from "../../styles/Reports.module.css";

const formatDate = (date) =>
  new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${date}T00:00:00Z`),
  );

function ReadingProgress({ slug }) {
  const fillRef = useRef(null);
  useEffect(() => {
    if ((typeof CSS !== "undefined" && CSS.supports("animation-timeline", "scroll()")) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      return undefined;
    }
    let frameId = null;
    const schedule = () => {
      if (frameId !== null) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = null;
        if (!fillRef.current) return;
        const max = document.documentElement.scrollHeight - window.innerHeight;
        fillRef.current.style.transform = `scaleX(${max <= 0 ? 0 : Math.min(1, Math.max(0, window.scrollY / max))})`;
      });
    };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frameId !== null) window.cancelAnimationFrame(frameId);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [slug]);
  return <div className={styles.progressTrack} aria-hidden="true"><div ref={fillRef} className={styles.progressFill} /></div>;
}

export default function ReportDetail({ report, prev, next }) {
  const { darkMode, toggleDarkMode } = useTheme();
  const headings = useMarkdownHeadings(report.content, 2, 3);
  const activeId = useActiveHeading(headings);
  const path = `/reports/${report.slug}`;
  const author = { "@type": "Person", name: copyrightOwner, url: absoluteUrl() };
  const publisher = {
    "@type": "Organization",
    name: siteName,
    url: absoluteUrl(),
    logo: { "@type": "ImageObject", url: absoluteUrl(defaultWeChatImage) },
  };
  const copyrightYear = Number((report.updated || report.date || "").slice(0, 4)) || copyrightCurrentYear;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${absoluteUrl(path)}#report`,
    mainEntityOfPage: { "@type": "WebPage", "@id": absoluteUrl(path) },
    headline: report.title,
    description: report.summary,
    image: absoluteUrl(defaultOgImage),
    datePublished: report.date,
    ...(report.updated ? { dateModified: report.updated } : {}),
    author,
    publisher,
    copyrightHolder: author,
    copyrightYear,
    inLanguage: "zh-CN",
    keywords: report.tags,
  };
  const hasToc = headings.length >= 2;
  const mosItemClass =
    report.mosTone === "positive"
      ? `${styles.snapshotItem} ${styles.snapshotItemPositive}`
      : report.mosTone === "negative"
        ? `${styles.snapshotItem} ${styles.snapshotItemNegative}`
        : styles.snapshotItem;

  return (
    <>
      <Navbar activeSection="reports" darkMode={darkMode} toggleDarkMode={toggleDarkMode} />
      <SeoHead
        title={`${report.title} | ${siteName}`}
        description={report.summary}
        path={path}
        type="article"
        publishedTime={report.date}
        modifiedTime={report.updated}
        structuredData={structuredData}
      />
      <ReadingProgress slug={report.slug} />

      <main className={`${styles.reportShellLayout}${hasToc ? "" : ` ${styles.reportShellSingle}`}`} id="top">
        <Link href="/reports" className={styles.backLink}>← 返回深度研报合集</Link>
        <div className={hasToc ? styles.reportBodyGrid : styles.reportBodyGridSingle}>
          <div className={styles.reportMain}>
            <article>
              <header className={styles.reportHeader}>
                <div className={styles.reportEyebrow}>
                  <span>{report.volume}</span>
                  <span aria-hidden="true">·</span>
                  <span>{report.ticker}</span>
                  {report.rank > 0 && <><span aria-hidden="true">·</span><span>统一严苛估值总排 #{report.rank}</span></>}
                </div>
                <h1 id="main-content" tabIndex={-1}>{report.title}</h1>
                <div className={styles.reportByline}>
                  <span>{copyrightOwner} · {siteName}</span><span aria-hidden="true">·</span>
                  <time dateTime={report.date}>{formatDate(report.date)}</time><span aria-hidden="true">·</span>
                  <span>{report.readingMinutes} 分钟阅读</span>
                  {report.updated && report.updated !== report.date && (
                    <><span aria-hidden="true">·</span><span>更新于 <time dateTime={report.updated}>{formatDate(report.updated)}</time></span></>
                  )}
                </div>
                <div style={{ marginBlockStart: "0.75rem" }}>
                  <ShareBar title={`${report.title} | ${siteName}`} description={report.summary} path={path} />
                </div>
                <p className={styles.reportSummaryLead}>{report.summary}</p>
                {report.volumeOrder > 0 && (
                  <div className={styles.snapshotGrid} aria-label="估值摘要">
                    <div className={styles.snapshotItem}>
                      <span className={styles.snapshotKey}>基准锚定市价</span>
                      <span className={styles.snapshotVal}>{report.price}</span>
                    </div>
                    <div className={styles.snapshotItem}>
                      <span className={styles.snapshotKey}>严苛 DCF 基准</span>
                      <span className={styles.snapshotVal}>{report.dcf}</span>
                    </div>
                    <div className={mosItemClass}>
                      <span className={styles.snapshotKey}>安全边际</span>
                      <span className={styles.snapshotVal}>{report.mos}</span>
                    </div>
                    <div className={styles.snapshotItem}>
                      <span className={styles.snapshotKey}>隐含年化 IRR</span>
                      <span className={styles.snapshotVal}>{report.irr}</span>
                    </div>
                    <div className={styles.snapshotItem}>
                      <span className={styles.snapshotKey}>商业定性</span>
                      <span className={styles.snapshotVal}>{report.rating}</span>
                    </div>
                  </div>
                )}
                {report.tags.length > 0 && <div className={styles.reportTopics}>{report.tags.join(" · ")}</div>}
              </header>
              {hasToc && <MobileToc headings={headings} label="研报目录" />}
              <div className={styles.reportDivider} />
              <MarkdownBody markdown={report.content} className={styles.markdown} minLevel={2} maxLevel={3} tableLabel="研报数据表格" />
            </article>

            <ContentCopyright path={path} date={report.updated || report.date} kind="研报" />

            {(prev || next) && (
              <nav className={styles.reportPager} aria-label="相邻研报导航">
                {prev ? (
                  <Link href={`/reports/${prev.slug}`} className={styles.pagerCard}>
                    <span className={styles.pagerDir}>← 上一篇 · {prev.volume}</span>
                    <span className={styles.pagerTitle}>{prev.company}</span>
                  </Link>
                ) : <div />}
                {next ? (
                  <Link href={`/reports/${next.slug}`} className={`${styles.pagerCard} ${styles.pagerNext}`}>
                    <span className={styles.pagerDir}>下一篇 · {next.volume} →</span>
                    <span className={styles.pagerTitle}>{next.company}</span>
                  </Link>
                ) : <div />}
              </nav>
            )}

            <footer className={styles.reportFooterLinks}>
              <a href="#top">回到顶部 ↑</a>
              <Link href="/reports">浏览全部深度研报 →</Link>
            </footer>
          </div>
          {hasToc && <DesktopToc headings={headings} activeId={activeId} title="研报目录" ariaLabel="研报目录" />}
        </div>
      </main>
    </>
  );
}

export function getStaticPaths() {
  return { paths: getAllReports().map(({ slug }) => ({ params: { slug } })), fallback: false };
}

export function getStaticProps({ params }) {
  const report = getReportBySlug(params.slug);
  if (!report) return { notFound: true };
  const { prev, next } = getAdjacentReports(params.slug);
  return { props: { report, prev, next } };
}
