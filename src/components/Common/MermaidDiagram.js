import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";

let mermaidPromise = null;

function loadMermaid() {
  mermaidPromise ??= import("mermaid").then((mod) => mod.default ?? mod);
  return mermaidPromise;
}

function subscribeTheme(callback) {
  if (typeof document === "undefined") return () => {};
  const observer = new MutationObserver(callback);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const media = typeof window !== "undefined" ? window.matchMedia?.("(prefers-color-scheme: dark)") : null;
  media?.addEventListener?.("change", callback);
  return () => {
    observer.disconnect();
    media?.removeEventListener?.("change", callback);
  };
}

function getThemeSnapshot() {
  if (typeof document === "undefined") return false;
  const theme = document.documentElement.getAttribute("data-theme");
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return Boolean(typeof window !== "undefined" && window.matchMedia?.("(prefers-color-scheme: dark)").matches);
}

function getServerThemeSnapshot() {
  return false;
}

function getMermaidConfig(isDark) {
  return {
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily: "var(--font-sans), -apple-system, BlinkMacSystemFont, 'PingFang SC', sans-serif",
    flowchart: {
      htmlLabels: true,
      useMaxWidth: true,
      curve: "basis",
      padding: 14,
      nodeSpacing: 34,
      rankSpacing: 44,
    },
    quadrantChart: {
      chartWidth: 700,
      chartHeight: 480,
      titleFontSize: 15,
      quadrantLabelFontSize: 12,
      pointLabelFontSize: 11,
      pointRadius: 5,
      quadrant1Fill: isDark ? "#132924" : "#e8f5ef",
      quadrant2Fill: isDark ? "#132331" : "#e9f2f7",
      quadrant3Fill: isDark ? "#2a181d" : "#fbecef",
      quadrant4Fill: isDark ? "#242117" : "#f7f3e8",
      quadrantTextFill: isDark ? "#c8d4e0" : "#24303e",
      quadrantPointFill: isDark ? "#4ac7db" : "#0b5d6b",
      quadrantPointTextFill: isDark ? "#f1f5f8" : "#101720",
      quadrantXAxisTextFill: isDark ? "#9aa8b8" : "#475464",
      quadrantYAxisTextFill: isDark ? "#9aa8b8" : "#475464",
      quadrantInternalBorderStrokeFill: isDark ? "#2d3c4c" : "#cbd5e1",
      quadrantExternalBorderStrokeFill: isDark ? "#2d3c4c" : "#cbd5e1",
      quadrantTitleFill: isDark ? "#f1f5f8" : "#101720",
    },
    themeVariables: isDark
      ? {
          darkMode: true,
          background: "#11171d",
          primaryColor: "#162633",
          primaryTextColor: "#f1f5f8",
          primaryBorderColor: "#4ac7db",
          lineColor: "#7b8c9d",
          secondaryColor: "#1b252f",
          tertiaryColor: "#0e1318",
          clusterBkg: "#131b23",
          clusterBorder: "#2b3b4a",
          edgeLabelBackground: "#161e26",
          fontSize: "13px",
        }
      : {
          darkMode: false,
          background: "#ffffff",
          primaryColor: "#f0f7f8",
          primaryTextColor: "#101720",
          primaryBorderColor: "#0b5d6b",
          lineColor: "#576576",
          secondaryColor: "#f7f9fa",
          tertiaryColor: "#ebf0f2",
          clusterBkg: "#f7f9fa",
          clusterBorder: "#c4d1d8",
          edgeLabelBackground: "#ffffff",
          fontSize: "13px",
        },
  };
}

export default function MermaidDiagram({ chart }) {
  const reactId = useId();
  const safeId = `mmd-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const hostRef = useRef(null);
  const isDark = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getServerThemeSnapshot);
  const [status, setStatus] = useState("loading");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    const source = String(chart || "").trim();
    if (!source) return undefined;

    async function renderChart() {
      try {
        const mermaid = await loadMermaid();
        mermaid.initialize(getMermaidConfig(isDark));
        const renderId = `${safeId}-${isDark ? "d" : "l"}-${Date.now().toString(36)}`;
        const { svg } = await mermaid.render(renderId, source);
        if (cancelled || !hostRef.current) return;

        // Parse rendered SVG in XML mode and strip scripts/event handlers before mounting into DOM.
        const parser = new DOMParser();
        const doc = parser.parseFromString(svg, "image/svg+xml");
        const svgEl = doc.documentElement;
        if (!svgEl || svgEl.nodeName.toLowerCase() !== "svg") {
          throw new Error("Invalid SVG output from Mermaid");
        }
        svgEl.querySelectorAll("script").forEach((node) => node.remove());
        svgEl.querySelectorAll("*").forEach((node) => {
          for (const attr of [...node.attributes]) {
            if (attr.name.toLowerCase().startsWith("on")) node.removeAttribute(attr.name);
          }
        });
        svgEl.removeAttribute("height");
        svgEl.style.maxWidth = "100%";
        svgEl.style.height = "auto";
        hostRef.current.replaceChildren(document.importNode(svgEl, true));
        setStatus("ready");
        setErrorMsg("");
      } catch (err) {
        if (cancelled) return;
        setStatus("error");
        setErrorMsg(err instanceof Error ? err.message : "Diagram render error");
      }
    }

    renderChart();
    return () => {
      cancelled = true;
    };
  }, [chart, isDark, safeId]);

  return (
    <figure className="mermaid-figure" role="region" aria-label="结构示意图">
      <div className="mermaid-canvas" ref={hostRef} hidden={status === "error"} />
      {status === "loading" && <p className="mermaid-status">正在渲染结构图…</p>}
      {status === "error" && (
        <div className="mermaid-fallback">
          <p className="mermaid-status">结构图渲染异常（{errorMsg}）</p>
          <pre><code>{chart}</code></pre>
        </div>
      )}
    </figure>
  );
}
