-- SupplySphere Seed Data (matches live Supabase vrmridnndsvwzkpgmrjq)
INSERT INTO warehouses (id, code, name, plant_code, location, capacity_units, status) VALUES
  ('11111111-1111-4111-8111-111111111101', 'WH-PUNE-01', 'Pune Main Plant Warehouse', 'PLT-PNQ', 'Chakan MIDC, Pune', 15000, 'active'),
  ('11111111-1111-4111-8111-111111111102', 'WH-BLR-02', 'Bengaluru Assembly Hub', 'PLT-BLR', 'Peenya Industrial Area, Bengaluru', 10000, 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO suppliers (id, code, name, contact_name, contact_email, phone, country, lead_time_days, reliability_score, on_time_rate, defect_rate, status) VALUES
  ('33333333-3333-4333-8333-333333333301', 'SUP-001', 'Bharat Precision Metals', 'Rajesh Kulkarni', 'supplier@bharatmetals.io', '+91-20-6612-4400', 'India', 5, 96.40, 95.80, 0.85, 'active'),
  ('33333333-3333-4333-8333-333333333302', 'SUP-002', 'Apex Polymers & Seals', 'Meera Nair', 'orders@apexpolymers.in', '+91-80-4120-8810', 'India', 7, 92.10, 91.00, 1.65, 'active'),
  ('33333333-3333-4333-8333-333333333303', 'SUP-003', 'VoltCore Electronics', 'Arjun Mehta', 'sales@voltcore.io', '+91-44-2250-9911', 'India', 9, 88.50, 86.20, 2.10, 'active')
ON CONFLICT (id) DO NOTHING;

-- Demo password for all 6 accounts: SupplySphere@2026
INSERT INTO users (id, email, password_hash, full_name, role, department, warehouse_id, supplier_id, approval_limit_usd, is_active) VALUES
  ('44444444-4444-4444-8444-444444444401', 'procurement@supplysphere.io', 'scrypt:supplysphere_salt_2026:71923bf6792c1d816a8c8caae19e791fa691c8937f81f484ec890d77cd13926c982b0c79aa83aa29781ef3a38e8ec747ab855672d3cec8a4bc0814d42c0505ea', 'Ananya Deshmukh', 'procurement_officer', 'Procurement', NULL, NULL, 25000.00, true),
  ('44444444-4444-4444-8444-444444444402', 'supplier@bharatmetals.io', 'scrypt:supplysphere_salt_2026:71923bf6792c1d816a8c8caae19e791fa691c8937f81f484ec890d77cd13926c982b0c79aa83aa29781ef3a38e8ec747ab855672d3cec8a4bc0814d42c0505ea', 'Rajesh Kulkarni', 'supplier', 'External Supplier', NULL, '33333333-3333-4333-8333-333333333301', 0.00, true),
  ('44444444-4444-4444-8444-444444444403', 'warehouse@supplysphere.io', 'scrypt:supplysphere_salt_2026:71923bf6792c1d816a8c8caae19e791fa691c8937f81f484ec890d77cd13926c982b0c79aa83aa29781ef3a38e8ec747ab855672d3cec8a4bc0814d42c0505ea', 'Vikram Rathore', 'warehouse_operator', 'Warehouse & Logistics', '11111111-1111-4111-8111-111111111101', NULL, 2500.00, true),
  ('44444444-4444-4444-8444-444444444404', 'planner@supplysphere.io', 'scrypt:supplysphere_salt_2026:71923bf6792c1d816a8c8caae19e791fa691c8937f81f484ec890d77cd13926c982b0c79aa83aa29781ef3a38e8ec747ab855672d3cec8a4bc0814d42c0505ea', 'Kavita Krishnan', 'production_planner', 'Production Planning', '11111111-1111-4111-8111-111111111101', NULL, 10000.00, true),
  ('44444444-4444-4444-8444-444444444405', 'quality@supplysphere.io', 'scrypt:supplysphere_salt_2026:71923bf6792c1d816a8c8caae19e791fa691c8937f81f484ec890d77cd13926c982b0c79aa83aa29781ef3a38e8ec747ab855672d3cec8a4bc0814d42c0505ea', 'Dr. Siddharth Rao', 'quality_inspector', 'Quality Assurance', '11111111-1111-4111-8111-111111111101', NULL, 0.00, true),
  ('44444444-4444-4444-8444-444444444406', 'finance@supplysphere.io', 'scrypt:supplysphere_salt_2026:71923bf6792c1d816a8c8caae19e791fa691c8937f81f484ec890d77cd13926c982b0c79aa83aa29781ef3a38e8ec747ab855672d3cec8a4bc0814d42c0505ea', 'Neha Kapoor', 'finance_officer', 'Finance & Audit', NULL, NULL, 500000.00, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO bins (id, warehouse_id, code, zone, bin_type, capacity_units) VALUES
  ('22222222-2222-4222-8222-222222222201', '11111111-1111-4111-8111-111111111101', 'A-01-01', 'Zone A - Raw Metals', 'bulk', 5000),
  ('22222222-2222-4222-8222-222222222202', '11111111-1111-4111-8111-111111111101', 'B-02-04', 'Zone B - Components', 'rack', 3000),
  ('22222222-2222-4222-8222-222222222203', '11111111-1111-4111-8111-111111111101', 'C-01-02', 'Zone C - Finished Goods', 'pallet', 2000),
  ('22222222-2222-4222-8222-222222222204', '11111111-1111-4111-8111-111111111101', 'Q-01-01', 'Zone Q - Quarantine', 'quarantine', 1000),
  ('22222222-2222-4222-8222-222222222205', '11111111-1111-4111-8111-111111111102', 'BLR-A1', 'Zone A - Raw', 'rack', 4000),
  ('22222222-2222-4222-8222-222222222206', '11111111-1111-4111-8111-111111111102', 'BLR-FG1', 'Zone F - Finished', 'pallet', 2500)
ON CONFLICT (id) DO NOTHING;

INSERT INTO items (id, sku, name, category, base_uom, reorder_point, safety_stock, unit_cost_usd, lead_time_days, barcode) VALUES
  ('55555555-5555-4555-8555-555555555501', 'RM-SS316-BAR', 'Stainless Steel 316 Forged Bar', 'raw_material', 'kg', 250, 100, 14.50, 5, '8901001000011'),
  ('55555555-5555-4555-8555-555555555502', 'RM-VITON-SEAL', 'Viton High-Temp O-Ring Seal', 'raw_material', 'pcs', 400, 150, 2.25, 7, '8901001000028'),
  ('55555555-5555-4555-8555-555555555503', 'CMP-SOL-COIL', '24V Industrial Solenoid Coil', 'component', 'pcs', 120, 50, 28.00, 9, '8901001000035'),
  ('55555555-5555-4555-8555-555555555504', 'CMP-AL-HOUSING', 'CNC Machined Aluminum Housing', 'component', 'pcs', 80, 30, 42.00, 5, '8901001000042'),
  ('55555555-5555-4555-8555-555555555505', 'FG-VALVE-100', 'Industrial Hydraulic Valve Assembly', 'finished_good', 'pcs', 20, 10, 195.00, 3, '8901001000059'),
  ('55555555-5555-4555-8555-555555555506', 'FG-SERVO-200', 'Precision Servo Actuator Unit', 'finished_good', 'pcs', 15, 5, 320.00, 4, '8901001000066'),
  ('55555555-5555-4555-8555-555555555507', 'PKG-CRATE-STD', 'Export-Grade Wooden Crate', 'packaging', 'pcs', 60, 20, 18.00, 4, '8901001000073')
ON CONFLICT (id) DO NOTHING;

INSERT INTO unit_conversions (id, item_id, from_uom, to_uom, factor) VALUES
  ('66666666-6666-4666-8666-666666666601', '55555555-5555-4555-8555-555555555501', 'ton', 'kg', 1000),
  ('66666666-6666-4666-8666-666666666602', '55555555-5555-4555-8555-555555555502', 'box', 'pcs', 100),
  ('66666666-6666-4666-8666-666666666603', '55555555-5555-4555-8555-555555555503', 'carton', 'pcs', 25)
ON CONFLICT (id) DO NOTHING;

INSERT INTO purchase_orders (id, po_number, supplier_id, warehouse_id, created_by, approved_by, status, total_amount_usd, expected_date, notes, billing_status, invoice_number) VALUES
  ('88888888-8888-4888-8888-888888888801', 'PO-2026-1001', '33333333-3333-4333-8333-333333333301', '11111111-1111-4111-8111-111111111101', '44444444-4444-4444-8444-444444444401', '44444444-4444-4444-8444-444444444401', 'acknowledged', 11450.00, CURRENT_DATE + 4, 'Monthly SS316 + Aluminum housing replenishment', 'invoiced', 'INV-BM-8841'),
  ('88888888-8888-4888-8888-888888888802', 'PO-2026-1002', '33333333-3333-4333-8333-333333333303', '11111111-1111-4111-8111-111111111101', '44444444-4444-4444-8444-444444444401', NULL, 'pending_approval', 33600.00, CURRENT_DATE + 7, 'High-value solenoid coil bulk buy (requires Finance > $25k)', 'unbilled', NULL),
  ('88888888-8888-4888-8888-888888888803', 'PO-2026-1003', '33333333-3333-4333-8333-333333333302', '11111111-1111-4111-8111-111111111101', '44444444-4444-4444-8444-444444444401', '44444444-4444-4444-8444-444444444401', 'approved', 2250.00, CURRENT_DATE + 3, 'Viton seal buffer stock', 'unbilled', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO purchase_order_lines (id, po_id, item_id, ordered_qty, uom, base_qty, received_qty, unit_price_usd, line_total_usd) VALUES
  ('77777777-7777-4777-8777-777777777701', '88888888-8888-4888-8888-888888888801', '55555555-5555-4555-8555-555555555501', 500, 'kg', 500, 0, 14.50, 7250.00),
  ('77777777-7777-4777-8777-777777777702', '88888888-8888-4888-8888-888888888801', '55555555-5555-4555-8555-555555555504', 100, 'pcs', 100, 0, 42.00, 4200.00),
  ('77777777-7777-4777-8777-777777777703', '88888888-8888-4888-8888-888888888802', '55555555-5555-4555-8555-555555555503', 48, 'carton', 1200, 0, 700.00, 33600.00),
  ('77777777-7777-4777-8777-777777777704', '88888888-8888-4888-8888-888888888803', '55555555-5555-4555-8555-555555555502', 10, 'box', 1000, 0, 225.00, 2250.00)
ON CONFLICT (id) DO NOTHING;

INSERT INTO batches (id, batch_number, item_id, warehouse_id, bin_id, source_type, initial_qty, on_hand_qty, reserved_qty, quality_status) VALUES
  ('99999999-9999-4999-8999-999999999901', 'BAT-SS316-2601', '55555555-5555-4555-8555-555555555501', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222201', 'opening_stock', 600, 600, 50, 'passed'),
  ('99999999-9999-4999-8999-999999999902', 'BAT-SEAL-2602', '55555555-5555-4555-8555-555555555502', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', 'opening_stock', 800, 800, 80, 'passed'),
  ('99999999-9999-4999-8999-999999999903', 'BAT-HOUS-2603', '55555555-5555-4555-8555-555555555504', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', 'opening_stock', 140, 140, 20, 'passed'),
  ('99999999-9999-4999-8999-999999999904', 'BAT-COIL-2604', '55555555-5555-4555-8555-555555555503', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222202', 'opening_stock', 90, 90, 0, 'pending'),
  ('99999999-9999-4999-8999-999999999905', 'BAT-VALV-2605', '55555555-5555-4555-8555-555555555505', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222203', 'production', 45, 45, 0, 'passed'),
  ('99999999-9999-4999-8999-999999999906', 'BAT-SERV-2606', '55555555-5555-4555-8555-555555555506', '11111111-1111-4111-8111-111111111101', '22222222-2222-4222-8222-222222222204', 'production', 12, 12, 0, 'hold')
ON CONFLICT (id) DO NOTHING;

INSERT INTO bom_headers (id, finished_item_id, version, name, status, yield_qty, created_by) VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '55555555-5555-4555-8555-555555555505', 'v1.0', 'Hydraulic Valve Assembly Standard BOM', 'active', 1, '44444444-4444-4444-8444-444444444404'),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', '55555555-5555-4555-8555-555555555506', 'v1.2', 'Precision Servo Actuator BOM', 'active', 1, '44444444-4444-4444-8444-444444444404')
ON CONFLICT (id) DO NOTHING;

INSERT INTO bom_lines (id, bom_id, component_item_id, qty_per_unit, uom, scrap_factor_pct) VALUES
  ('abababab-abab-4bab-8bab-ababababab01', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '55555555-5555-4555-8555-555555555501', 2.5, 'kg', 0),
  ('abababab-abab-4bab-8bab-ababababab02', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '55555555-5555-4555-8555-555555555502', 4, 'pcs', 0),
  ('abababab-abab-4bab-8bab-ababababab03', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '55555555-5555-4555-8555-555555555504', 1, 'pcs', 0),
  ('abababab-abab-4bab-8bab-ababababab04', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', '55555555-5555-4555-8555-555555555503', 2, 'pcs', 0),
  ('abababab-abab-4bab-8bab-ababababab05', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', '55555555-5555-4555-8555-555555555504', 1, 'pcs', 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO work_orders (id, wo_number, bom_id, finished_item_id, warehouse_id, target_qty, produced_qty, scrap_qty, status, priority, scheduled_start, scheduled_end, created_by) VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', 'WO-2026-501', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '55555555-5555-4555-8555-555555555505', '11111111-1111-4111-8111-111111111101', 20, 0, 0, 'in_progress', 'high', CURRENT_DATE, CURRENT_DATE + 2, '44444444-4444-4444-8444-444444444404'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb02', 'WO-2026-502', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa01', '55555555-5555-4555-8555-555555555505', '11111111-1111-4111-8111-111111111101', 60, 0, 0, 'released', 'urgent', CURRENT_DATE, CURRENT_DATE + 3, '44444444-4444-4444-8444-444444444404'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb03', 'WO-2026-503', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaa02', '55555555-5555-4555-8555-555555555506', '11111111-1111-4111-8111-111111111101', 30, 0, 0, 'draft', 'normal', CURRENT_DATE + 1, CURRENT_DATE + 5, '44444444-4444-4444-8444-444444444404')
ON CONFLICT (id) DO NOTHING;

INSERT INTO material_reservations (id, work_order_id, item_id, batch_id, warehouse_id, reserved_qty, issued_qty, status) VALUES
  ('cccccccc-cccc-4ccc-8ccc-cccccccccc01', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', '55555555-5555-4555-8555-555555555501', '99999999-9999-4999-8999-999999999901', '11111111-1111-4111-8111-111111111101', 50, 0, 'active'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccc02', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', '55555555-5555-4555-8555-555555555502', '99999999-9999-4999-8999-999999999902', '11111111-1111-4111-8111-111111111101', 80, 0, 'active'),
  ('cccccccc-cccc-4ccc-8ccc-cccccccccc03', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbb01', '55555555-5555-4555-8555-555555555504', '99999999-9999-4999-8999-999999999903', '11111111-1111-4111-8111-111111111101', 20, 0, 'active')
ON CONFLICT (id) DO NOTHING;

INSERT INTO quality_inspections (id, inspection_number, target_type, batch_id, inspector_id, result, defect_code, defect_qty, notes) VALUES
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd01', 'QC-2026-901', 'incoming_batch', '99999999-9999-4999-8999-999999999904', '44444444-4444-4444-8444-444444444405', 'pending', '', 0, 'Awaiting coil resistance & dielectric check'),
  ('dddddddd-dddd-4ddd-8ddd-dddddddddd02', 'QC-2026-902', 'finished_batch', '99999999-9999-4999-8999-999999999906', '44444444-4444-4444-8444-444444444405', 'hold', 'TORQUE_DRIFT', 2, 'Held for actuator torque calibration variance')
ON CONFLICT (id) DO NOTHING;

INSERT INTO dispatches (id, dispatch_number, warehouse_id, customer_name, destination_address, carrier, truck_id, driver_name, tracking_number, status, total_value_usd, billing_status, invoice_number) VALUES
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01', 'DSP-2026-301', '11111111-1111-4111-8111-111111111101', 'Mahindra Industrial Systems', 'Plot 14, Nashik Industrial Estate, MH', '', '', '', '', 'ready', 3900.00, 'unbilled', NULL),
  ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02', 'DSP-2026-302', '11111111-1111-4111-8111-111111111101', 'Larsen & Toubro Heavy Engg', 'Hazira Manufacturing Complex, GJ', 'BlueDart Freight', 'TRK-MH14-8821', 'Suresh Pawar', 'BD-99210482', 'delivered', 5850.00, 'invoiced', 'INV-CUST-7712')
ON CONFLICT (id) DO NOTHING;

INSERT INTO dispatch_lines (id, dispatch_id, item_id, batch_id, qty, unit_price_usd) VALUES
  ('ffffffff-ffff-4fff-8fff-ffffffffff01', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee01', '55555555-5555-4555-8555-555555555505', '99999999-9999-4999-8999-999999999905', 20, 195.00),
  ('ffffffff-ffff-4fff-8fff-ffffffffff02', 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeee02', '55555555-5555-4555-8555-555555555505', '99999999-9999-4999-8999-999999999905', 30, 195.00)
ON CONFLICT (id) DO NOTHING;
