"""FasalMunafa API — crop profit, risk simulation, Urdu parsing, saved plans.

Run: uvicorn app.main:app --reload --port 8000
Docs: http://localhost:8000/docs
"""

from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import db
from .calc import calculate_plan, parse_urdu_cost_phrase, simulate_risk

@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(
    title="FasalMunafa API",
    description="Pre-season crop profit, break-even and risk planner for Pakistani farmers.",
    version="0.5.0",
    lifespan=lifespan,
)

# Demo-friendly CORS so the GitHub Pages frontend can call the API.
# Restrict origins before any production deployment with user data.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class PlanInput(BaseModel):
    crop: str = "custom"
    acres: float = Field(default=0, ge=0)
    yieldPerAcre: float = Field(default=0, ge=0)
    pricePerMaund: float = Field(default=0, ge=0)
    byProductPerAcre: float = Field(default=0, ge=0)
    costsPerAcre: dict[str, float] = {}
    revenueSharePct: float = Field(default=100, ge=0, le=100)
    costSharePct: float = Field(default=100, ge=0, le=100)
    borrowedAmount: float = Field(default=0, ge=0)
    markupPct: float = Field(default=0, ge=0)


class SimulateRequest(BaseModel):
    plan: PlanInput
    runs: int = Field(default=2000, ge=100, le=20000)
    yieldVolatilityPct: float = Field(default=20, ge=0, le=80)
    priceVolatilityPct: float = Field(default=15, ge=0, le=80)
    seed: int = 42


class ParseRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class SavePlanRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    plan: PlanInput


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "fasal-munafa-api",
        "version": app.version,
        "database": "mongodb" if db.using_mongo() else "sqlite",
    }


@app.post("/api/calculate")
def calculate(plan: PlanInput) -> dict:
    return calculate_plan(plan.model_dump())


@app.post("/api/simulate")
def simulate(request: SimulateRequest) -> dict:
    return simulate_risk(
        request.plan.model_dump(),
        runs=request.runs,
        yield_volatility_pct=request.yieldVolatilityPct,
        price_volatility_pct=request.priceVolatilityPct,
        seed=request.seed,
    )


@app.post("/api/parse-urdu")
def parse_urdu(request: ParseRequest) -> dict:
    return parse_urdu_cost_phrase(request.text)


@app.post("/api/plans", status_code=201)
def save_plan(request: SavePlanRequest) -> dict:
    payload = request.plan.model_dump()
    result = calculate_plan(payload)
    return db.create_plan(request.name, payload.get("crop", "custom"), payload, result["profit"])


@app.get("/api/plans")
def get_plans() -> list[dict]:
    return db.list_plans()


@app.get("/api/plans/{plan_id}")
def get_plan(plan_id: str) -> dict:
    plan = db.get_plan(plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    return plan


@app.delete("/api/plans/{plan_id}", status_code=204)
def delete_plan(plan_id: str) -> None:
    if not db.delete_plan(plan_id):
        raise HTTPException(status_code=404, detail="Plan not found")
