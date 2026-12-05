# SupplySphere Architecture & Diagrams (Assessment 09 & Submission Package)

## 1. System Architecture (Vercel Serverless + Supabase)

```mermaid
flowchart LR
  Browser["Role-Based Next.js UI (6 Roles)"] -->|"HTTPS + HTTP-Only JWT Cookie"| NextApi["Next.js App Router API (/api/*)"]
  Browser -->|"HTTPS /api/py/*"| PyApi["Vercel Python FastAPI (/api/py/index.py)"]
  NextApi -->|"TLS + Parameterized SQL / RPCs"| Supa["Supabase PostgreSQL (22 Tables + RLS)"]
  NextApi -->|"Fallback / Direct HTTP"| PyApi
```

## 2. Role Hierarchy & Scope Boundaries (Assessment 04)

| Tier | Role | Scope | Approval Limit | Primary Workspace |
| --- | --- | --- | --- | --- |
| Tier 1 | `finance_officer` | All plants | \$500,000 | Billing, High-Value PO Approvals, Audit |
| Tier 2 | `procurement_officer` | All plants | \$25,000 | Suppliers, POs, CSV/EDI, MRP |
| Tier 2 | `production_planner` | Assigned plant (`WH-PUNE-01`) | \$10,000 | BOMs, Work Orders, Reservations, MRP |
| Tier 3 | `warehouse_operator` | Assigned warehouse (`WH-PUNE-01`) | \$2,500 | Goods Receipts, Bins, Trucks & Dispatch |
| Tier 3 | `quality_inspector` | Assigned plant (`WH-PUNE-01`) | \$0 | Quality Holds, Inspections, Quarantine |
| Tier 4 | `supplier` | Own `supplier_id` only | \$0 | Own POs & Invoice Submission |

## 3. Core Database Entity-Relationship Diagram

```mermaid
erDiagram
  WAREHOUSES ||--o{ BINS : contains
  WAREHOUSES ||--o{ BATCHES : stores
  SUPPLIERS ||--o{ PURCHASE_ORDERS : fulfills
  PURCHASE_ORDERS ||--|{ PURCHASE_ORDER_LINES : has
  PURCHASE_ORDERS ||--o{ GOODS_RECEIPTS : receives
  ITEMS ||--o{ BATCHES : tracked_in
  ITEMS ||--o{ BOM_HEADERS : produces
  BOM_HEADERS ||--|{ BOM_LINES : requires
  WORK_ORDERS ||--o{ MATERIAL_RESERVATIONS : locks
  BATCHES ||--o{ QUALITY_INSPECTIONS : verified_by
  DISPATCHES ||--|{ DISPATCH_LINES : ships
  USERS ||--o{ AUDIT_LOGS : records
```

## 4. Production & Concurrency Data Flow (Capstone Challenge)

```mermaid
sequenceDiagram
  participant P as Production Planner
  participant API as Next.js API
  participant DB as PostgreSQL (rpc_reserve_work_order)
  P->>API: PATCH /api/work-orders/{id} { action: "reserve" }
  API->>DB: BEGIN + SELECT work_order FOR UPDATE
  DB->>DB: Lock passed batches FIFO (FOR UPDATE)
  alt Available >= Required
    DB->>DB: Increment batches.reserved_qty + insert material_reservations
    DB-->>API: 200 OK { status: "released" }
  else Available < Required
    DB-->>API: ROLLBACK + RAISE INSUFFICIENT_STOCK
    API-->>P: 409 Conflict (Zero over-allocation)
  end
```
