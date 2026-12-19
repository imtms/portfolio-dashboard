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
          <p className={styles.researchDescription}>14–19 Dec: ECB &amp; BoJ hikes (BoE hold), AstraZeneca $10.1B Rhythm deal, Omterra €2.7B Egypt win, AWS $525M patent reversal, and 18 Dec ETF NAVs across 13 holdings.</p>
        </div>
        <div className={styles.researchMeta}>
          <span>Cut-off</span>
          <strong>2026-12-19 04:05 UTC</strong>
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
