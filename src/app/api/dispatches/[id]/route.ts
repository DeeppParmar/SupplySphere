import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { errorResponse, handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const DispatchActionSchema = z.object({
  action: z.enum(["assign_transport", "dispatch", "deliver", "invoice"]),
  carrier: z.string().min(2).max(80).optional(),
  truck_id: z.string().min(2).max(40).optional(),
  driver_name: z.string().min(2).max(80).optional(),
  tracking_number: z.string().min(2).max(60).optional(),
  invoice_number: z.string().min(3).max(60).optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = newRequestId();
  try {
    const { id } = await context.params;
    const body = DispatchActionSchema.parse(await req.json());

    const [dispatch] = await dbQuery<{
      id: string;
      dispatch_number: string;
      warehouse_id: string;
      carrier: string;
      truck_id: string;
      driver_name: string;
      status: string;
      billing_status: string;
    }>(`SELECT * FROM dispatches WHERE id = $1`, [id]);

    if (!dispatch) return errorResponse("NOT_FOUND", "Dispatch not found", 404, requestId);

    if (body.action === "assign_transport") {
      const user = await requireAuth(req, "dispatch:write");
      if (!body.carrier || !body.truck_id || !body.driver_name) {
        return errorResponse("VALIDATION_ERROR", "Carrier, truck ID, and driver name are required", 400, requestId);
      }
      const tracking = body.tracking_number || `TRK-${Math.floor(10000000 + Math.random() * 89999999)}`;
      const [updated] = await dbQuery(
        `UPDATE dispatches
         SET carrier = $1, truck_id = $2, driver_name = $3, tracking_number = $4
         WHERE id = $5 RETURNING *`,
        [body.carrier, body.truck_id, body.driver_name, tracking, id]
      );
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
         VALUES ($1, $2, 'assign_transport', 'dispatch', $3, $4, 'Truck and driver assigned', $5)`,
        [
          user.id,
          user.role,
          id,
          JSON.stringify({ carrier: body.carrier, truck_id: body.truck_id, driver_name: body.driver_name, tracking_number: tracking }),
          requestId,
        ]
      );
      return okResponse(updated, 200, requestId);
    }

    if (body.action === "dispatch") {
      const user = await requireAuth(req, "dispatch:write");
      if (!dispatch.truck_id || !dispatch.driver_name) {
        return errorResponse("TRANSPORT_MISSING", "Assign a truck and driver before dispatching", 409, requestId);
      }
      if (dispatch.status !== "ready") {
        return errorResponse("INVALID_STATE", `Dispatch is already ${dispatch.status}`, 409, requestId);
      }

      const lines = await dbQuery<{ id: string; item_id: string; batch_id: string; qty: string }>(
        `SELECT * FROM dispatch_lines WHERE dispatch_id = $1`,
        [id]
      );

      for (const l of lines) {
        const [batch] = await dbQuery<{ on_hand_qty: string; reserved_qty: string; quality_status: string }>(
          `SELECT on_hand_qty, reserved_qty, quality_status FROM batches WHERE id = $1`,
          [l.batch_id]
        );
        if (!batch || batch.quality_status !== "passed") {
          return errorResponse("QUALITY_HOLD", "Batch failed or on quality hold; cannot dispatch", 409, requestId);
        }
        const avail = Number(batch.on_hand_qty) - Number(batch.reserved_qty);
        if (Number(l.qty) > avail) {
          return errorResponse("INSUFFICIENT_STOCK", "Insufficient unreserved stock to dispatch", 409, requestId);
        }
        await dbQuery(`UPDATE batches SET on_hand_qty = on_hand_qty - $1 WHERE id = $2`, [Number(l.qty), l.batch_id]);
        await dbQuery(
          `INSERT INTO stock_ledger (item_id, warehouse_id, batch_id, movement_type, qty_delta, reference_type, reference_id, reason, performed_by)
           VALUES ($1, $2, $3, 'dispatch', $4, 'dispatch', $5, $6, $7)`,
          [l.item_id, dispatch.warehouse_id, l.batch_id, -Number(l.qty), id, `Dispatched ${dispatch.dispatch_number}`, user.id]
        );
      }

      const [updated] = await dbQuery(
        `UPDATE dispatches SET status = 'dispatched', dispatched_by = $1, dispatched_at = now() WHERE id = $2 RETURNING *`,
        [user.id, id]
      );
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
         VALUES ($1, $2, 'dispatch_shipped', 'dispatch', $3, '{"status":"dispatched"}', 'Shipment departed warehouse', $4)`,
        [user.id, user.role, id, requestId]
      );
      return okResponse(updated, 200, requestId);
    }

    if (body.action === "deliver") {
      const user = await requireAuth(req, "dispatch:write");
      if (dispatch.status !== "dispatched") {
        return errorResponse("INVALID_STATE", "Dispatch must be in 'dispatched' status to mark delivered", 409, requestId);
      }
      const [updated] = await dbQuery(`UPDATE dispatches SET status = 'delivered' WHERE id = $1 RETURNING *`, [id]);
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
         VALUES ($1, $2, 'dispatch_delivered', 'dispatch', $3, '{"status":"delivered"}', 'Proof of delivery confirmed', $4)`,
        [user.id, user.role, id, requestId]
      );
      return okResponse(updated, 200, requestId);
    }

    if (body.action === "invoice") {
      const user = await requireAuth(req, "dispatch:invoice");
      if (dispatch.billing_status === "invoiced") {
        return errorResponse("ALREADY_INVOICED", "Dispatch is already invoiced", 409, requestId);
      }
      const inv = body.invoice_number || `INV-CUST-${Math.floor(1000 + Math.random() * 9000)}`;
      const [updated] = await dbQuery(
        `UPDATE dispatches SET billing_status = 'invoiced', invoice_number = $1 WHERE id = $2 RETURNING *`,
        [inv, id]
      );
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
         VALUES ($1, $2, 'invoice_dispatch', 'dispatch', $3, $4, 'Customer invoice generated', $5)`,
        [user.id, user.role, id, JSON.stringify({ billing_status: "invoiced", invoice_number: inv }), requestId]
      );
      return okResponse(updated, 200, requestId);
    }

    return errorResponse("BAD_REQUEST", "Unsupported action", 400, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
