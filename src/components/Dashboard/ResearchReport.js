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
          <p className={styles.researchDescription}>30 Nov–5 Dec: 27 holdings (NetEase added, Alphabet #1), NVIDIA NT 10-Q &amp; ICFR non-reliance, Amazon $13B convertibles, US payrolls drop, and 4 Dec ETF NAVs.</p>
        </div>
        <div className={styles.researchMeta}>
          <span>Cut-off</span>
          <strong>2026-12-05 12:00 UTC</strong>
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
