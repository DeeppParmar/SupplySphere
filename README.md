# SupplySphere — Procurement, Warehouse, Production & Quality Platform

SupplySphere is a role-scoped manufacturing operations platform built with **Next.js App Router (TypeScript)**, **Python FastAPI (Serverless MRP & Analytics)**, and **Supabase PostgreSQL**.

## Architecture & Vercel Serverless Setup

1. **Frontend & Core API**: Next.js 15 App Router (`src/app/`) with TanStack Query, Zod validation, and HTTP-only HMAC-SHA256 session cookies (`sessions` table revocation).
2. **Python MRP & Analytics**: FastAPI (`api/py/index.py`) deployed as a Vercel Python Serverless Function via `vercel.json` (`/api/py/*`).
3. **Database**: Supabase PostgreSQL (`supabase/migrations/001_schema.sql`, `002_seed.sql`, `003_rpcs_and_rls.sql`) with Row-Level Security enabled on all 22 tables and atomic `PL/pgSQL` RPCs (`FOR UPDATE` row locking).

### Vercel Environment Variables
Set these in **Vercel Project Settings -> Environment Variables**:
- `NEXT_PUBLIC_SUPABASE_URL` = `https://vrmridnndsvwzkpgmrjq.supabase.co`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` = `<your-supabase-anon-key>`
- `DATABASE_URL` = `<your-supabase-postgres-connection-string>`
- `AUTH_SECRET` = `<random-32-byte-hex-secret>`

## Local Development & Testing

```bash
npm install
npm run typecheck
npm test
npm run build
npm run start
```

> Local zero-config mode: when `DATABASE_URL` is not set, `src/lib/db.ts` automatically boots embedded PostgreSQL (`@electric-sql/pglite`) and applies all migrations and seed data.

### Python FastAPI Tests
```bash
pip install -r api/py/requirements.txt
pytest services/analytics-py/tests -v
```

### Docker Compose Stack
```bash
docker compose up --build
```

## Role Credentials (Demo Password: `SupplySphere@2026`)
- `finance@supplysphere.io` — Finance Officer (Tier 1, \$500,000 limit, Billing & High-Value Approvals)
- `procurement@supplysphere.io` — Procurement Officer (Tier 2, \$25,000 limit)
- `planner@supplysphere.io` — Production Planner (Tier 2, `WH-PUNE-01`)
- `warehouse@supplysphere.io` — Warehouse Operator (Tier 3, `WH-PUNE-01`)
- `quality@supplysphere.io` — Quality Inspector (Tier 3, `WH-PUNE-01`)
- `supplier@bharatmetals.io` — Supplier Portal (Tier 4, Bharat Precision Metals only)

## Documentation
- [Architecture, ER & Sequence Diagrams](docs/ARCHITECTURE.md)
- [OpenAPI 3.0 Spec](docs/openapi.yaml)
- [Postman Collection](docs/SupplySphere.postman_collection.json)
- [Domain Governance](docs/DOMAIN_GOVERNANCE.md)
