import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { getAllArticles } from "../src/lib/articles.js";
import { getAdjacentReports, getAllReports, getReportBySlug } from "../src/lib/reports.js";

const reportsDir = path.join(process.cwd(), "content", "reports");
const publicDir = path.join(process.cwd(), "public");
const VALID_VOLUMES = new Set([
  "综合总论",
  "科技与 AI 算力",
  "高端制造与能源",
  "全球医疗与制药",
  "全球消费与品牌",
]);

test("content/reports loads all 32 structured research reports in deterministic volume order", () => {
  const reports = getAllReports();
  assert.equal(reports.length, 32, "expected 1 synthesis + 31 company deep reports");
  assert.equal(reports[0].volumeOrder, 0, "first report must be the cross-sector synthesis");

  for (let i = 0; i < reports.length; i += 1) {
    const report = reports[i];
    assert.ok(VALID_VOLUMES.has(report.volume), `${report.slug} has unknown volume "${report.volume}"`);
    assert.equal(getReportBySlug(report.slug)?.slug, report.slug);
    if (i > 0) {
      const prev = reports[i - 1];
      const ordered =
        prev.volumeOrder < report.volumeOrder ||
        (prev.volumeOrder === report.volumeOrder && prev.reportOrder <= report.reportOrder);
      assert.ok(ordered, `reports out of order: ${prev.slug} before ${report.slug}`);
    }
  }

  const adj = getAdjacentReports(reports[1].slug);
  assert.equal(adj.prev?.slug, reports[0].slug);
  assert.equal(adj.next?.slug, reports[2].slug);
});

test("only the opening synthesis carries comparisons across the covered companies", () => {
  const [opening, ...companies] = getAllReports();
  assert.match(opening.content, /三十一大龙头全景比较/);
  for (const report of companies) {
    const raw = fs.readFileSync(path.join(reportsDir, `${report.slug}.md`), "utf8");
    assert.doesNotMatch(
      raw,
      /^rank:|总排刷新|核心跟踪标的|统一赔率横向对比|跨标的组合|跨行业复利对标|严苛 DCF 排序/m,
      report.slug,
    );
  }
});

test("published reports contain zero local paths, scripts, private workspace jargon, raw LaTeX, or broken internal links", () => {
  const reports = getAllReports();
  const validSlugs = new Set(reports.map((r) => r.slug));

  const forbiddenPatterns = [
    { name: "local macOS/Unix/server path", re: /\/Users\/|\/home\/|\/srv\/|file:\/\/|\bawshk\b/ },
    { name: "relative markdown/script/image link", re: /\]\(\.\.\/|\]\(\.\/|\]\([^)]+\.(?:md|py|html)\)|!\[[^\]]*\]\((?!\/images\/reports\/)[^)]+\.(?:svg|png|jpg|jpeg|webp)\)/i },
    { name: "script reference", re: /\b[\w-]+\.py\b|Python\s*验算|独立\s*Python|stock-analysis-web|AZN\.html|strict-screen/i },
    { name: "internal workspace jargon", re: /工作区|本仓库|前序研究|旧稿|旧模型|旧锚|挂起项|投资分析框架\s*v1\.0|六大专题分析模块|待后续核查|待进一步验证|析衡后台|DECISIONS\.md|forensic-checklist/ },
    { name: "raw LaTeX math", re: /\$\$|\\text\{|\\frac\{|\\underbrace\{|\\beta_U|\\Delta\\text|\$(?![\d,.])[^$\n|`]{1,40}(?:\\|_[A-Za-z0-9{]|\^[A-Za-z0-9{])[^$\n|`]*\$|\$[\d.]+\^\{[^}\n]+\}[^$\n|`]*\$/ },
    { name: "UTF-8 replacement char", re: /\uFFFD/ },
  ];

  for (const report of reports) {
    const raw = fs.readFileSync(path.join(reportsDir, `${report.slug}.md`), "utf8");
    for (const { name, re } of forbiddenPatterns) {
      assert.doesNotMatch(raw, re, `${report.slug}.md leaked ${name}`);
    }

    // Every internal /reports/<slug> link must point to a real published report
    for (const match of report.content.matchAll(/\]\(\/reports\/([^)#?]+)/g)) {
      assert.ok(validSlugs.has(match[1]), `${report.slug}.md links to unknown report slug "${match[1]}"`);
    }

    // Balanced code fences
    const fences = report.content.match(/^```/gm) || [];
    assert.equal(fences.length % 2, 0, `${report.slug}.md has unbalanced fenced code blocks`);
  }
});

test("all 31 company reports embed valid on-disk charts and sanitized SVG assets", () => {
  const [, ...companies] = getAllReports();
  const svgForbidden = /\/Users\/|\/home\/|\/srv\/|\bawshk\b|析衡|strict-screen|user_watchlist|工作区|本仓库|[\w-]+\.py\b|DECISIONS\.md|forensic-checklist|巴菲特|芒格|击球带|击球区|重锤|<script/i;
  let totalCharts = 0;

  for (const report of companies) {
    const imgs = [...report.content.matchAll(/!\[[^\]]*\]\((\/images\/reports\/[^)\s]+)\)/g)].map((m) => m[1]);
    assert.ok(imgs.length >= 4, `${report.slug}.md expected at least 4 embedded charts, found ${imgs.length}`);
    totalCharts += imgs.length;

    for (const imgPath of imgs) {
      const diskPath = path.join(publicDir, imgPath.replace(/^\//, ""));
      assert.ok(fs.existsSync(diskPath), `${report.slug}.md references missing asset ${imgPath}`);
      if (diskPath.endsWith(".svg")) {
        const svg = fs.readFileSync(diskPath, "utf8");
        assert.match(svg, /<svg\b[\s\S]*<\/svg>/, `${imgPath} is not valid SVG markup`);
        assert.doesNotMatch(svg, svgForbidden, `${imgPath} contains forbidden internal/script/persona term`);
      }
    }
  }
  assert.ok(totalCharts >= 124, `expected at least 124 embedded charts across 31 reports, found ${totalCharts}`);
});

test("every Mermaid diagram block in content/reports uses valid supported diagram syntax", () => {
  const reports = getAllReports();
  let diagramCount = 0;

  for (const report of reports) {
    const blocks = [...report.content.matchAll(/```mermaid\n([\s\S]*?)```/g)];
    for (const match of blocks) {
      diagramCount += 1;
      const body = match[1].trim();
      assert.ok(
        /^(?:flowchart\s+(?:LR|TD|TB|RL)|graph\s+(?:LR|TD|TB|RL)|quadrantChart|sequenceDiagram)\b/.test(body),
        `${report.slug}.md has unsupported Mermaid diagram header: ${body.split("\n")[0]}`,
      );
      assert.doesNotMatch(body, /工作区|本仓库/, `${report.slug}.md Mermaid label contains internal workspace term`);
    }
  }
  assert.ok(diagramCount >= 20, `expected at least 20 Mermaid diagrams across all reports, found ${diagramCount}`);
});

test("all published reports and articles render with zero escaped HTML tags, raw bold markers, or broken tables", () => {
  const docs = [
    ...getAllReports().map((r) => ({ label: `reports/${r.slug}.md`, content: r.content })),
    ...getAllArticles().map((a) => ({ label: `articles/${a.slug}.md`, content: a.content })),
  ];

  for (const doc of docs) {
    const stripped = doc.content.replace(/```[\s\S]*?```/g, "");
    const html = renderToStaticMarkup(
      React.createElement(
        ReactMarkdown,
        { remarkPlugins: [[remarkGfm, { singleTilde: false }]] },
        stripped,
      ),
    );
    const noCode = html
      .replace(/<code[^>]*>[\s\S]*?<\/code>/g, "")
      .replace(/<pre[^>]*>[\s\S]*?<\/pre>/g, "");

    assert.doesNotMatch(
      noCode,
      /&lt;\/?(?:br|p|div|span|sup|sub|b|i|strong|em|a|img|table|tr|td|ul|li|details|summary)\b[^&<>]*&gt;/i,
      `${doc.label} rendered literal escaped HTML tag`,
    );
    assert.doesNotMatch(noCode, /\*\*/, `${doc.label} rendered literal raw ** bold marker`);
    assert.doesNotMatch(noCode, /<del>/, `${doc.label} rendered unintended <del> strikethrough`);
    assert.doesNotMatch(noCode, /<p>[^<]*\|[^<]*\|[^<]*<\/p>/, `${doc.label} rendered broken Markdown table row`);
  }
});
