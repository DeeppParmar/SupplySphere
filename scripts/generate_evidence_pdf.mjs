import { chromium } from "@playwright/test";
import { execSync } from "child_process";
import fs from "fs";
import path from "path";

const outDir = process.argv[2] || ".";
const pdfPath = path.join(outDir, "SupplySphere_Submission_Evidence.pdf");

const readLog = (p) => {
  try {
    return fs.readFileSync(p, "utf8").trim();
  } catch {
    return "(log not found)";
  }
};

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const vitestLog = esc(readLog("evidence/vitest.log"));
const pytestLog = esc(readLog("evidence/pytest.log"));
const backupLog = esc(readLog("evidence/backup.log"));
const playwrightLog = esc(readLog("evidence/playwright.log"));
const trackedFiles = execSync("git ls-files", { encoding: "utf8" }).trim();
const trackedCount = trackedFiles.split(/\r?\n/).filter(Boolean).length;

const shots = [
  { file: "01_login_role_directory.png", title: "01 — Role Directory & Server-Enforced Sign-In" },
  { file: "02_finance_billing_approvals.png", title: "02 — Finance Billing & High-Value PO Approvals" },
  { file: "03_finance_payment_and_invoice_confirmed.png", title: "03 — Verified Payment Reference & Customer Invoice" },
  { file: "04_overview_stock_health_chart.png", title: "04 — Overview KPIs & Inventory Health Chart" },
  { file: "05_mrp_planner_and_supplier_analytics.png", title: "05 — Python FastAPI MRP Planner & Supplier Ranking" },
  { file: "06_procurement_orders_and_csv.png", title: "06 — Procurement Limit Enforcement & CSV/EDI Import" },
  { file: "07_warehouse_dispatch_and_truck.png", title: "07 — Warehouse Dispatch, Truck Assignment & Stock Ledger" },
  { file: "08_production_work_orders_and_boms.png", title: "08 — Production Work Orders, BOMs & Reservations" },
  { file: "09_quality_inspections.png", title: "09 — Quality Assurance Queue & Batch Disposition" },
].map((s) => {
  const full = path.join("evidence", "screenshots", s.file);
  const b64 = fs.existsSync(full) ? fs.readFileSync(full).toString("base64") : "";
  return { ...s, dataUri: b64 ? `data:image/png;base64,${b64}` : "" };
});

const shotPairs = [];
for (let i = 0; i < shots.length; i += 2) {
  shotPairs.push(shots.slice(i, i + 2));
}

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  @page { size: A4; margin: 14mm 14mm; }
  body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #171717; font-size: 9pt; line-height: 1.45; }
  h1 { font-size: 18pt; font-weight: 600; margin: 0 0 3px 0; letter-spacing: -0.02em; color: #0f766e; }
  h2 { font-size: 11.5pt; font-weight: 600; margin: 14px 0 6px 0; padding-bottom: 3px; border-bottom: 1px solid #e5e5e5; color: #171717; }
  h3 { font-size: 9.5pt; font-weight: 600; margin: 10px 0 4px 0; color: #171717; }
  .subtitle { font-size: 8.5pt; color: #525252; margin-bottom: 10px; }
  .two-col { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; }
  .box { border: 1px solid #e5e5e5; border-radius: 6px; padding: 8px 10px; background: #fafafa; font-size: 8pt; }
  .box strong { display: block; margin-bottom: 3px; color: #171717; font-size: 8.5pt; }
  table { width: 100%; border-collapse: collapse; margin: 6px 0 10px 0; font-size: 7.8pt; }
  th, td { text-align: left; padding: 4px 6px; border-bottom: 1px solid #e5e5e5; vertical-align: top; }
  th { font-weight: 600; color: #525252; background: #f4f4f5; }
  pre { background: #171717; color: #e5e5e5; padding: 8px 10px; border-radius: 6px; font-family: "JetBrains Mono", Consolas, monospace; font-size: 7pt; line-height: 1.35; white-space: pre-wrap; word-break: break-word; margin: 4px 0 8px 0; }
  .files-pre { columns: 2; column-gap: 16px; font-size: 6.8pt; }
  .page-break { page-break-before: always; }
  .shot-block { margin-bottom: 14px; border: 1px solid #e5e5e5; border-radius: 8px; padding: 8px; background: #fafafa; }
  .shot-title { font-size: 9pt; font-weight: 600; color: #0f766e; margin-bottom: 6px; }
  .shot-block img { width: 100%; border-radius: 5px; border: 1px solid #d4d4d8; display: block; }
</style>
</head>
<body>
  <h1>SupplySphere — Project 15 Submission Evidence</h1>
  <div class="subtitle">Procurement, Warehouse, Production Planning, Quality &amp; Billing Platform · Vercel Serverless + Supabase PostgreSQL 17 · Generated ${new Date().toISOString()}</div>

  <div class="two-col">
    <div class="box">
      <strong>Repository &amp; Deployment</strong>
      GitHub: https://github.com/DeeppParmar/SupplySphere<br/>
      Live Vercel URL: https://supplysphere-pi.vercel.app/<br/>
      Supabase Project ID: vrmridnndsvwzkpgmrjq (ap-south-1, Postgres 17)
    </div>
    <div class="box">
      <strong>Distinct Role Workspaces (6 Roles)</strong>
      Finance Officer (Billing &amp; Approvals &gt; $25k) · Procurement Officer (POs &le; $25k)<br/>
      Production Planner (BOMs &amp; Work Orders) · Warehouse Operator (Receipts &amp; Trucks)<br/>
      Quality Inspector (QC Holds &amp; Release) · Supplier Portal (Own POs &amp; Invoices)
    </div>
  </div>

  <h2>Assessments A01–A15 Compliance Summary</h2>
  <table>
    <thead>
      <tr><th style="width:36px">ID</th><th style="width:170px">Assessment</th><th>Verified Evidence</th></tr>
    </thead>
    <tbody>
      <tr><td>A01</td><td>Manufacturing frontend</td><td>6 role-tailored Next.js workspaces, StockHealthChart, SectionHelp &amp; ConfirmModal</td></tr>
      <tr><td>A02</td><td>Manufacturing backend APIs</td><td>17 Next.js App Router REST APIs with Zod validation, request IDs &amp; error envelopes</td></tr>
      <tr><td>A03</td><td>Supply chain database</td><td>22 tables, FK constraints, 8 indexes, 4 atomic PL/pgSQL RPCs on Supabase &amp; PGlite</td></tr>
      <tr><td>A04</td><td>Industrial authorization</td><td>Tiered RBAC, warehouse/supplier isolation, PO approval limits, audit_logs</td></tr>
      <tr><td>A05</td><td>Python MRP and planning</td><td>FastAPI /api/py/mrp/plan (BOM explosion, shortages, capacity &amp; assumptions)</td></tr>
      <tr><td>A06</td><td>FastAPI operations analytics</td><td>FastAPI /api/py/analytics/operations (supplier score, aging, yield, fulfillment)</td></tr>
      <tr><td>A07</td><td>Production workflow engine</td><td>BOM validation, FIFO FOR UPDATE reservation, consumption, output &amp; QC hold</td></tr>
      <tr><td>A08</td><td>Supply chain integrations</td><td>Barcode/QR lookup, EDI-846 CSV export, validated CSV import, HMAC webhook</td></tr>
      <tr><td>A09</td><td>Docker manufacturing stack</td><td>Dockerfile.web, Dockerfile.py, docker-compose.yml (PG, Redis, API, UI)</td></tr>
      <tr><td>A10</td><td>Git domain governance</td><td>CODEOWNERS, docs/DOMAIN_GOVERNANCE.md, numbered migrations</td></tr>
      <tr><td>A11</td><td>Manufacturing CI/CD</td><td>.github/workflows/ci.yml (typecheck, Vitest, Pytest, build, RLS/secret checks)</td></tr>
      <tr><td>A12</td><td>Inventory &amp; production testing</td><td>Vitest RBAC + atomic RPC concurrency tests (6/6) &amp; Pytest MRP tests (4/4)</td></tr>
      <tr><td>A13</td><td>Manufacturing API docs</td><td>docs/openapi.yaml, /docs UI, docs/SupplySphere.postman_collection.json</td></tr>
      <tr><td>A14</td><td>Manufacturing deployment</td><td>Vercel serverless (vercel.json) + Supabase RLS + backup/restore scripts</td></tr>
      <tr><td>A15</td><td>Manufacturing incident sim</td><td>6-scenario incident simulator + Capstone competing work order lock test</td></tr>
    </tbody>
  </table>

  <h2>Verified Test &amp; Backup/Restore Logs</h2>
  <h3>1. Vitest RBAC, Concurrency &amp; Atomic RPC Suite</h3>
  <pre>${vitestLog}</pre>

  <div class="page-break"></div>
  <h3>2. Python FastAPI MRP &amp; Operations Analytics Suite</h3>
  <pre>${pytestLog}</pre>

  <h3>3. Playwright End-to-End Walkthrough &amp; Backup/Restore Check</h3>
  <pre>${playwrightLog}

${backupLog}</pre>

  <h3>Tracked Source Files (${trackedCount} files)</h3>
  <pre class="files-pre">${esc(trackedFiles)}</pre>

  ${shotPairs
    .map(
      (pair) => `
    <div class="page-break"></div>
    <h2>End-to-End Frontend Screenshots</h2>
    ${pair
      .map(
        (s) => `
      <div class="shot-block">
        <div class="shot-title">${s.title}</div>
        ${s.dataUri ? `<img src="${s.dataUri}" alt="${s.title}" />` : "<p>Screenshot missing</p>"}
      </div>`
      )
      .join("")}
  `
    )
    .join("")}
</body>
</html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: "networkidle" });
await page.pdf({ path: pdfPath, format: "A4", printBackground: true });
await browser.close();
console.log("Generated PDF:", pdfPath);
