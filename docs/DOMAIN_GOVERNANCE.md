# Domain Governance & Migration Discipline (Assessment 10)

## 1. Domain Ownership
- **Database & Stock Ledger (`supabase/migrations/`, `src/app/api/inventory/`)**: Requires 2-reviewer sign-off (`CODEOWNERS`) for any schema, RLS, or stock ledger mutation change.
- **Procurement & Billing (`src/app/api/purchase-orders/`)**: Enforces server-side approval limits (`$25,000` Procurement Officer, `$500,000` Finance Officer).
- **Production & MRP (`src/app/api/work-orders/`, `api/py/`)**: Owns BOM version immutability and atomic `FOR UPDATE` reservation RPCs.

## 2. Branch Protection Policy (`main`)
- Require pull request with at least 1 approving review from domain `CODEOWNERS`.
- Require passing CI status checks (`typecheck-and-unit`, `python-mrp-tests`, `build-verify`).
- Block force-pushes and direct pushes to `main`.

## 3. Migration Sequencing & Release Tags
- Migrations are strictly numbered (`001_schema.sql`, `002_seed.sql`, `003_rpcs_and_rls.sql`, `004_...`) and forward-only.
- Production releases are tagged using semantic versioning (`v1.0.0`, `v1.1.0`) after staging verification.
