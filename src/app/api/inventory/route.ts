import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const AdjustSchema = z.object({
  batch_id: z.string().uuid(),
  qty_delta: z.coerce.number().refine((v) => v !== 0, "Adjustment cannot be 0"),
  reason: z.string().min(4).max(200),
  idempotency_key: z.string().min(4).max(120),
});

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "inventory:read");
    const params: unknown[] = [];
    const whClause = user.warehouse_id ? "WHERE b.warehouse_id = $1" : "";
    if (user.warehouse_id) params.push(user.warehouse_id);

    const batches = await dbQuery(
      `SELECT b.*, i.sku, i.name AS item_name, i.base_uom, i.unit_cost_usd, i.reorder_point, i.barcode,
              w.code AS warehouse_code, bin.code AS bin_code
       FROM batches b
       JOIN items i ON i.id = b.item_id
       JOIN warehouses w ON w.id = b.warehouse_id
       LEFT JOIN bins bin ON bin.id = b.bin_id
       ${whClause}
       ORDER BY b.created_at DESC`,
      params
    );

    const bins = await dbQuery(
      `SELECT bin.*, w.code AS warehouse_code FROM bins bin JOIN warehouses w ON w.id = bin.warehouse_id ${
        user.warehouse_id ? "WHERE bin.warehouse_id = $1" : ""
      } ORDER BY bin.code`,
      params
    );

    const items = await dbQuery(`SELECT * FROM items ORDER BY sku`);

    const ledger = await dbQuery(
      `SELECT sl.*, i.sku, b.batch_number, u.full_name AS performed_by_name
       FROM stock_ledger sl
       JOIN items i ON i.id = sl.item_id
       LEFT JOIN batches b ON b.id = sl.batch_id
       JOIN users u ON u.id = sl.performed_by
       ${user.warehouse_id ? "WHERE sl.warehouse_id = $1" : ""}
       ORDER BY sl.created_at DESC
       LIMIT 40`,
      params
    );

    return okResponse({ batches, bins, items, ledger }, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "inventory:adjust");
    const body = AdjustSchema.parse(await req.json());
    const rows = await dbQuery<{ result: unknown }>(
      `SELECT public.rpc_adjust_stock($1::uuid, $2::numeric, $3::text, $4::uuid, $5::text, $6::text) AS result`,
      [body.batch_id, body.qty_delta, body.reason, user.id, user.role, body.idempotency_key]
    );
    return okResponse(rows[0].result, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
