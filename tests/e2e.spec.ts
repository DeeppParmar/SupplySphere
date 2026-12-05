import { expect, test } from "@playwright/test";
import fs from "fs";
import path from "path";

const shotsDir = path.join(process.cwd(), "evidence", "screenshots");

test("full role-based manufacturing walkthrough and persistence verification", async ({ page }) => {
  fs.mkdirSync(shotsDir, { recursive: true });
  const pause = (ms = 900) => page.waitForTimeout(ms);
  const snap = async (name: string) => {
    await page.screenshot({ path: path.join(shotsDir, name), fullPage: false });
  };

  await page.goto("/");
  await expect(page.getByText("Manufacturing operations, organized by role")).toBeVisible();
  await pause(900);
  await snap("01_login_role_directory.png");

  // 1. Finance Officer: Billing & Executive Approvals + Overview + MRP
  await page.getByRole("button", { name: /Finance Officer/i }).click();
  await pause(400);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Billing & approvals" })).toBeVisible();
  await pause(900);
  await snap("02_finance_billing_approvals.png");

  // Open explanation popover
  await page.getByRole("button", { name: /About Billing & executive approvals/i }).click();
  await pause(800);
  await page.getByRole("button", { name: "Got it" }).click();

  // Approve high-value PO-2026-1002 ($33,600)
  const po1002Row = page.locator("tr", { hasText: "PO-2026-1002" });
  await po1002Row.getByRole("button", { name: "Approve order" }).click();
  await pause(600);
  await page.getByRole("dialog").getByRole("button", { name: "Approve order" }).click();
  await expect(page.getByText("High-value order PO-2026-1002 approved")).toBeVisible();
  await pause(700);

  // Confirm payment on PO-2026-1001
  const po1001Row = page.locator("tr", { hasText: "PO-2026-1001" });
  await po1001Row.getByRole("button", { name: "Confirm payment" }).click();
  await pause(600);
  await page.getByRole("dialog").getByRole("button", { name: "Confirm payment" }).click();
  await expect(page.getByText(/Payment confirmed for PO-2026-1001/i)).toBeVisible();
  await pause(700);

  // Issue customer invoice on DSP-2026-301
  const dspRow = page.locator("tr", { hasText: "DSP-2026-301" });
  await dspRow.getByRole("button", { name: "Issue invoice" }).click();
  await pause(600);
  await page.getByRole("dialog").getByRole("button", { name: "Issue invoice" }).click();
  await expect(page.getByText(/Customer invoice .* issued for DSP-2026-301/i)).toBeVisible();
  await pause(700);
  await snap("03_finance_payment_and_invoice_confirmed.png");

  // Overview chart & MRP Analytics
  await page.getByRole("button", { name: "Overview" }).click();
  await expect(page.getByText("Inventory health by item")).toBeVisible();
  await pause(1000);
  await snap("04_overview_stock_health_chart.png");

  await page.getByRole("button", { name: "MRP & analytics" }).click();
  await pause(600);
  await page.getByRole("button", { name: "Run MRP" }).click();
  await expect(page.getByText(/Capacity required:/i)).toBeVisible();
  await pause(900);
  await snap("05_mrp_planner_and_supplier_analytics.png");

  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();
  await pause(500);

  // 2. Procurement Officer: Scoped procurement & CSV/EDI validation
  await page.getByRole("button", { name: /Procurement Officer/i }).click();
  await pause(400);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Procurement" })).toBeVisible();
  await pause(800);
  await page.getByRole("button", { name: "Validate & import CSV" }).click();
  await expect(page.getByText(/Validated and imported 2 EDI\/CSV rows/i)).toBeVisible();
  await pause(700);
  await snap("06_procurement_orders_and_csv.png");
  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();
  await pause(500);

  // 3. Warehouse Operator: Truck assignment + reload persistence + Confirm dispatch + Barcode + Ledger
  await page.getByRole("button", { name: /Warehouse Operator/i }).click();
  await pause(400);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Warehouse & dispatch" })).toBeVisible();
  await pause(800);

  const whDspRow = page.locator("tr", { hasText: "DSP-2026-301" });
  await whDspRow.getByRole("button", { name: "Assign truck" }).click();
  await pause(600);
  await page.getByRole("dialog").getByRole("button", { name: "Save truck assignment" }).click();
  await expect(page.getByText(/Saved truck TRK-MH14-8821/i)).toBeVisible();
  await pause(700);

  // Reload page to verify PostgreSQL persistence
  await page.reload();
  await expect(page.locator("tr", { hasText: "DSP-2026-301" })).toContainText("TRK-MH14-8821");
  await expect(page.locator("tr", { hasText: "DSP-2026-301" })).toContainText("Suresh Pawar");
  await pause(800);

  // Confirm dispatch via modal
  await page.locator("tr", { hasText: "DSP-2026-301" }).getByRole("button", { name: "Mark dispatched" }).click();
  await pause(600);
  await page.getByRole("dialog").getByRole("button", { name: "Confirm dispatch" }).click();
  await expect(page.getByText("DSP-2026-301 marked as dispatched")).toBeVisible();
  await pause(700);
  await snap("07_warehouse_dispatch_and_truck.png");

  // Barcode lookup & scroll to Batch Traceability & Stock Ledger
  await page.getByRole("button", { name: "Look up item" }).click();
  await expect(page.getByText("Stainless Steel 316 Forged Bar")).toBeVisible();
  await page.getByText("Batch traceability & stock ledger").scrollIntoViewIfNeeded();
  await pause(900);

  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();
  await pause(500);

  // 4. Production Planner: BOMs, Work Orders & Capstone Incident Drill
  await page.getByRole("button", { name: /Production Planner/i }).click();
  await pause(400);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Production & BOMs" })).toBeVisible();
  await pause(900);
  await snap("08_production_work_orders_and_boms.png");

  await page.getByRole("button", { name: "Incident drill" }).click();
  await pause(500);
  await page.getByRole("button", { name: /Competing work orders/i }).click();
  await expect(page.getByText(/SELECT \.\.\. FOR UPDATE/i)).toBeVisible();
  await pause(900);

  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();
  await pause(500);

  // 5. Quality Inspector: Pass pending inspection
  await page.getByRole("button", { name: /Quality Inspector/i }).click();
  await pause(400);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Quality assurance" })).toBeVisible();
  await pause(700);
  await page.locator("tr", { hasText: "QC-2026-901" }).getByRole("button", { name: "Pass" }).click();
  await expect(page.getByText("Inspection QC-2026-901 updated to 'passed'")).toBeVisible();
  await pause(700);
  await snap("09_quality_inspections.png");

  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();
  await pause(500);

  // 6. Supplier Portal: Strictly scoped view
  await page.getByRole("button", { name: /Supplier Portal/i }).click();
  await pause(400);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Supplier portal" })).toBeVisible();
  await expect(page.getByText("Bharat Precision Metals")).toBeVisible();
  await expect(page.getByText("PO-2026-1001")).toBeVisible();
  await pause(1000);
});
