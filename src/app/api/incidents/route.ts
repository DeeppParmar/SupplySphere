import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const IncidentSchema = z.object({
  scenario: z.enum([
    "competing_work_orders",
    "stock_mismatch",
    "duplicate_receipt",
    "supplier_delay",
    "incorrect_bom",
    "queue_backlog",
  ]),
});

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "incidents:simulate");
    const { scenario } = IncidentSchema.parse(await req.json());

    if (scenario === "competing_work_orders") {
      // Capstone challenge: check RM-SS316-BAR unreserved stock vs WO-2026-502 (60 units * 2.5 kg = 150 kg) + competing 300-unit WO (750 kg)
      const [stock] = await dbQuery<{ on_hand: string; reserved: string; available: string }>(
        `SELECT COALESCE(SUM(b.on_hand_qty),0) AS on_hand,
                COALESCE(SUM(b.reserved_qty),0) AS reserved,
                COALESCE(SUM(b.on_hand_qty - b.reserved_qty),0) AS available
         FROM batches b JOIN items i ON i.id = b.item_id
         WHERE i.sku = 'RM-SS316-BAR' AND b.quality_status = 'passed'`
      );
      const avail = Number(stock?.available ?? 0);
      const woAReq = 150;
      const woBReq = 750;
      const preventedOverAlloc = avail < woAReq + woBReq;
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
         VALUES ($1, $2, 'simulate_incident', 'incident', $3, $4, 'Capstone competing work order simulation', $5)`,
        [
          user.id,
          user.role,
          scenario,
          JSON.stringify({ avail, woAReq, woBReq, preventedOverAlloc }),
          requestId,
        ]
      );
      return okResponse(
        {
          scenario,
          title: "Competing Work Orders for Limited Raw Material (RM-SS316-BAR)",
          root_cause: `Two concurrent work orders require ${woAReq + woBReq} kg of RM-SS316-BAR, but only ${avail} kg is unreserved.`,
          system_protection: preventedOverAlloc
            ? "PostgreSQL SELECT ... FOR UPDATE in rpc_reserve_work_order serializes allocation: WO-A succeeds, WO-B rolls back with 409 INSUFFICIENT_STOCK."
            : "Sufficient stock available for both orders.",
          metrics: { available_kg: avail, wo_a_need_kg: woAReq, wo_b_need_kg: woBReq, over_allocation_prevented: preventedOverAlloc },
          remediation: "Release WO-A first, then issue a rush PO for the remaining shortage via MRP.",
        },
        200,
        requestId
      );
    }

    const catalog: Record<string, { title: string; root_cause: string; system_protection: string; remediation: string }> = {
      stock_mismatch: {
        title: "Physical vs Ledger Stock Mismatch",
        root_cause: "Unrecorded scrap or bin transfer caused physical count to drift below ledger balance.",
        system_protection: "rpc_adjust_stock blocks negative adjustments below reserved_qty and writes an immutable stock_ledger + audit_logs entry.",
        remediation: "Run cycle count on affected bin and post an auditable stock adjustment with reason code.",
      },
      duplicate_receipt: {
        title: "Duplicate Goods Receipt Retry",
        root_cause: "Warehouse scanner retried GRN submission after a transient network timeout.",
        system_protection: "UNIQUE(idempotency_key) on goods_receipts returns the original GRN without double-crediting inventory.",
        remediation: "No manual cleanup needed; idempotent replay confirmed.",
      },
      supplier_delay: {
        title: "Supplier Shipment Delay",
        root_cause: "Carrier transit delay pushed PO-2026-1001 ETA past safety stock buffer.",
        system_protection: "Supplier webhook + MRP shortage engine flags items below reorder_point with lead-time impact.",
        remediation: "Re-route secondary order to backup supplier or reprioritize urgent work orders.",
      },
      incorrect_bom: {
        title: "Incorrect BOM Component Ratio",
        root_cause: "Outdated BOM revision omitted scrap factor on Viton O-Ring Seals.",
        system_protection: "BOM versions are immutable once released to work orders; new version required for changes.",
        remediation: "Create BOM v1.1 with updated scrap_factor_pct and archive v1.0.",
      },
      queue_backlog: {
        title: "Production & QC Queue Backlog",
        root_cause: "Multiple incoming & finished batches queued in pending QC inspection.",
        system_protection: "Pending/Hold batches cannot be reserved for production or dispatched to customers.",
        remediation: "Assign Quality Inspector to clear pending batches and quarantine defective lots.",
      },
    };

    const info = catalog[scenario];
    await dbQuery(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
       VALUES ($1, $2, 'simulate_incident', 'incident', $3, $4, 'Incident simulation executed', $5)`,
      [user.id, user.role, scenario, JSON.stringify(info), requestId]
    );

    return okResponse({ scenario, ...info }, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
