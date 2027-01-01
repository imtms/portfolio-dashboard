import report from "../../content/portfolioReport";
import { DesktopToc, MarkdownBody, MobileToc, useActiveHeading, useMarkdownHeadings } from "../Common/MarkdownTocView";
import styles from "../../styles/Dashboard.module.css";

export default function ResearchReport() {
  const headings = useMarkdownHeadings(report, 2, 2);
  const activeId = useActiveHeading(headings);

  return (
    <article className={styles.researchReport}>
      <header className={styles.researchHeader}>
        <div>
          <h2 className={styles.researchTitle}>Portfolio weekly research</h2>
          <p className={styles.researchDescription}>28 Dec–1 Jan: Year-end redeployment to 11 holdings (78.4% invested; VGIT 9.35%, LVMH &amp; Krones added, ENR.DE exited), hawkish FOMC minutes driving 10Y yield to 5.21% / real 3.01%, S&amp;P 500 +6.14% 2026 wrap, and 31 Dec ETF NAVs.</p>
        </div>
        <div className={styles.researchMeta}>
          <span>Cut-off</span>
          <strong>2027-01-01 15:55 UTC</strong>
        </div>
      </header>
      <MobileToc headings={headings} label="Jump to section" />
      <div className={styles.researchGrid}>
        <MarkdownBody markdown={report} minLevel={2} maxLevel={2} tableLabel="Research data table" />
        <DesktopToc headings={headings} activeId={activeId} title="On this report" ariaLabel="On this report" />
      </div>
    </article>
  );
}
