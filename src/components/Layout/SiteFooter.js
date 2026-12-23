import Link from "next/link";
import { useRouter } from "next/router";
import { getCopyrightNotice } from "../../lib/site";
import styles from "../../styles/Footer.module.css";

export default function SiteFooter() {
  const { pathname } = useRouter();
  const isZh = pathname.startsWith("/reports") || pathname.startsWith("/articles");
  const lang = isZh ? "zh-CN" : "en";

  return (
    <footer className={styles.footer}>
      <div className={styles.footerInner}>
        <div className={styles.footerBrand}>
          <div className={styles.copyrightRow}>
            <span className={styles.miniMark} aria-hidden="true"><span /><span /><span /></span>
            <span>{getCopyrightNotice(lang)}</span>
          </div>
          <p className={styles.disclaimer}>
            {isZh
              ? "本站内容与深度研报仅供长期研究与个人记录参考，不构成任何投资建议；欢迎通过微信分享页面链接，未经授权禁止商业转载。"
              : "Portfolio records and research notes are for informational and personal research purposes only, not investment advice. Commercial redistribution without permission is prohibited."}
          </p>
        </div>
        <nav className={styles.footerNav} aria-label={isZh ? "页脚导航" : "Footer navigation"}>
          <Link href="/">Portfolio</Link>
          <Link href="/reports">{isZh ? "深度研报" : "Reports"}</Link>
          <Link href="/articles">{isZh ? "分析文章" : "Articles"}</Link>
          <Link href="/sitemap.xml" prefetch={false}>Sitemap</Link>
        </nav>
      </div>
    </footer>
  );
}
