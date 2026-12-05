import sys
from pathlib import Path
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "api" / "py"))

from index import app  # noqa: E402

client = TestClient(app)


def test_health():
    res = client.get("/api/py/health")
    assert res.status_code == 200
    assert res.json()["ok"] is True


def test_mrp_plan_shortage_and_capacity():
    res = client.post(
        "/api/py/mrp/plan",
        json={
            "finished_sku": "FG-VALVE-100",
            "target_qty": 100,
            "daily_capacity_units": 20,
            "horizon_days": 14,
            "historical_daily_demand": [10, 12, 14],
            "components": [
                {
                    "sku": "RM-SS316-BAR",
                    "name": "SS316 Bar",
                    "qty_per_unit": 2.5,
                    "scrap_factor_pct": 0,
                    "on_hand_qty": 200,
                    "reserved_qty": 50,
                    "on_order_qty": 0,
                    "reorder_point": 250,
                    "safety_stock": 100,
                    "lead_time_days": 5,
                    "unit_cost_usd": 14.5,
                }
            ],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["capacity_days_required"] == 5.0
    assert body["capacity_feasible"] is True
    assert body["shortages"][0]["net_shortage"] == 100.0
    assert body["shortages"][0]["recommended_order_qty"] == 200.0


def test_mrp_plan_invalid_qty_rejected():
    res = client.post(
        "/api/py/mrp/plan",
        json={"finished_sku": "FG-VALVE-100", "target_qty": -5, "components": []},
    )
    assert res.status_code == 422


def test_operations_analytics():
    res = client.post(
        "/api/py/analytics/operations",
        json={
            "suppliers": [
                {"code": "SUP-001", "name": "Bharat", "on_time_rate": 96, "defect_rate": 1, "lead_time_days": 5}
            ],
            "batches": [
                {"batch_number": "B1", "sku": "RM-1", "on_hand_qty": 10, "unit_cost_usd": 20, "age_days": 15, "quality_status": "passed"}
            ],
            "work_orders": [
                {"wo_number": "WO-1", "target_qty": 20, "produced_qty": 19, "scrap_qty": 1, "status": "completed"}
            ],
            "total_dispatches": 4,
            "delivered_dispatches": 3,
        },
    )
    assert res.status_code == 200
    data = res.json()
    assert data["production_yield_pct"] == 95.0
    assert data["order_fulfillment_pct"] == 75.0
    assert data["total_inventory_value_usd"] == 200.0
