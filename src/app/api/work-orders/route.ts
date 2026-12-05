import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const CreateWoSchema = z.object({
  bom_id: z.string().uuid(),
  warehouse_id: z.string().uuid(),
  target_qty: z.coerce.number().positive(),
  priority: z.enum(["low", "normal", "high", "urgent"]).default("normal"),
  scheduled_start: z.string().optional(),
  scheduled_end: z.string().optional(),
});

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "wo:read");
    const params: unknown[] = [];
    const where = user.warehouse_id ? "WHERE wo.warehouse_id = $1" : "";
    if (user.warehouse_id) params.push(user.warehouse_id);

    const wos = await dbQuery<{ id: string }>(
      `SELECT wo.*, i.sku AS finished_sku, i.name AS finished_name, bh.version AS bom_version, bh.name AS bom_name,
              w.code AS warehouse_code
       FROM work_orders wo
       JOIN items i ON i.id = wo.finished_item_id
       JOIN bom_headers bh ON bh.id = wo.bom_id
       JOIN warehouses w ON w.id = wo.warehouse_id
       ${where}
       ORDER BY wo.created_at DESC`,
      params
    );

    const reservations = await dbQuery<{ work_order_id: string }>(
      `SELECT mr.*, i.sku, b.batch_number
       FROM material_reservations mr
       JOIN items i ON i.id = mr.item_id
       JOIN batches b ON b.id = mr.batch_id`
    );
    const byWo = new Map<string, unknown[]>();
    for (const r of reservations) {
      const arr = byWo.get(r.work_order_id) ?? [];
      arr.push(r);
      byWo.set(r.work_order_id, arr);
    }

    return okResponse(wos.map((w) => ({ ...w, reservations: byWo.get(w.id) ?? [] })), 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "wo:write");
    const body = CreateWoSchema.parse(await req.json());
    const [bom] = await dbQuery<{ finished_item_id: string }>(
      `SELECT finished_item_id FROM bom_headers WHERE id = $1`,
      [body.bom_id]
    );
    if (!bom) throw new Error("BOM_NOT_FOUND");
    const woNumber = `WO-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 900)}`;

    const [wo] = await dbQuery(
      `INSERT INTO work_orders (wo_number, bom_id, finished_item_id, warehouse_id, target_qty, priority, scheduled_start, scheduled_end, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        woNumber,
        body.bom_id,
        bom.finished_item_id,
        body.warehouse_id,
        body.target_qty,
        body.priority,
        body.scheduled_start || null,
        body.scheduled_end || null,
        user.id,
      ]
    );
    return okResponse(wo, 201, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
