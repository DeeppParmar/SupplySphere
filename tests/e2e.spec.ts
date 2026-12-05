import { expect, test } from "@playwright/test";

test("full role-based manufacturing walkthrough and persistence verification", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("Manufacturing operations, organized by role")).toBeVisible();

  // 1. Finance Officer: Billing & Approvals
  await page.getByRole("button", { name: /Finance Officer/i }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Billing & approvals" })).toBeVisible();

  // Approve high-value PO-2026-1002 ($33,600)
  const po1002Row = page.locator("tr", { hasText: "PO-2026-1002" });
  await po1002Row.getByRole("button", { name: "Approve order" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Approve order" }).click();
  await expect(page.getByText("High-value order PO-2026-1002 approved")).toBeVisible();

  // Confirm payment on PO-2026-1001
  const po1001Row = page.locator("tr", { hasText: "PO-2026-1001" });
  await po1001Row.getByRole("button", { name: "Confirm payment" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm payment" }).click();
  await expect(page.getByText(/Payment confirmed for PO-2026-1001/i)).toBeVisible();

  // Issue customer invoice on DSP-2026-301
  const dspRow = page.locator("tr", { hasText: "DSP-2026-301" });
  await dspRow.getByRole("button", { name: "Issue invoice" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Issue invoice" }).click();
  await expect(page.getByText(/Customer invoice .* issued for DSP-2026-301/i)).toBeVisible();

  // Check Overview chart & MRP Analytics
  await page.getByRole("button", { name: "Overview" }).click();
  await expect(page.getByText("Inventory health by item")).toBeVisible();
  await page.getByRole("button", { name: "MRP & analytics" }).click();
  await page.getByRole("button", { name: "Run MRP" }).click();
  await expect(page.getByText(/Capacity required:/i)).toBeVisible();

  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();

  // 2. Warehouse Operator: Truck assignment + persistence across reload + Dispatch + Barcode
  await page.getByRole("button", { name: /Warehouse Operator/i }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Warehouse & dispatch" })).toBeVisible();

  const whDspRow = page.locator("tr", { hasText: "DSP-2026-301" });
  await whDspRow.getByRole("button", { name: "Assign truck" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save truck assignment" }).click();
  await expect(page.getByText(/Saved truck TRK-MH14-8821/i)).toBeVisible();

  // Reload page to verify PostgreSQL persistence
  await page.reload();
  await expect(page.locator("tr", { hasText: "DSP-2026-301" })).toContainText("TRK-MH14-8821");
  await expect(page.locator("tr", { hasText: "DSP-2026-301" })).toContainText("Suresh Pawar");

  // Mark dispatched
  await page.locator("tr", { hasText: "DSP-2026-301" }).getByRole("button", { name: "Mark dispatched" }).click();
  await expect(page.getByText("DSP-2026-301 marked as dispatched")).toBeVisible();

  // Barcode lookup
  await page.getByRole("button", { name: "Look up item" }).click();
  await expect(page.getByText("Stainless Steel 316 Forged Bar")).toBeVisible();

  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();

  // 3. Production Planner: Reserve materials + Incident Drill
  await page.getByRole("button", { name: /Production Planner/i }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Production & BOMs" })).toBeVisible();

  await page.getByRole("button", { name: "Incident drill" }).click();
  await page.getByRole("button", { name: /Competing work orders/i }).click();
  await expect(page.getByText(/SELECT \.\.\. FOR UPDATE/i)).toBeVisible();

  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();

  // 4. Quality Inspector: Pass pending inspection
  await page.getByRole("button", { name: /Quality Inspector/i }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Quality assurance" })).toBeVisible();
  await page.locator("tr", { hasText: "QC-2026-901" }).getByRole("button", { name: "Pass" }).click();
  await expect(page.getByText("Inspection QC-2026-901 updated to 'passed'")).toBeVisible();
  await page.getByRole("complementary").getByRole("button", { name: "Sign out" }).click();

  // 5. Supplier Portal: Strictly scoped view
  await page.getByRole("button", { name: /Supplier Portal/i }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Supplier portal" })).toBeVisible();
  await expect(page.getByText("Bharat Precision Metals")).toBeVisible();
  await expect(page.getByText("PO-2026-1001")).toBeVisible();
});
