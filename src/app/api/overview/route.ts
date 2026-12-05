import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req);

    // Supplier role gets strictly its own summary
    if (user.role === "supplier") {
      const pos = await dbQuery(
        `SELECT status, billing_status, count(*)::int AS cnt, COALESCE(sum(total_amount_usd),0)::numeric AS total
         FROM purchase_orders WHERE supplier_id = $1 GROUP BY status, billing_status`,
        [user.supplier_id]
      );
      return okResponse({ scope: "supplier", poSummary: pos, stockChart: [] }, 200, requestId);
    }

    const whFilter = user.warehouse_id ? `WHERE b.warehouse_id = $1` : "";
    const whParams = user.warehouse_id ? [user.warehouse_id] : [];

    const stockChart = await dbQuery<{
      sku: string;
      name: string;
      category: string;
      base_uom: string;
      reorder_point: string;
      on_hand: string;
      reserved: string;
      available: string;
    }>(
      `SELECT i.sku, i.name, i.category, i.base_uom, i.reorder_point,
              COALESCE(SUM(b.on_hand_qty), 0) AS on_hand,
              COALESCE(SUM(b.reserved_qty), 0) AS reserved,
              COALESCE(SUM(b.on_hand_qty - b.reserved_qty), 0) AS available
       FROM items i
       LEFT JOIN batches b ON b.item_id = i.id ${user.warehouse_id ? "AND b.warehouse_id = $1" : ""}
       GROUP BY i.id, i.sku, i.name, i.category, i.base_uom, i.reorder_point
       ORDER BY i.sku`,
      whParams
    );

    const [poStats] = await dbQuery<{ open_pos: number; pending_approval: number; unbilled_po_usd: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('draft','pending_approval','approved','acknowledged','partially_received'))::int AS open_pos,
         COUNT(*) FILTER (WHERE status = 'pending_approval')::int AS pending_approval,
         COALESCE(SUM(total_amount_usd) FILTER (WHERE billing_status <> 'paid'), 0) AS unbilled_po_usd
       FROM purchase_orders`
    );

    const [woStats] = await dbQuery<{ active_wos: number; completed_wos: number }>(
      `SELECT
         COUNT(*) FILTER (WHERE status IN ('draft','released','in_progress'))::int AS active_wos,
         COUNT(*) FILTER (WHERE status = 'completed')::int AS completed_wos
       FROM work_orders`
    );

    const [qcStats] = await dbQuery<{ pending_qc: number; held_batches: number }>(
      `SELECT
         COUNT(*) FILTER (WHERE result = 'pending')::int AS pending_qc,
         COUNT(*) FILTER (WHERE result = 'hold')::int AS held_batches
       FROM quality_inspections`
    );

    const [dispatchStats] = await dbQuery<{ ready_dispatches: number; unbilled_dispatch_usd: string }>(
      `SELECT
         COUNT(*) FILTER (WHERE status = 'ready')::int AS ready_dispatches,
         COALESCE(SUM(total_value_usd) FILTER (WHERE billing_status = 'unbilled'), 0) AS unbilled_dispatch_usd
       FROM dispatches`
    );

    const warehouses = await dbQuery(`SELECT id, code, name, plant_code, location FROM warehouses ORDER BY code`);

    return okResponse(
      {
        scope: user.warehouse_id ? "warehouse" : "enterprise",
        kpis: {
          open_pos: poStats?.open_pos ?? 0,
          pending_approval: poStats?.pending_approval ?? 0,
          unbilled_po_usd: Number(poStats?.unbilled_po_usd ?? 0),
          active_wos: woStats?.active_wos ?? 0,
          completed_wos: woStats?.completed_wos ?? 0,
          pending_qc: qcStats?.pending_qc ?? 0,
          held_batches: qcStats?.held_batches ?? 0,
          ready_dispatches: dispatchStats?.ready_dispatches ?? 0,
          unbilled_dispatch_usd: Number(dispatchStats?.unbilled_dispatch_usd ?? 0),
        },
        stockChart: stockChart.map((r) => ({
          sku: r.sku,
          name: r.name,
          category: r.category,
          base_uom: r.base_uom,
          reorder_point: Number(r.reorder_point),
          on_hand: Number(r.on_hand),
          reserved: Number(r.reserved),
          available: Number(r.available),
        })),
        warehouses,
        whFilterApplied: Boolean(whFilter),
      },
      200,
      requestId
    );
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
