import { Children, isValidElement, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { createHeadingIdGenerator, extractMarkdownHeadings, extractTextFromNode } from "../../lib/markdownHeadings";
import MermaidDiagram from "./MermaidDiagram";

const REMARK_PLUGINS = [[remarkGfm, { singleTilde: false }]];

export function useActiveHeading(headings) {
  const [activeId, setActiveId] = useState("");
  useEffect(() => {
    if (!headings.length || typeof IntersectionObserver === "undefined") return undefined;
    const elements = headings.map((h) => document.getElementById(h.id)).filter(Boolean);
    if (!elements.length) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting);
        if (visible) setActiveId(visible.target.id);
      },
      { rootMargin: "-88px 0px -70% 0px", threshold: 0 },
    );
    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [headings]);
  return activeId;
}

export function MobileToc({ headings, label }) {
  const ref = useRef(null);
  if (!headings.length) return null;
  return (
    <details ref={ref} className="toc-mobile">
      <summary>{label} ({headings.length})</summary>
      <ul className="toc-mobile-list">
        {headings.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              className={`toc-link ${item.level === 3 ? "toc-link-sub" : ""}`}
              onClick={() => { if (ref.current) ref.current.open = false; }}
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function DesktopToc({ headings, activeId, title, ariaLabel }) {
  if (!headings.length) return null;
  return (
    <nav className="toc-rail" aria-label={ariaLabel}>
      <p className="toc-title">{title}</p>
      <ul className="toc-list">
        {headings.map((item) => (
          <li key={item.id}>
            <a
              href={`#${item.id}`}
              aria-current={activeId === item.id ? "true" : undefined}
              className={`toc-link ${item.level === 3 ? "toc-link-sub" : ""}`}
            >
              {item.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function MarkdownBody({ markdown, className = "", minLevel = 2, maxLevel = 3, tableLabel }) {
  // Re-run collision-free ID generator per render so repeated heading texts map 1:1 with TOC anchors.
  const nextId = createHeadingIdGenerator();
  const makeHeading = (Tag, level) => {
    function Heading({ children, ...props }) {
      const id = level >= minLevel && level <= maxLevel ? nextId(extractTextFromNode(children).trim()) : undefined;
      return <Tag id={id} tabIndex={id ? -1 : undefined} {...props}>{children}</Tag>;
    }
    return Heading;
  };
  const components = {
    h2: makeHeading("h2", 2),
    h3: makeHeading("h3", 3),
    a: ({ href, children, ...props }) => {
      if (typeof href === "string" && href.startsWith("/") && !href.startsWith("//")) {
        return <Link href={href} {...props}>{children}</Link>;
      }
      if (typeof href === "string" && /^https?:\/\//i.test(href)) {
        return <a href={href} target="_blank" rel="noopener noreferrer" {...props}>{children}</a>;
      }
      return <a href={href} {...props}>{children}</a>;
    },
    pre: ({ children, ...props }) => {
      const childArray = Children.toArray(children);
      if (childArray.length === 1 && isValidElement(childArray[0])) {
        const childClass = String(childArray[0].props?.className || "");
        if (/\blanguage-mermaid\b/.test(childClass)) {
          const chart = extractTextFromNode(childArray[0].props?.children).trim();
          return <MermaidDiagram chart={chart} />;
        }
      }
      return <pre {...props}>{children}</pre>;
    },
    table: ({ children, ...props }) => (
      <div className="table-scroll" tabIndex={0} role="region" aria-label={tableLabel}>
        <table {...props}>{children}</table>
      </div>
    ),
    img: ({ src, alt, ...props }) => (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={src} alt={alt || ""} loading="lazy" decoding="async" {...props} />
    ),
  };

  return (
    <div className={`prose ${className}`.trim()}>
      <ReactMarkdown remarkPlugins={REMARK_PLUGINS} components={components}>{markdown}</ReactMarkdown>
    </div>
  );
}

export function useMarkdownHeadings(markdown, minLevel = 2, maxLevel = 3) {
  return useMemo(() => extractMarkdownHeadings(markdown, { minLevel, maxLevel }), [markdown, minLevel, maxLevel]);
}
