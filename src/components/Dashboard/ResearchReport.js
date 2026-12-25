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
          <p className={styles.researchDescription}>21–25 Dec: Year-end tax trimming to 9 holdings (67.7% invested; IXUS/SMH/SOXX added), US–China 6-month truce, Core PCE 3.4%, AZN pipeline split, and 24 Dec ETF NAVs.</p>
        </div>
        <div className={styles.researchMeta}>
          <span>Cut-off</span>
          <strong>2026-12-25 08:20 UTC</strong>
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
