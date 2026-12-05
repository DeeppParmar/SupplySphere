import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { errorResponse, handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const CreateDispatchSchema = z.object({
  warehouse_id: z.string().uuid(),
  customer_name: z.string().min(2).max(120),
  destination_address: z.string().min(4).max(240),
  batch_id: z.string().uuid(),
  qty: z.coerce.number().positive(),
});

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req);
    const params: unknown[] = [];
    const where = user.warehouse_id ? "WHERE d.warehouse_id = $1" : "";
    if (user.warehouse_id) params.push(user.warehouse_id);

    const rows = await dbQuery<{ id: string }>(
      `SELECT d.*, w.code AS warehouse_code, w.name AS warehouse_name
       FROM dispatches d
       JOIN warehouses w ON w.id = d.warehouse_id
       ${where}
       ORDER BY d.created_at DESC`,
      params
    );

    const ids = rows.map((r) => r.id);
    const lines = ids.length
      ? await dbQuery<{ dispatch_id: string }>(
          `SELECT dl.*, i.sku, i.name AS item_name, b.batch_number, b.quality_status
           FROM dispatch_lines dl
           JOIN items i ON i.id = dl.item_id
           JOIN batches b ON b.id = dl.batch_id
           WHERE dl.dispatch_id = ANY($1::uuid[])`,
          [ids]
        )
      : [];

    const byDispatch = new Map<string, unknown[]>();
    for (const l of lines) {
      const list = byDispatch.get(l.dispatch_id) ?? [];
      list.push(l);
      byDispatch.set(l.dispatch_id, list);
    }

    return okResponse(rows.map((r) => ({ ...r, lines: byDispatch.get(r.id) ?? [] })), 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "dispatch:write");
    const body = CreateDispatchSchema.parse(await req.json());

    const [batch] = await dbQuery<{
      id: string;
      item_id: string;
      on_hand_qty: string;
      reserved_qty: string;
      quality_status: string;
      unit_cost_usd: string;
    }>(
      `SELECT b.*, i.unit_cost_usd FROM batches b JOIN items i ON i.id = b.item_id WHERE b.id = $1`,
      [body.batch_id]
    );
    if (!batch) return errorResponse("NOT_FOUND", "Batch not found", 404, requestId);
    if (batch.quality_status !== "passed") {
      return errorResponse(
        "QUALITY_HOLD",
        `Cannot create dispatch for batch in '${batch.quality_status}' quality status`,
        409,
        requestId
      );
    }
    const avail = Number(batch.on_hand_qty) - Number(batch.reserved_qty);
    if (body.qty > avail) {
      return errorResponse("INSUFFICIENT_STOCK", `Requested ${body.qty} exceeds available ${avail}`, 409, requestId);
    }

    const num = `DSP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;
    const unitPrice = Number(batch.unit_cost_usd);
    const totalVal = Number((unitPrice * body.qty).toFixed(2));

    const [dispatch] = await dbQuery<{ id: string }>(
      `INSERT INTO dispatches (dispatch_number, warehouse_id, customer_name, destination_address, status, total_value_usd)
       VALUES ($1, $2, $3, $4, 'ready', $5) RETURNING *`,
      [num, body.warehouse_id, body.customer_name, body.destination_address, totalVal]
    );

    await dbQuery(
      `INSERT INTO dispatch_lines (dispatch_id, item_id, batch_id, qty, unit_price_usd)
       VALUES ($1, $2, $3, $4, $5)`,
      [dispatch.id, batch.item_id, body.batch_id, body.qty, unitPrice]
    );

    await dbQuery(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
       VALUES ($1, $2, 'create_dispatch', 'dispatch', $3, $4, 'Dispatch created from passed batch', $5)`,
      [user.id, user.role, dispatch.id, JSON.stringify({ dispatch_number: num, total_value_usd: totalVal }), requestId]
    );

    return okResponse(dispatch, 201, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
