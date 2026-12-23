import { useId, useMemo, useState } from "react";
import Link from "next/link";
import Navbar from "../../components/Layout/Navbar";
import SeoHead from "../../components/Common/SeoHead";
import ShareBar from "../../components/Common/ShareBar";
import { useTheme } from "../../hooks/useTheme";
import { getAllArticles } from "../../lib/articles";
import { absoluteUrl, copyrightCurrentYear, copyrightOwner, defaultOgImage, siteName } from "../../lib/site";
import styles from "../../styles/Articles.module.css";

const formatDate = (date) => new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

export default function Articles({ articles }) {
  const { darkMode, toggleDarkMode } = useTheme();
  const searchId = useId();
  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState("");

  const topTags = useMemo(() => {
    const counts = new Map();
    for (const article of articles) for (const tag of article.tags) counts.set(tag, (counts.get(tag) || 0) + 1);
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "zh-CN")).slice(0, 10);
  }, [articles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return articles.filter((a) => (!activeTag || a.tags.includes(activeTag)) && (!q || `${a.title} ${a.summary} ${a.tags.join(" ")}`.toLowerCase().includes(q)));
  }, [articles, query, activeTag]);

  const isFiltering = Boolean(query.trim() || activeTag);
  const pageTitle = `分析文章 | ${siteName}`;
  const pageDesc = "按时间整理的投资分析、财报复盘与组合研究文章。";
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: pageTitle,
    description: pageDesc,
    url: absoluteUrl("/articles"),
    image: absoluteUrl(defaultOgImage),
    inLanguage: "zh-CN",
    author: { "@type": "Person", name: copyrightOwner, url: absoluteUrl("/") },
    copyrightHolder: { "@type": "Person", name: copyrightOwner, url: absoluteUrl("/") },
    copyrightYear: copyrightCurrentYear,
  };

  return (
    <>
      <Navbar activeSection="articles" darkMode={darkMode} toggleDarkMode={toggleDarkMode} />
      <SeoHead title={pageTitle} description={pageDesc} path="/articles" structuredData={structuredData} />
      <main className={styles.page}>
        <section className={styles.masthead}>
          <div className={styles.mastheadLead}>
            <h1 id="main-content" tabIndex={-1}>分析文章</h1>
            <p>按发布时间倒序整理财报复盘、估值模型与长期研究笔记。</p>
            <div style={{ marginBlockStart: "0.85rem" }}>
              <ShareBar title={pageTitle} description={pageDesc} path="/articles" />
            </div>
          </div>
          <div className={styles.archiveStat}><b>{articles.length}</b><span>篇研究笔记</span></div>
        </section>

        {articles.length > 0 && (
          <section className={styles.filterBar} aria-label="文章筛选">
            <div className={styles.filterTop}>
              <div className={`search-box ${styles.searchWrap}`}>
                <label htmlFor={searchId} className="visually-hidden">搜索分析文章</label>
                <svg className="search-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" /><path d="m20 20-3.5-3.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
                <input id={searchId} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="搜索标题、标的或关键词..." className="search-input" />
                {query && <button type="button" onClick={() => setQuery("")} className="search-clear" aria-label="清空搜索">×</button>}
              </div>
              <span className={styles.filterCount} role="status">{isFiltering ? `匹配 ${filtered.length} / ${articles.length} 篇` : ""}</span>
            </div>

            {topTags.length > 0 && (
              <div className={styles.tagStrip} role="radiogroup" aria-label="按主题筛选">
                <button type="button" role="radio" aria-checked={activeTag === ""} onClick={() => setActiveTag("")} className={styles.tagTab}>全部</button>
                {topTags.map(([tag, count]) => (
                  <button key={tag} type="button" role="radio" aria-checked={activeTag === tag} onClick={() => setActiveTag((cur) => (cur === tag ? "" : tag))} className={styles.tagTab}>
                    <span>{tag}</span><span className={styles.tagTabCount}>{count}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        )}

        {filtered.length ? (
          <section className={styles.articleList} aria-label="文章时间轴">
            {filtered.map((article) => (
              <article className={styles.articleRow} key={article.slug}>
                <div className={styles.rowDate}><time dateTime={article.date}>{formatDate(article.date)}</time></div>
                <Link href={`/articles/${article.slug}`} className={styles.articleLink}>
                  <h2>{article.title}</h2>
                  <p>{article.summary}</p>
                  <div className={styles.rowMeta}>
                    <span>{article.readingMinutes} 分钟阅读</span>
                    {article.tags.length > 0 && <><span aria-hidden="true">·</span><span>{article.tags.join(" · ")}</span></>}
                    <span className={styles.readMore}>阅读全文 <b aria-hidden="true">↗</b></span>
                  </div>
                </Link>
              </article>
            ))}
          </section>
        ) : articles.length > 0 ? (
          <section className={styles.emptyState}>
            <h2>没有找到匹配的文章</h2>
            <p>试试换一个关键词或切换其他主题。</p>
            <button type="button" className={styles.resetButton} onClick={() => { setQuery(""); setActiveTag(""); }}>清空筛选条件</button>
          </section>
        ) : (
          <section className={styles.emptyState}>
            <h2>第一篇分析正在形成</h2>
            <p>在 content/articles 新建 Markdown 文件后，下一次构建会自动发布到这里。</p>
          </section>
        )}
      </main>
    </>
  );
}

export function getStaticProps() {
  return { props: { articles: getAllArticles().map(({ content: _content, ...article }) => article) } };
}
