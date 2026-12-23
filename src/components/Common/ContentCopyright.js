import { absoluteUrl, copyrightCurrentYear, copyrightOwner, siteName } from "../../lib/site";
import styles from "../../styles/Footer.module.css";

export default function ContentCopyright({ path, date, kind = "研报" }) {
  const year = date && /^\d{4}/.test(date) ? Number(date.slice(0, 4)) : copyrightCurrentYear;
  const canonicalUrl = absoluteUrl(path);

  return (
    <aside className={styles.contentCopyright} aria-label="版权与免责声明">
      <p className={styles.contentCopyrightTitle}>
        版权声明 · © {year} {copyrightOwner}（{siteName}）
      </p>
      <p className={styles.contentCopyrightBody}>
        本{kind}由 {copyrightOwner} 整理发布，保留所有权利。欢迎使用微信转发本页链接与朋友交流；如需引用或转载，请注明出处「{siteName}」并附带原文链接。文中历史数据、估值测算与判断仅代表原报告基准日时点观点，不构成任何投资建议。
      </p>
      <p className={styles.contentCopyrightLink}>
        原文链接：<code>{canonicalUrl}</code>
      </p>
    </aside>
  );
}
