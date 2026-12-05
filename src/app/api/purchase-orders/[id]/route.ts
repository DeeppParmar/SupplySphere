import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { errorResponse, handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const ActionSchema = z.object({
  action: z.enum(["approve", "acknowledge", "submit_invoice", "mark_paid"]),
  invoice_number: z.string().min(3).max(64).optional(),
  payment_reference: z.string().min(3).max(64).optional(),
  notes: z.string().optional(),
});

export async function PATCH(req: Request, context: { params: Promise<{ id: string }> }) {
  const requestId = newRequestId();
  try {
    const { id } = await context.params;
    const user = await requireAuth(req);
    const body = ActionSchema.parse(await req.json());

    const [po] = await dbQuery<{
      id: string;
      po_number: string;
      supplier_id: string;
      status: string;
      total_amount_usd: string;
      billing_status: string;
    }>(`SELECT * FROM purchase_orders WHERE id = $1`, [id]);

    if (!po) return errorResponse("NOT_FOUND", "Purchase order not found", 404, requestId);

    if (body.action === "approve") {
      if (!["procurement_officer", "finance_officer"].includes(user.role)) {
        return errorResponse("FORBIDDEN", "Only Procurement or Finance can approve POs", 403, requestId);
      }
      if (po.status !== "pending_approval" && po.status !== "draft") {
        return errorResponse("INVALID_STATE", `Cannot approve PO in status ${po.status}`, 409, requestId);
      }
      const amount = Number(po.total_amount_usd);
      if (amount > user.approval_limit_usd) {
        return errorResponse(
          "APPROVAL_LIMIT_EXCEEDED",
          `PO amount $${amount.toLocaleString()} exceeds your role limit of $${user.approval_limit_usd.toLocaleString()}. Escalate to Finance Officer.`,
          403,
          requestId
        );
      }
      const [updated] = await dbQuery(
        `UPDATE purchase_orders SET status = 'approved', approved_by = $1, updated_at = now() WHERE id = $2 RETURNING *`,
        [user.id, id]
      );
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, before_state, after_state, reason, request_id)
         VALUES ($1, $2, 'approve_po', 'purchase_order', $3, $4, $5, 'PO approved within role limit', $6)`,
        [user.id, user.role, id, JSON.stringify({ status: po.status }), JSON.stringify({ status: "approved" }), requestId]
      );
      return okResponse(updated, 200, requestId);
    }

    if (body.action === "acknowledge") {
      if (user.role !== "supplier" || po.supplier_id !== user.supplier_id) {
        return errorResponse("FORBIDDEN", "Only the assigned supplier can acknowledge this PO", 403, requestId);
      }
      if (po.status !== "approved") {
        return errorResponse("INVALID_STATE", "PO must be approved before acknowledgement", 409, requestId);
      }
      const [updated] = await dbQuery(
        `UPDATE purchase_orders SET status = 'acknowledged', updated_at = now() WHERE id = $1 RETURNING *`,
        [id]
      );
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
         VALUES ($1, $2, 'acknowledge_po', 'purchase_order', $3, $4, 'Supplier confirmed PO', $5)`,
        [user.id, user.role, id, JSON.stringify({ status: "acknowledged" }), requestId]
      );
      return okResponse(updated, 200, requestId);
    }

    if (body.action === "submit_invoice") {
      const allowed =
        (user.role === "supplier" && po.supplier_id === user.supplier_id) ||
        user.role === "finance_officer";
      if (!allowed) {
        return errorResponse("FORBIDDEN", "Only the supplier or Finance can submit an invoice", 403, requestId);
      }
      if (!body.invoice_number) {
        return errorResponse("VALIDATION_ERROR", "Invoice number is required", 400, requestId);
      }
      const [updated] = await dbQuery(
        `UPDATE purchase_orders SET billing_status = 'invoiced', invoice_number = $1, updated_at = now() WHERE id = $2 RETURNING *`,
        [body.invoice_number, id]
      );
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason, request_id)
         VALUES ($1, $2, 'submit_po_invoice', 'purchase_order', $3, $4, 'Supplier invoice recorded', $5)`,
        [user.id, user.role, id, JSON.stringify({ billing_status: "invoiced", invoice_number: body.invoice_number }), requestId]
      );
      return okResponse(updated, 200, requestId);
    }

    if (body.action === "mark_paid") {
      if (user.role !== "finance_officer") {
        return errorResponse("FORBIDDEN", "Only Finance Officer can confirm invoice payment", 403, requestId);
      }
      if (po.billing_status !== "invoiced") {
        return errorResponse("INVALID_STATE", "PO must be invoiced before marking as paid", 409, requestId);
      }
      const payRef = body.payment_reference || `PAY-${Date.now().toString().slice(-6)}`;
      const [updated] = await dbQuery(
        `UPDATE purchase_orders SET billing_status = 'paid', paid_at = now(), payment_reference = $1, updated_at = now() WHERE id = $2 RETURNING *`,
        [payRef, id]
      );
      await dbQuery(
        `INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, before_state, after_state, reason, request_id)
         VALUES ($1, $2, 'pay_po_invoice', 'purchase_order', $3, $4, $5, 'Finance confirmed supplier payment', $6)`,
        [user.id, user.role, id, JSON.stringify({ billing_status: po.billing_status }), JSON.stringify({ billing_status: "paid", payment_reference: payRef }), requestId]
      );
      return okResponse(updated, 200, requestId);
    }

    return errorResponse("BAD_REQUEST", "Unsupported action", 400, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
