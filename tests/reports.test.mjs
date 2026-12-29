import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { getAdjacentReports, getAllReports, getReportBySlug } from "../src/lib/reports.js";

const reportsDir = path.join(process.cwd(), "content", "reports");

test("content/reports loads all 30 structured research reports in deterministic volume order", () => {
  const reports = getAllReports();
  assert.equal(reports.length, 30, "expected 1 synthesis + 29 company deep reports");
  assert.equal(reports[0].volumeOrder, 0, "first report must be the cross-sector synthesis");

  for (let i = 0; i < reports.length; i += 1) {
    const report = reports[i];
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
  assert.match(opening.content, /二十九大龙头全景比较/);
  for (const report of companies) {
    const raw = fs.readFileSync(path.join(reportsDir, `${report.slug}.md`), "utf8");
    assert.doesNotMatch(raw, /^rank:|总排刷新|核心跟踪标的|统一赔率横向对比|跨标的组合|跨行业复利对标|严苛 DCF 排序/m, report.slug);
  }
});

test("published reports contain zero local paths, scripts, private workspace jargon, raw LaTeX, or broken internal links", () => {
  const reports = getAllReports();
  const validSlugs = new Set(reports.map((r) => r.slug));

  const forbiddenPatterns = [
    { name: "local macOS/Unix/server path", re: /\/Users\/|\/home\/|\/srv\/|file:\/\/|\bawshk\b/ },
    { name: "relative markdown file link", re: /\]\(\.\.\/|\]\(\.\/|\]\([^)]+\.(?:md|py|html|svg|png)\)/i },
    { name: "script reference", re: /\b[\w-]+\.py\b|Python\s*验算|独立\s*Python|stock-analysis-web|AZN\.html|strict-screen/i },
    { name: "internal workspace jargon", re: /工作区|本仓库|前序研究|旧稿|旧模型|旧锚|挂起项|投资分析框架\s*v1\.0|六大专题分析模块|待后续核查|待进一步验证|析衡后台|DECISIONS\.md/ },
    { name: "raw LaTeX math", re: /\$\$|\\text\{|\\frac\{|\\underbrace\{|\\beta_U|\\Delta\\text/ },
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
