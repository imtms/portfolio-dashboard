import { useEffect, useRef } from "react";
import Link from "next/link";
import Navbar from "../../components/Layout/Navbar";
import SeoHead from "../../components/Common/SeoHead";
import ShareBar from "../../components/Common/ShareBar";
import ContentCopyright from "../../components/Common/ContentCopyright";
import { DesktopToc, MarkdownBody, MobileToc, useActiveHeading, useMarkdownHeadings } from "../../components/Common/MarkdownTocView";
import { useTheme } from "../../hooks/useTheme";
import { getAllArticles, getArticleBySlug } from "../../lib/articles";
import { absoluteUrl, copyrightCurrentYear, copyrightOwner, defaultOgImage, defaultWeChatImage, siteName } from "../../lib/site";
import styles from "../../styles/Articles.module.css";

const formatDate = (date) => new Intl.DateTimeFormat("zh-CN", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));

function ReadingProgress({ slug }) {
  const fillRef = useRef(null);
  useEffect(() => {
    if ((typeof CSS !== "undefined" && CSS.supports("animation-timeline", "scroll()")) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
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

export default function Article({ article }) {
  const { darkMode, toggleDarkMode } = useTheme();
  const headings = useMarkdownHeadings(article.content, 2, 3);
  const activeId = useActiveHeading(headings);
  const path = `/articles/${article.slug}`;
  const author = { "@type": "Person", name: copyrightOwner, url: absoluteUrl() };
  const publisher = {
    "@type": "Organization",
    name: siteName,
    url: absoluteUrl(),
    logo: { "@type": "ImageObject", url: absoluteUrl(defaultWeChatImage) },
  };
  const copyrightYear = Number((article.updated || article.date || "").slice(0, 4)) || copyrightCurrentYear;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "Article",
    "@id": `${absoluteUrl(path)}#article`,
    mainEntityOfPage: { "@type": "WebPage", "@id": absoluteUrl(path) },
    headline: article.title,
    description: article.summary,
    image: absoluteUrl(defaultOgImage),
    datePublished: article.date,
    ...(article.updated ? { dateModified: article.updated } : {}),
    author,
    publisher,
    copyrightHolder: author,
    copyrightYear,
    inLanguage: "zh-CN",
    keywords: article.tags,
  };
  const hasToc = headings.length >= 2;

  return (
    <>
      <Navbar activeSection="articles" darkMode={darkMode} toggleDarkMode={toggleDarkMode} />
      <SeoHead title={`${article.title} | ${siteName}`} description={article.summary} path={path} type="article" publishedTime={article.date} modifiedTime={article.updated} structuredData={structuredData} />
      <ReadingProgress slug={article.slug} />

      <main className={`${styles.articleShellLayout}${hasToc ? "" : ` ${styles.articleShellSingle}`}`} id="top">
        <Link href="/articles" className={styles.backLink}>← 返回分析文章</Link>
        <div className={hasToc ? styles.articleBodyGrid : styles.articleBodyGridSingle}>
          <div className={styles.articleMain}>
            <article>
              <header className={styles.articleHeader}>
                <h1 id="main-content" tabIndex={-1}>{article.title}</h1>
                <div className={styles.articleByline}>
                  <span>{copyrightOwner} · {siteName}</span><span aria-hidden="true">·</span>
                  <time dateTime={article.date}>{formatDate(article.date)}</time><span aria-hidden="true">·</span>
                  <span>{article.readingMinutes} 分钟阅读</span>
                  {article.updated && article.updated !== article.date && (
                    <><span aria-hidden="true">·</span><span>更新于 <time dateTime={article.updated}>{formatDate(article.updated)}</time></span></>
                  )}
                </div>
                <div style={{ marginBlockStart: "0.75rem" }}>
                  <ShareBar title={`${article.title} | ${siteName}`} description={article.summary} path={path} />
                </div>
                <p>{article.summary}</p>
                {article.tags.length > 0 && <div className={styles.articleTopics}>{article.tags.join(" · ")}</div>}
              </header>
              {hasToc && <MobileToc headings={headings} label="文章目录" />}
              <div className={styles.articleDivider} />
              <MarkdownBody markdown={article.content} className={styles.markdown} minLevel={2} maxLevel={3} tableLabel="数据表格" />
            </article>
            <ContentCopyright path={path} date={article.updated || article.date} kind="分析文章" />
            <footer className={styles.articleFooter}>
              <a href="#top">回到顶部 ↑</a>
              <Link href="/articles">浏览全部文章 →</Link>
            </footer>
          </div>
          {hasToc && <DesktopToc headings={headings} activeId={activeId} title="目录导航" ariaLabel="文章目录" />}
        </div>
      </main>
    </>
  );
}

export function getStaticPaths() {
  return { paths: getAllArticles().map(({ slug }) => ({ params: { slug } })), fallback: false };
}

export function getStaticProps({ params }) {
  const article = getArticleBySlug(params.slug);
  return article ? { props: { article } } : { notFound: true };
}
