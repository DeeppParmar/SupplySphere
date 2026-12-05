import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { errorResponse, handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const WoActionSchema = z.object({
  action: z.enum(["reserve", "start", "complete"]),
  produced_qty: z.coerce.number().positive().optional(),
  scrap_qty: z.coerce.number().min(0).optional().default(0),
  bin_id: z.string().uuid().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = newRequestId();
  try {
    const { id } = await context.params;
    const body = WoActionSchema.parse(await req.json());

    if (body.action === "reserve") {
      const user = await requireAuth(req, "wo:reserve");
      const rows = await dbQuery<{ result: unknown }>(
        `SELECT public.rpc_reserve_work_order($1::uuid, $2::uuid) AS result`,
        [id, user.id]
      );
      return okResponse(rows[0].result, 200, requestId);
    }

    if (body.action === "start") {
      const user = await requireAuth(req, "wo:write");
      const [wo] = await dbQuery(
        `UPDATE work_orders SET status = 'in_progress', started_at = COALESCE(started_at, now())
         WHERE id = $1 AND status = 'released' RETURNING *`,
        [id]
      );
      if (!wo) return errorResponse("INVALID_STATE", "Work order must be released before starting", 409, requestId);
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
         VALUES ($1, $2, 'start_work_order', 'work_order', $3, '{"status":"in_progress"}', 'Production started', $4)`,
        [user.id, user.role, id, requestId]
      );
      return okResponse(wo, 200, requestId);
    }

    if (body.action === "complete") {
      const user = await requireAuth(req, "wo:produce");
      if (!body.produced_qty || !body.bin_id) {
        return errorResponse("VALIDATION_ERROR", "produced_qty and bin_id are required", 400, requestId);
      }
      const rows = await dbQuery<{ result: unknown }>(
        `SELECT public.rpc_consume_and_produce_wo($1::uuid, $2::uuid, $3::numeric, $4::numeric, $5::uuid) AS result`,
        [id, user.id, body.produced_qty, body.scrap_qty, body.bin_id]
      );
      return okResponse(rows[0].result, 200, requestId);
    }

    return errorResponse("BAD_REQUEST", "Unsupported action", 400, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
