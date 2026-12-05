-- SupplySphere Atomic RPCs & Row-Level Security
DO $$
DECLARE
  t text;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', t);
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION public.rpc_reserve_work_order(
  p_wo_id uuid,
  p_actor_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_wo record;
  v_bom record;
  v_line record;
  v_batch record;
  v_needed numeric;
  v_avail numeric;
  v_take numeric;
  v_total_avail numeric;
  v_reserved_count int := 0;
BEGIN
  SELECT * INTO v_wo FROM public.work_orders WHERE id = p_wo_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'WORK_ORDER_NOT_FOUND'; END IF;
  IF v_wo.status NOT IN ('draft', 'released') THEN RAISE EXCEPTION 'INVALID_WO_STATUS:%', v_wo.status; END IF;

  SELECT * INTO v_bom FROM public.bom_headers WHERE id = v_wo.bom_id;
  IF NOT FOUND OR v_bom.status <> 'active' THEN RAISE EXCEPTION 'BOM_NOT_ACTIVE'; END IF;

  IF EXISTS (SELECT 1 FROM public.material_reservations WHERE work_order_id = p_wo_id AND status = 'active') THEN
    RETURN jsonb_build_object('wo_id', p_wo_id, 'status', v_wo.status, 'already_reserved', true);
  END IF;

  FOR v_line IN
    SELECT bl.*, i.sku, i.name AS item_name
    FROM public.bom_lines bl
    JOIN public.items i ON i.id = bl.component_item_id
    WHERE bl.bom_id = v_wo.bom_id
    ORDER BY bl.component_item_id
  LOOP
    v_needed := ROUND(((v_wo.target_qty / NULLIF(v_bom.yield_qty, 0)) * v_line.qty_per_unit * (1 + v_line.scrap_factor_pct / 100.0))::numeric, 3);

    SELECT COALESCE(SUM(on_hand_qty - reserved_qty), 0) INTO v_total_avail
    FROM (
      SELECT on_hand_qty, reserved_qty
      FROM public.batches
      WHERE item_id = v_line.component_item_id
        AND warehouse_id = v_wo.warehouse_id
        AND quality_status = 'passed'
        AND (on_hand_qty - reserved_qty) > 0
      ORDER BY manufactured_at ASC, id ASC
      FOR UPDATE
    ) locked_batches;

    IF v_total_avail < v_needed THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK:%:need=%:avail=%', v_line.sku, v_needed, v_total_avail;
    END IF;

    FOR v_batch IN
      SELECT * FROM public.batches
      WHERE item_id = v_line.component_item_id
        AND warehouse_id = v_wo.warehouse_id
        AND quality_status = 'passed'
        AND (on_hand_qty - reserved_qty) > 0
      ORDER BY manufactured_at ASC, id ASC
    LOOP
      EXIT WHEN v_needed <= 0;
      v_avail := v_batch.on_hand_qty - v_batch.reserved_qty;
      v_take := LEAST(v_needed, v_avail);

      UPDATE public.batches SET reserved_qty = reserved_qty + v_take WHERE id = v_batch.id;
      INSERT INTO public.material_reservations (work_order_id, item_id, batch_id, warehouse_id, reserved_qty, status)
      VALUES (p_wo_id, v_line.component_item_id, v_batch.id, v_wo.warehouse_id, v_take, 'active');
      INSERT INTO public.stock_ledger (item_id, warehouse_id, bin_id, batch_id, movement_type, qty_delta, reference_type, reference_id, reason, performed_by)
      VALUES (v_line.component_item_id, v_wo.warehouse_id, v_batch.bin_id, v_batch.id, 'reservation', 0, 'work_order', p_wo_id, 'Reserved ' || v_take || ' for ' || v_wo.wo_number, p_actor_id);

      v_needed := v_needed - v_take;
      v_reserved_count := v_reserved_count + 1;
    END LOOP;
  END LOOP;

  UPDATE public.work_orders SET status = 'released', started_at = COALESCE(started_at, now()) WHERE id = p_wo_id;
  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason)
  VALUES (p_actor_id, 'production_planner', 'reserve_and_release', 'work_order', p_wo_id::text, jsonb_build_object('status', 'released', 'reservations_created', v_reserved_count), 'Atomic BOM material reservation');

  RETURN jsonb_build_object('wo_id', p_wo_id, 'status', 'released', 'reservations_created', v_reserved_count);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_receive_goods(
  p_po_id uuid,
  p_warehouse_id uuid,
  p_received_by uuid,
  p_idempotency_key text,
  p_notes text,
  p_lines jsonb
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_existing record;
  v_po record;
  v_receipt_id uuid;
  v_receipt_number text;
  v_line jsonb;
  v_po_line record;
  v_item record;
  v_factor numeric := 1;
  v_base_qty numeric;
  v_batch_id uuid;
  v_remaining_open int;
BEGIN
  IF p_idempotency_key IS NOT NULL AND p_idempotency_key <> '' THEN
    SELECT id, receipt_number INTO v_existing FROM public.goods_receipts WHERE idempotency_key = p_idempotency_key;
    IF FOUND THEN
      RETURN jsonb_build_object('idempotent', true, 'receipt_id', v_existing.id, 'receipt_number', v_existing.receipt_number);
    END IF;
  END IF;

  SELECT * INTO v_po FROM public.purchase_orders WHERE id = p_po_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PO_NOT_FOUND'; END IF;
  IF v_po.status NOT IN ('approved', 'acknowledged', 'partially_received') THEN
    RAISE EXCEPTION 'INVALID_PO_STATUS:%', v_po.status;
  END IF;

  v_receipt_number := 'GRN-' || to_char(now(), 'YYYY') || '-' || LPAD((floor(random() * 9000 + 1000))::int::text, 4, '0');
  INSERT INTO public.goods_receipts (receipt_number, po_id, warehouse_id, received_by, idempotency_key, notes)
  VALUES (v_receipt_number, p_po_id, p_warehouse_id, p_received_by, NULLIF(p_idempotency_key, ''), COALESCE(p_notes, ''))
  RETURNING id INTO v_receipt_id;

  FOR v_line IN SELECT * FROM jsonb_array_elements(p_lines)
  LOOP
    SELECT * INTO v_po_line FROM public.purchase_order_lines WHERE id = (v_line->>'po_line_id')::uuid AND po_id = p_po_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'PO_LINE_NOT_FOUND'; END IF;

    SELECT * INTO v_item FROM public.items WHERE id = v_po_line.item_id;
    v_factor := 1;
    IF (v_line->>'uom') <> v_item.base_uom THEN
      SELECT factor INTO v_factor FROM public.unit_conversions
      WHERE item_id = v_item.id AND from_uom = (v_line->>'uom') AND to_uom = v_item.base_uom;
      IF NOT FOUND THEN RAISE EXCEPTION 'UNIT_CONVERSION_MISSING:%->%', (v_line->>'uom'), v_item.base_uom; END IF;
    END IF;

    v_base_qty := ROUND(((v_line->>'received_qty')::numeric * v_factor)::numeric, 3);
    IF v_base_qty <= 0 THEN RAISE EXCEPTION 'INVALID_RECEIVED_QTY'; END IF;

    INSERT INTO public.goods_receipt_lines (receipt_id, po_line_id, item_id, bin_id, batch_number, received_qty, uom, base_qty)
    VALUES (v_receipt_id, v_po_line.id, v_item.id, (v_line->>'bin_id')::uuid, v_line->>'batch_number', (v_line->>'received_qty')::numeric, v_line->>'uom', v_base_qty);

    UPDATE public.purchase_order_lines SET received_qty = received_qty + v_base_qty WHERE id = v_po_line.id;

    INSERT INTO public.batches (batch_number, item_id, warehouse_id, bin_id, source_type, source_id, initial_qty, on_hand_qty, quality_status)
    VALUES (v_line->>'batch_number', v_item.id, p_warehouse_id, (v_line->>'bin_id')::uuid, 'purchase_receipt', v_receipt_id, v_base_qty, v_base_qty, 'pending')
    RETURNING id INTO v_batch_id;

    INSERT INTO public.stock_ledger (item_id, warehouse_id, bin_id, batch_id, movement_type, qty_delta, reference_type, reference_id, reason, performed_by, idempotency_key)
    VALUES (v_item.id, p_warehouse_id, (v_line->>'bin_id')::uuid, v_batch_id, 'receipt', v_base_qty, 'goods_receipt', v_receipt_id, 'Received ' || v_receipt_number, p_received_by, NULLIF(p_idempotency_key, '') || ':' || v_po_line.id::text);

    INSERT INTO public.quality_inspections (inspection_number, target_type, batch_id, reference_id, result, notes)
    VALUES ('QC-' || to_char(now(), 'YYMMDD') || '-' || LPAD((floor(random() * 9000 + 1000))::int::text, 4, '0'), 'incoming_batch', v_batch_id, v_receipt_id, 'pending', 'Auto-created from ' || v_receipt_number);
  END LOOP;

  SELECT COUNT(*) INTO v_remaining_open FROM public.purchase_order_lines WHERE po_id = p_po_id AND received_qty < base_qty;
  UPDATE public.purchase_orders SET status = CASE WHEN v_remaining_open = 0 THEN 'received' ELSE 'partially_received' END, updated_at = now() WHERE id = p_po_id;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason)
  VALUES (p_received_by, 'warehouse_operator', 'receive_goods', 'goods_receipt', v_receipt_id::text, jsonb_build_object('receipt_number', v_receipt_number, 'po_id', p_po_id), 'Goods receipt posted');

  RETURN jsonb_build_object('idempotent', false, 'receipt_id', v_receipt_id, 'receipt_number', v_receipt_number);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_consume_and_produce_wo(
  p_wo_id uuid,
  p_actor_id uuid,
  p_produced_qty numeric,
  p_scrap_qty numeric,
  p_bin_id uuid
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_wo record;
  v_res record;
  v_batch_num text;
  v_fg_batch_id uuid;
BEGIN
  SELECT * INTO v_wo FROM public.work_orders WHERE id = p_wo_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'WORK_ORDER_NOT_FOUND'; END IF;
  IF v_wo.status NOT IN ('released', 'in_progress') THEN RAISE EXCEPTION 'INVALID_WO_STATUS:%', v_wo.status; END IF;
  IF p_produced_qty <= 0 THEN RAISE EXCEPTION 'INVALID_PRODUCED_QTY'; END IF;

  FOR v_res IN SELECT * FROM public.material_reservations WHERE work_order_id = p_wo_id AND status = 'active' FOR UPDATE
  LOOP
    UPDATE public.batches
    SET on_hand_qty = on_hand_qty - v_res.reserved_qty,
        reserved_qty = reserved_qty - v_res.reserved_qty
    WHERE id = v_res.batch_id AND on_hand_qty >= v_res.reserved_qty AND reserved_qty >= v_res.reserved_qty;
    IF NOT FOUND THEN RAISE EXCEPTION 'BATCH_CONSUMPTION_CONFLICT'; END IF;

    UPDATE public.material_reservations SET issued_qty = reserved_qty, status = 'issued' WHERE id = v_res.id;

    INSERT INTO public.stock_ledger (item_id, warehouse_id, batch_id, movement_type, qty_delta, reference_type, reference_id, reason, performed_by)
    VALUES (v_res.item_id, v_res.warehouse_id, v_res.batch_id, 'issue', -v_res.reserved_qty, 'work_order', p_wo_id, 'Consumed for ' || v_wo.wo_number, p_actor_id);
  END LOOP;

  v_batch_num := 'BAT-FG-' || to_char(now(), 'YYMMDD') || '-' || LPAD((floor(random() * 900 + 100))::int::text, 3, '0');
  INSERT INTO public.batches (batch_number, item_id, warehouse_id, bin_id, source_type, source_id, initial_qty, on_hand_qty, quality_status)
  VALUES (v_batch_num, v_wo.finished_item_id, v_wo.warehouse_id, p_bin_id, 'production', p_wo_id, p_produced_qty, p_produced_qty, 'pending')
  RETURNING id INTO v_fg_batch_id;

  INSERT INTO public.stock_ledger (item_id, warehouse_id, bin_id, batch_id, movement_type, qty_delta, reference_type, reference_id, reason, performed_by)
  VALUES (v_wo.finished_item_id, v_wo.warehouse_id, p_bin_id, v_fg_batch_id, 'production_output', p_produced_qty, 'work_order', p_wo_id, 'Produced by ' || v_wo.wo_number, p_actor_id);

  INSERT INTO public.quality_inspections (inspection_number, target_type, batch_id, reference_id, result, notes)
  VALUES ('QC-' || to_char(now(), 'YYMMDD') || '-' || LPAD((floor(random() * 9000 + 1000))::int::text, 4, '0'), 'finished_batch', v_fg_batch_id, p_wo_id, 'pending', 'Production output inspection for ' || v_wo.wo_number);

  UPDATE public.work_orders
  SET produced_qty = produced_qty + p_produced_qty,
      scrap_qty = scrap_qty + COALESCE(p_scrap_qty, 0),
      status = 'completed',
      completed_at = now()
  WHERE id = p_wo_id;

  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, after_state, reason)
  VALUES (p_actor_id, 'production_planner', 'complete_work_order', 'work_order', p_wo_id::text, jsonb_build_object('produced_qty', p_produced_qty, 'scrap_qty', p_scrap_qty, 'batch_number', v_batch_num), 'Material consumed and finished output recorded');

  RETURN jsonb_build_object('wo_id', p_wo_id, 'status', 'completed', 'batch_id', v_fg_batch_id, 'batch_number', v_batch_num);
END;
$$;

CREATE OR REPLACE FUNCTION public.rpc_adjust_stock(
  p_batch_id uuid,
  p_qty_delta numeric,
  p_reason text,
  p_actor_id uuid,
  p_actor_role text,
  p_idempotency_key text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_batch record;
  v_new_qty numeric;
BEGIN
  IF p_idempotency_key IS NOT NULL AND p_idempotency_key <> '' THEN
    IF EXISTS (SELECT 1 FROM public.stock_ledger WHERE idempotency_key = p_idempotency_key) THEN
      RETURN jsonb_build_object('idempotent', true, 'batch_id', p_batch_id);
    END IF;
  END IF;

  SELECT * INTO v_batch FROM public.batches WHERE id = p_batch_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'BATCH_NOT_FOUND'; END IF;

  v_new_qty := v_batch.on_hand_qty + p_qty_delta;
  IF v_new_qty < v_batch.reserved_qty THEN
    RAISE EXCEPTION 'ADJUST_BELOW_RESERVED:on_hand=%:reserved=%', v_new_qty, v_batch.reserved_qty;
  END IF;

  UPDATE public.batches SET on_hand_qty = v_new_qty WHERE id = p_batch_id;
  INSERT INTO public.stock_ledger (item_id, warehouse_id, bin_id, batch_id, movement_type, qty_delta, reference_type, reference_id, reason, performed_by, idempotency_key)
  VALUES (v_batch.item_id, v_batch.warehouse_id, v_batch.bin_id, p_batch_id, 'adjustment', p_qty_delta, 'stock_adjustment', p_batch_id, p_reason, p_actor_id, NULLIF(p_idempotency_key, ''));
  INSERT INTO public.audit_logs (actor_id, actor_role, action, entity_type, entity_id, before_state, after_state, reason)
  VALUES (p_actor_id, p_actor_role, 'stock_adjustment', 'batch', p_batch_id::text, jsonb_build_object('on_hand_qty', v_batch.on_hand_qty), jsonb_build_object('on_hand_qty', v_new_qty), p_reason);

  RETURN jsonb_build_object('idempotent', false, 'batch_id', p_batch_id, 'on_hand_qty', v_new_qty);
END;
$$;
