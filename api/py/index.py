from __future__ import annotations

from datetime import datetime, timezone
from typing import List, Optional
from fastapi import FastAPI
from pydantic import BaseModel, Field

app = FastAPI(
    title="SupplySphere MRP & Operations Analytics",
    version="1.0.0",
    docs_url="/api/py/docs",
    openapi_url="/api/py/openapi.json",
)


class BomComponentInput(BaseModel):
    sku: str
    name: str
    qty_per_unit: float = Field(gt=0)
    scrap_factor_pct: float = Field(default=0, ge=0, le=50)
    on_hand_qty: float = Field(ge=0)
    reserved_qty: float = Field(ge=0)
    on_order_qty: float = Field(default=0, ge=0)
    reorder_point: float = Field(ge=0)
    safety_stock: float = Field(ge=0)
    lead_time_days: int = Field(ge=1)
    unit_cost_usd: float = Field(ge=0)


class MrpPlanRequest(BaseModel):
    finished_sku: str
    target_qty: float = Field(gt=0)
    daily_capacity_units: float = Field(default=25, gt=0)
    horizon_days: int = Field(default=14, ge=1, le=90)
    historical_daily_demand: List[float] = Field(default_factory=lambda: [12, 14, 15, 13, 16, 15, 14])
    components: List[BomComponentInput]


class ShortageItem(BaseModel):
    sku: str
    name: str
    gross_requirement: float
    available_unreserved: float
    on_order_qty: float
    net_shortage: float
    recommended_order_qty: float
    estimated_order_cost_usd: float
    below_reorder_point: bool
    lead_time_days: int


class MrpPlanResponse(BaseModel):
    finished_sku: str
    target_qty: float
    forecast_daily_demand: float
    forecast_horizon_demand: float
    capacity_days_required: float
    capacity_feasible: bool
    shortages: List[ShortageItem]
    total_procurement_cost_usd: float
    assumptions: List[str]
    generated_at: str


class SupplierMetricInput(BaseModel):
    code: str
    name: str
    on_time_rate: float = Field(ge=0, le=100)
    defect_rate: float = Field(ge=0, le=100)
    lead_time_days: int = Field(ge=1)


class BatchAgingInput(BaseModel):
    batch_number: str
    sku: str
    on_hand_qty: float = Field(ge=0)
    unit_cost_usd: float = Field(ge=0)
    age_days: int = Field(ge=0)
    quality_status: str


class WorkOrderMetricInput(BaseModel):
    wo_number: str
    target_qty: float = Field(ge=0)
    produced_qty: float = Field(ge=0)
    scrap_qty: float = Field(ge=0)
    status: str


class OperationsAnalyticsRequest(BaseModel):
    suppliers: List[SupplierMetricInput]
    batches: List[BatchAgingInput]
    work_orders: List[WorkOrderMetricInput]
    total_dispatches: int = Field(ge=0)
    delivered_dispatches: int = Field(ge=0)
    planned_shift_hours: float = Field(default=160.0, gt=0)
    unplanned_downtime_hours: float = Field(default=6.5, ge=0)


@app.get("/api/py/health")
def health():
    return {"ok": True, "service": "supplysphere-mrp-analytics", "runtime": "fastapi"}


@app.post("/api/py/mrp/plan", response_model=MrpPlanResponse)
def compute_mrp_plan(payload: MrpPlanRequest):
    demand_window = payload.historical_daily_demand or [10.0]
    forecast_daily = round(sum(demand_window) / len(demand_window), 2)
    forecast_horizon = round(forecast_daily * payload.horizon_days, 2)
    capacity_days = round(payload.target_qty / payload.daily_capacity_units, 2)
    capacity_feasible = capacity_days <= payload.horizon_days

    shortages: List[ShortageItem] = []
    total_cost = 0.0

    for comp in payload.components:
        gross_req = round(payload.target_qty * comp.qty_per_unit * (1.0 + comp.scrap_factor_pct / 100.0), 3)
        avail = max(0.0, round(comp.on_hand_qty - comp.reserved_qty, 3))
        projected = avail + comp.on_order_qty
        net_shortage = max(0.0, round(gross_req - projected, 3))
        below_rop = avail < comp.reorder_point
        rec_order = 0.0
        if net_shortage > 0 or below_rop:
            rec_order = round(max(net_shortage, max(0.0, comp.reorder_point + comp.safety_stock - projected)), 3)
        cost = round(rec_order * comp.unit_cost_usd, 2)
        total_cost = round(total_cost + cost, 2)

        shortages.append(
            ShortageItem(
                sku=comp.sku,
                name=comp.name,
                gross_requirement=gross_req,
                available_unreserved=avail,
                on_order_qty=comp.on_order_qty,
                net_shortage=net_shortage,
                recommended_order_qty=rec_order,
                estimated_order_cost_usd=cost,
                below_reorder_point=below_rop,
                lead_time_days=comp.lead_time_days,
            )
        )

    return MrpPlanResponse(
        finished_sku=payload.finished_sku,
        target_qty=payload.target_qty,
        forecast_daily_demand=forecast_daily,
        forecast_horizon_demand=forecast_horizon,
        capacity_days_required=capacity_days,
        capacity_feasible=capacity_feasible,
        shortages=shortages,
        total_procurement_cost_usd=total_cost,
        assumptions=[
            f"Simple moving-average baseline across {len(demand_window)} historical days",
            "Available stock excludes active work-order reservations (on_hand - reserved)",
            "Recommended order covers net shortage plus safety stock buffer when below reorder point",
            f"Line capacity modeled at {payload.daily_capacity_units} units/day over {payload.horizon_days} days",
        ],
        generated_at=datetime.now(timezone.utc).isoformat(),
    )


@app.post("/api/py/analytics/operations")
def compute_operations_analytics(payload: OperationsAnalyticsRequest):
    supplier_scores = []
    for s in payload.suppliers:
        composite = round((s.on_time_rate * 0.65) + ((100.0 - s.defect_rate * 5.0) * 0.35), 2)
        tier = "preferred" if composite >= 92 else ("standard" if composite >= 85 else "watch")
        supplier_scores.append(
            {
                "code": s.code,
                "name": s.name,
                "composite_score": composite,
                "on_time_rate": s.on_time_rate,
                "defect_rate": s.defect_rate,
                "lead_time_days": s.lead_time_days,
                "tier": tier,
            }
        )

    aging_buckets = {"0_30_days": 0.0, "31_60_days": 0.0, "61_plus_days": 0.0}
    total_inventory_value = 0.0
    held_value = 0.0
    for b in payload.batches:
        val = round(b.on_hand_qty * b.unit_cost_usd, 2)
        total_inventory_value = round(total_inventory_value + val, 2)
        if b.quality_status == "hold":
            held_value = round(held_value + val, 2)
        if b.age_days <= 30:
            aging_buckets["0_30_days"] = round(aging_buckets["0_30_days"] + val, 2)
        elif b.age_days <= 60:
            aging_buckets["31_60_days"] = round(aging_buckets["31_60_days"] + val, 2)
        else:
            aging_buckets["61_plus_days"] = round(aging_buckets["61_plus_days"] + val, 2)

    total_produced = sum(w.produced_qty for w in payload.work_orders)
    total_scrap = sum(w.scrap_qty for w in payload.work_orders)
    yield_pct = round((total_produced / (total_produced + total_scrap)) * 100.0, 2) if (total_produced + total_scrap) > 0 else 100.0
    fulfillment_pct = round((payload.delivered_dispatches / payload.total_dispatches) * 100.0, 2) if payload.total_dispatches > 0 else 100.0
    uptime_pct = round(((payload.planned_shift_hours - payload.unplanned_downtime_hours) / payload.planned_shift_hours) * 100.0, 2)

    return {
        "supplier_performance": sorted(supplier_scores, key=lambda x: x["composite_score"], reverse=True),
        "inventory_aging_usd": aging_buckets,
        "total_inventory_value_usd": total_inventory_value,
        "quarantined_value_usd": held_value,
        "production_yield_pct": yield_pct,
        "order_fulfillment_pct": fulfillment_pct,
        "equipment_uptime_pct": uptime_pct,
        "unplanned_downtime_hours": payload.unplanned_downtime_hours,
    }
