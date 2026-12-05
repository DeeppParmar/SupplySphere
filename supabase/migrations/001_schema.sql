-- SupplySphere PostgreSQL Schema (22 core tables, gen_random_uuid() is built-in in PG 13+)

CREATE TABLE IF NOT EXISTS warehouses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  plant_code text NOT NULL,
  location text NOT NULL,
  capacity_units numeric NOT NULL DEFAULT 10000,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text UNIQUE NOT NULL,
  name text NOT NULL,
  contact_name text NOT NULL,
  contact_email text NOT NULL,
  phone text NOT NULL DEFAULT '',
  country text NOT NULL DEFAULT 'India',
  lead_time_days integer NOT NULL DEFAULT 7,
  reliability_score numeric NOT NULL DEFAULT 95.00,
  on_time_rate numeric NOT NULL DEFAULT 94.00,
  defect_rate numeric NOT NULL DEFAULT 1.20,
  status text NOT NULL DEFAULT 'active',
  api_webhook_secret text NOT NULL DEFAULT 'sup_secret_demo',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  password_hash text NOT NULL,
  full_name text NOT NULL,
  role text NOT NULL CHECK (role IN ('procurement_officer','supplier','warehouse_operator','production_planner','quality_inspector','finance_officer')),
  department text NOT NULL DEFAULT 'Operations',
  warehouse_id uuid REFERENCES warehouses(id),
  supplier_id uuid REFERENCES suppliers(id),
  approval_limit_usd numeric NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  refresh_token_hash text NOT NULL,
  revoked_at timestamptz,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  code text NOT NULL,
  zone text NOT NULL,
  bin_type text NOT NULL,
  capacity_units numeric NOT NULL DEFAULT 2500,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(warehouse_id, code)
);

CREATE TABLE IF NOT EXISTS items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sku text UNIQUE NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  base_uom text NOT NULL DEFAULT 'pcs',
  reorder_point numeric NOT NULL DEFAULT 50,
  safety_stock numeric NOT NULL DEFAULT 25,
  unit_cost_usd numeric NOT NULL DEFAULT 10.00,
  lead_time_days integer NOT NULL DEFAULT 5,
  barcode text UNIQUE NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS unit_conversions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES items(id),
  from_uom text NOT NULL,
  to_uom text NOT NULL,
  factor numeric NOT NULL CHECK (factor > 0),
  UNIQUE(item_id, from_uom, to_uom)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number text UNIQUE NOT NULL,
  supplier_id uuid NOT NULL REFERENCES suppliers(id),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  created_by uuid NOT NULL REFERENCES users(id),
  approved_by uuid REFERENCES users(id),
  status text NOT NULL DEFAULT 'draft',
  total_amount_usd numeric NOT NULL DEFAULT 0,
  currency text NOT NULL DEFAULT 'USD',
  expected_date date,
  notes text NOT NULL DEFAULT '',
  billing_status text NOT NULL DEFAULT 'unbilled',
  invoice_number text,
  paid_at timestamptz,
  payment_reference text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS purchase_order_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  po_id uuid NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES items(id),
  ordered_qty numeric NOT NULL CHECK (ordered_qty > 0),
  uom text NOT NULL,
  base_qty numeric NOT NULL CHECK (base_qty > 0),
  received_qty numeric NOT NULL DEFAULT 0,
  unit_price_usd numeric NOT NULL CHECK (unit_price_usd >= 0),
  line_total_usd numeric NOT NULL CHECK (line_total_usd >= 0)
);

CREATE TABLE IF NOT EXISTS goods_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_number text UNIQUE NOT NULL,
  po_id uuid NOT NULL REFERENCES purchase_orders(id),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  received_by uuid NOT NULL REFERENCES users(id),
  idempotency_key text UNIQUE,
  notes text NOT NULL DEFAULT '',
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS goods_receipt_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL REFERENCES goods_receipts(id) ON DELETE CASCADE,
  po_line_id uuid NOT NULL REFERENCES purchase_order_lines(id),
  item_id uuid NOT NULL REFERENCES items(id),
  bin_id uuid NOT NULL REFERENCES bins(id),
  batch_number text NOT NULL,
  received_qty numeric NOT NULL CHECK (received_qty > 0),
  uom text NOT NULL,
  base_qty numeric NOT NULL CHECK (base_qty > 0)
);

CREATE TABLE IF NOT EXISTS batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_number text UNIQUE NOT NULL,
  item_id uuid NOT NULL REFERENCES items(id),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  bin_id uuid REFERENCES bins(id),
  source_type text NOT NULL,
  source_id uuid,
  initial_qty numeric NOT NULL CHECK (initial_qty >= 0),
  on_hand_qty numeric NOT NULL CHECK (on_hand_qty >= 0),
  reserved_qty numeric NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0 AND reserved_qty <= on_hand_qty),
  quality_status text NOT NULL DEFAULT 'pending' CHECK (quality_status IN ('pending','passed','hold','failed')),
  manufactured_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS stock_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id uuid NOT NULL REFERENCES items(id),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  bin_id uuid REFERENCES bins(id),
  batch_id uuid REFERENCES batches(id),
  movement_type text NOT NULL,
  qty_delta numeric NOT NULL,
  reference_type text NOT NULL,
  reference_id uuid,
  reason text NOT NULL DEFAULT '',
  performed_by uuid NOT NULL REFERENCES users(id),
  idempotency_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bom_headers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  finished_item_id uuid NOT NULL REFERENCES items(id),
  version text NOT NULL,
  name text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  yield_qty numeric NOT NULL DEFAULT 1 CHECK (yield_qty > 0),
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(finished_item_id, version)
);

CREATE TABLE IF NOT EXISTS bom_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bom_id uuid NOT NULL REFERENCES bom_headers(id) ON DELETE CASCADE,
  component_item_id uuid NOT NULL REFERENCES items(id),
  qty_per_unit numeric NOT NULL CHECK (qty_per_unit > 0),
  uom text NOT NULL,
  scrap_factor_pct numeric NOT NULL DEFAULT 0 CHECK (scrap_factor_pct >= 0)
);

CREATE TABLE IF NOT EXISTS work_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  wo_number text UNIQUE NOT NULL,
  bom_id uuid NOT NULL REFERENCES bom_headers(id),
  finished_item_id uuid NOT NULL REFERENCES items(id),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  target_qty numeric NOT NULL CHECK (target_qty > 0),
  produced_qty numeric NOT NULL DEFAULT 0,
  scrap_qty numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'draft',
  priority text NOT NULL DEFAULT 'normal',
  scheduled_start date,
  scheduled_end date,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS material_reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_order_id uuid NOT NULL REFERENCES work_orders(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES items(id),
  batch_id uuid NOT NULL REFERENCES batches(id),
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  reserved_qty numeric NOT NULL CHECK (reserved_qty > 0),
  issued_qty numeric NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS quality_inspections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_number text UNIQUE NOT NULL,
  target_type text NOT NULL,
  batch_id uuid NOT NULL REFERENCES batches(id),
  reference_id uuid,
  inspector_id uuid REFERENCES users(id),
  result text NOT NULL DEFAULT 'pending' CHECK (result IN ('pending','passed','hold','failed')),
  defect_code text NOT NULL DEFAULT '',
  defect_qty numeric NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '',
  inspected_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dispatches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dispatch_number text UNIQUE NOT NULL,
  warehouse_id uuid NOT NULL REFERENCES warehouses(id),
  customer_name text NOT NULL,
  destination_address text NOT NULL,
  carrier text NOT NULL DEFAULT '',
  truck_id text NOT NULL DEFAULT '',
  driver_name text NOT NULL DEFAULT '',
  tracking_number text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft',
  total_value_usd numeric NOT NULL DEFAULT 0,
  billing_status text NOT NULL DEFAULT 'unbilled',
  invoice_number text,
  dispatched_by uuid REFERENCES users(id),
  dispatched_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dispatch_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dispatch_id uuid NOT NULL REFERENCES dispatches(id) ON DELETE CASCADE,
  item_id uuid NOT NULL REFERENCES items(id),
  batch_id uuid NOT NULL REFERENCES batches(id),
  qty numeric NOT NULL CHECK (qty > 0),
  unit_price_usd numeric NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid REFERENCES users(id),
  actor_role text NOT NULL,
  action text NOT NULL,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  before_state jsonb,
  after_state jsonb,
  reason text NOT NULL DEFAULT '',
  request_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS integration_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  idempotency_key text UNIQUE,
  payload jsonb NOT NULL,
  status text NOT NULL DEFAULT 'processed',
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes for measured query patterns
CREATE INDEX IF NOT EXISTS idx_audit_logs_entity ON audit_logs(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_batches_item_wh_status ON batches(item_id, warehouse_id, quality_status);
CREATE INDEX IF NOT EXISTS idx_dispatches_status ON dispatches(status);
CREATE INDEX IF NOT EXISTS idx_reservations_wo ON material_reservations(work_order_id);
CREATE INDEX IF NOT EXISTS idx_po_supplier_status ON purchase_orders(supplier_id, status);
CREATE INDEX IF NOT EXISTS idx_inspections_batch_result ON quality_inspections(batch_id, result);
CREATE INDEX IF NOT EXISTS idx_stock_ledger_item_created ON stock_ledger(item_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_wo_status_wh ON work_orders(status, warehouse_id);
