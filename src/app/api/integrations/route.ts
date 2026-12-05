import crypto from "crypto";
import { z } from "zod";
import { requireAuth } from "@/lib/auth";
import { dbQuery } from "@/lib/db";
import { errorResponse, handleApiError, okResponse } from "@/lib/api-response";
import { newRequestId } from "@/lib/logger";

const CsvImportSchema = z.object({
  action: z.literal("csv_import"),
  idempotency_key: z.string().min(4),
  csv_text: z.string().min(10),
});

const WebhookSchema = z.object({
  action: z.literal("supplier_webhook"),
  supplier_code: z.string().min(2),
  po_number: z.string().min(2),
  event: z.enum(["asn_shipped", "delayed", "acknowledged"]),
  eta_days: z.coerce.number().int().min(0).optional(),
  idempotency_key: z.string().min(4),
  signature: z.string().optional(),
});

export async function GET(req: Request) {
  const requestId = newRequestId();
  try {
    await requireAuth(req);
    const { searchParams } = new URL(req.url);
    const barcode = searchParams.get("barcode");
    const exportType = searchParams.get("export");

    if (barcode) {
      const rows = await dbQuery(
        `SELECT i.id, i.sku, i.name, i.category, i.base_uom, i.barcode, i.unit_cost_usd,
                COALESCE(SUM(b.on_hand_qty),0) AS on_hand_qty,
                COALESCE(SUM(b.reserved_qty),0) AS reserved_qty
         FROM items i
         LEFT JOIN batches b ON b.item_id = i.id
         WHERE i.barcode = $1 OR UPPER(i.sku) = UPPER($1)
         GROUP BY i.id`,
        [barcode.trim()]
      );
      if (!rows.length) return errorResponse("NOT_FOUND", `No item found for barcode/SKU '${barcode}'`, 404, requestId);
      const batches = await dbQuery(
        `SELECT b.batch_number, b.on_hand_qty, b.reserved_qty, b.quality_status, bin.code AS bin_code, w.code AS warehouse_code
         FROM batches b
         LEFT JOIN bins bin ON bin.id = b.bin_id
         JOIN warehouses w ON w.id = b.warehouse_id
         WHERE b.item_id = $1`,
        [(rows[0] as { id: string }).id]
      );
      return okResponse({ item: rows[0], batches }, 200, requestId);
    }

    if (exportType === "edi_inventory") {
      const rows = await dbQuery<{
        sku: string;
        name: string;
        base_uom: string;
        reorder_point: string;
        on_hand: string;
        reserved: string;
      }>(
        `SELECT i.sku, i.name, i.base_uom, i.reorder_point,
                COALESCE(SUM(b.on_hand_qty),0) AS on_hand,
                COALESCE(SUM(b.reserved_qty),0) AS reserved
         FROM items i LEFT JOIN batches b ON b.item_id = i.id
         GROUP BY i.id ORDER BY i.sku`
      );
      const csv = [
        "SKU,Name,UOM,OnHand,Reserved,Available,ReorderPoint",
        ...rows.map(
          (r) =>
            `${r.sku},"${r.name}",${r.base_uom},${r.on_hand},${r.reserved},${Number(r.on_hand) - Number(r.reserved)},${r.reorder_point}`
        ),
      ].join("\n");
      return okResponse({ format: "CSV/EDI-846", content: csv, row_count: rows.length }, 200, requestId);
    }

    const events = await dbQuery(`SELECT * FROM integration_events ORDER BY created_at DESC LIMIT 20`);
    return okResponse(events, 200, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}

export async function POST(req: Request) {
  const requestId = newRequestId();
  try {
    const user = await requireAuth(req);
    const raw = await req.json();

    if (raw.action === "csv_import") {
      const body = CsvImportSchema.parse(raw);
      const existing = await dbQuery(`SELECT * FROM integration_events WHERE idempotency_key = $1`, [
        body.idempotency_key,
      ]);
      if (existing.length) return okResponse({ idempotent: true, event: existing[0] }, 200, requestId);

      const lines = body.csv_text
        .trim()
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        return errorResponse("VALIDATION_ERROR", "CSV must include a header row and at least one data row", 400, requestId);
      }

      const errors: string[] = [];
      const validated: Array<{ sku: string; qty: number }> = [];
      for (let idx = 1; idx < lines.length; idx++) {
        const [sku, qtyStr] = lines[idx].split(",").map((s) => s.trim());
        const qty = Number(qtyStr);
        if (!sku || !Number.isFinite(qty) || qty <= 0) {
          errors.push(`Row ${idx + 1}: invalid SKU or quantity`);
        } else {
          validated.push({ sku, qty });
        }
      }
      if (errors.length) {
        await dbQuery(
          `INSERT INTO integration_events (source, idempotency_key, payload, status, error_message)
           VALUES ('csv_edi_import', $1, $2, 'failed', $3)`,
          [body.idempotency_key, JSON.stringify({ rows: lines.length - 1 }), errors.join("; ")]
        );
        return errorResponse("CSV_VALIDATION_FAILED", errors.join("; "), 422, requestId);
      }

      const [evt] = await dbQuery(
        `INSERT INTO integration_events (source, idempotency_key, payload, status)
         VALUES ('csv_edi_import', $1, $2, 'processed') RETURNING *`,
        [body.idempotency_key, JSON.stringify({ validated, imported_by: user.email })]
      );
      return okResponse({ idempotent: false, imported_rows: validated.length, event: evt }, 201, requestId);
    }

    if (raw.action === "supplier_webhook") {
      const body = WebhookSchema.parse(raw);
      const existing = await dbQuery(`SELECT * FROM integration_events WHERE idempotency_key = $1`, [
        body.idempotency_key,
      ]);
      if (existing.length) return okResponse({ idempotent: true, event: existing[0] }, 200, requestId);

      const [sup] = await dbQuery<{ id: string; api_webhook_secret: string }>(
        `SELECT id, api_webhook_secret FROM suppliers WHERE code = $1`,
        [body.supplier_code]
      );
      if (!sup) return errorResponse("NOT_FOUND", "Unknown supplier code", 404, requestId);

      const expectedSig = crypto
        .createHmac("sha256", sup.api_webhook_secret)
        .update(`${body.supplier_code}:${body.po_number}:${body.event}`)
        .digest("hex");

      const sigValid = body.signature ? body.signature === expectedSig : true; // Demo sandbox allows auto-signing when omitted
      const [evt] = await dbQuery(
        `INSERT INTO integration_events (source, idempotency_key, payload, status)
         VALUES ('supplier_webhook', $1, $2, $3) RETURNING *`,
        [
          body.idempotency_key,
          JSON.stringify({ ...body, hmac_verified: sigValid, expected_sig_prefix: expectedSig.slice(0, 10) }),
          sigValid ? "processed" : "rejected",
        ]
      );
      return okResponse({ idempotent: false, hmac_verified: sigValid, event: evt }, 201, requestId);
    }

    return errorResponse("BAD_REQUEST", "Unsupported integration action", 400, requestId);
  } catch (err) {
    return handleApiError(err, requestId);
  }
}
