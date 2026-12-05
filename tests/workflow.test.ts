import { describe, expect, it } from "vitest";
import { dbQuery } from "../src/lib/db";

const PO_3_ID = "88888888-8888-4888-8888-888888888803";
const PO_3_LINE_ID = "77777777-7777-4777-8777-777777777704";
const WH_PUNE = "11111111-1111-4111-8111-111111111101";
const BIN_B = "22222222-2222-4222-8222-222222222202";
const USER_WH = "44444444-4444-4444-8444-444444444403";
const USER_PLANNER = "44444444-4444-4444-8444-444444444404";

describe("PostgreSQL atomic workflows & capstone concurrency", () => {
  it("posts goods receipt with unit conversion (box -> pcs) and enforces idempotency on retry", async () => {
    const idempKey = `test-grn-${Date.now()}`;
    const lines = JSON.stringify([
      {
        po_line_id: PO_3_LINE_ID,
        bin_id: BIN_B,
        batch_number: `BAT-TEST-${Date.now()}`,
        received_qty: 2,
        uom: "box",
      },
    ]);

    const first = await dbQuery<{ result: { idempotent: boolean; receipt_number: string } }>(
      `SELECT public.rpc_receive_goods($1::uuid, $2::uuid, $3::uuid, $4::text, 'test', $5::jsonb) AS result`,
      [PO_3_ID, WH_PUNE, USER_WH, idempKey, lines]
    );
    expect(first[0].result.idempotent).toBe(false);

    // Retry with same idempotency_key must not double-credit
    const retry = await dbQuery<{ result: { idempotent: boolean; receipt_number: string } }>(
      `SELECT public.rpc_receive_goods($1::uuid, $2::uuid, $3::uuid, $4::text, 'test', $5::jsonb) AS result`,
      [PO_3_ID, WH_PUNE, USER_WH, idempKey, lines]
    );
    expect(retry[0].result.idempotent).toBe(true);
    expect(retry[0].result.receipt_number).toBe(first[0].result.receipt_number);
  });

  it("prevents over-allocation when competing work orders exceed available SS316 bar stock", async () => {
    // Create a huge work order requiring 500 * 2.5 = 1250 kg of RM-SS316-BAR (only ~550 kg free)
    const [wo] = await dbQuery<{ id: string }>(
      `INSERT INTO work_orders (wo_number, bom_id, finished_item_id, warehouse_id, target_qty, status, created_by)
       VALUES ($1, 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '55555555-5555-4555-8555-555555555505', $2, 500, 'draft', $3)
       RETURNING id`,
      [`WO-TEST-OV-${Date.now()}`, WH_PUNE, USER_PLANNER]
    );

    await expect(
      dbQuery(`SELECT public.rpc_reserve_work_order($1::uuid, $2::uuid)`, [wo.id, USER_PLANNER])
    ).rejects.toThrow(/INSUFFICIENT_STOCK/);
  });

  it("blocks stock adjustment below reserved quantity", async () => {
    await expect(
      dbQuery(
        `SELECT public.rpc_adjust_stock('99999999-9999-4999-8999-999999999901'::uuid, -590, 'too low', $1::uuid, 'warehouse_operator', $2::text)`,
        [USER_WH, `adj-fail-${Date.now()}`]
      )
    ).rejects.toThrow(/ADJUST_BELOW_RESERVED/);
  });
});
