import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { errorResponse, handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const DecideQualitySchema = z.object({
  inspection_id: z.string().uuid(),
  result: z.enum(["passed", "hold", "failed"]),
  defect_code: z.string().optional().default(""),
  defect_qty: z.coerce.number().min(0).optional().default(0),
  notes: z.string().optional().default(""),
});

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "quality:read");
    const params: unknown[] = [];
    const where = user.warehouse_id ? "WHERE b.warehouse_id = $1" : "";
    if (user.warehouse_id) params.push(user.warehouse_id);

    const rows = await dbQuery(
      `SELECT qi.*, b.batch_number, b.on_hand_qty, b.quality_status AS batch_quality_status,
              i.sku, i.name AS item_name, w.code AS warehouse_code, u.full_name AS inspector_name
       FROM quality_inspections qi
       JOIN batches b ON b.id = qi.batch_id
       JOIN items i ON i.id = b.item_id
       JOIN warehouses w ON w.id = b.warehouse_id
       LEFT JOIN users u ON u.id = qi.inspector_id
       ${where}
       ORDER BY qi.created_at DESC`,
      params
    );
    return okResponse(rows, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function PATCH(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req, "quality:decide");
    const body = DecideQualitySchema.parse(await req.json());

    const [insp] = await dbQuery<{ id: string; batch_id: string; result: string }>(
      `SELECT * FROM quality_inspections WHERE id = $1`,
      [body.inspection_id]
    );
    if (!insp) return errorResponse("NOT_FOUND", "Inspection not found", 404, requestId);

    const [updated] = await dbQuery(
      `UPDATE quality_inspections
       SET result = $1, defect_code = $2, defect_qty = $3, notes = $4, inspector_id = $5, inspected_at = now()
       WHERE id = $6 RETURNING *`,
      [body.result, body.defect_code, body.defect_qty, body.notes, user.id, body.inspection_id]
    );

    await dbQuery(`UPDATE batches SET quality_status = $1 WHERE id = $2`, [body.result, insp.batch_id]);

    await dbQuery(
      `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, before_state, after_state, reason, request_id)
       VALUES ($1, $2, 'quality_decision', 'quality_inspection', $3, $4, $5, $6, $7)`,
      [
        user.id,
        user.role,
        body.inspection_id,
        JSON.stringify({ result: insp.result }),
        JSON.stringify({ result: body.result, defect_code: body.defect_code }),
        body.notes || `Quality status set to ${body.result}`,
        requestId,
      ]
    );

    return okResponse(updated, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
