"""FasalMunafa API — crop profit, risk simulation, Urdu parsing, saved plans.

Run: uvicorn app.main:app --reload --port 8000
Docs: http://localhost:8000/docs
"""

import hmac
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field, field_validator

from . import db
from .calc import COST_FIELDS, calculate_plan, parse_urdu_cost_phrase, simulate_risk

MAX_BODY_BYTES = 64 * 1024  # plans are tiny; anything bigger is abuse or a bug

@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(
    title="FasalMunafa API",
    description="Pre-season crop profit, break-even and risk planner for Pakistani farmers.",
    version="0.7.0",
    lifespan=lifespan,
)

# CORS is restricted to the deployed frontend + local dev by default.
# Override with FASAL_CORS_ORIGINS="https://example.com,https://other.example".
_DEFAULT_ORIGINS = (
    "https://muneeebmalik.github.io,http://localhost:8000,http://127.0.0.1:8000"
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        o.strip()
        for o in os.environ.get("FASAL_CORS_ORIGINS", _DEFAULT_ORIGINS).split(",")
        if o.strip()
    ],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "X-API-Key"],
)


@app.middleware("http")
async def guard_requests(request: Request, call_next):
    """Body-size cap + security headers on every response."""
    length = request.headers.get("content-length")
    if length and length.isdigit() and int(length) > MAX_BODY_BYTES:
        return JSONResponse(status_code=413, content={"detail": "Request body too large"})
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Cache-Control"] = "no-store"
    return response


def require_api_key(x_api_key: str | None = Header(default=None)) -> None:
    """Saved plans are shared storage with no user accounts.

    When FASAL_API_KEY is set in the environment, every /api/plans call must
    send it as X-API-Key (constant-time compare). When it is unset the API
    stays open for local/demo use only — set the key before deploying with
    real data, otherwise anyone can list or delete saved plans.
    """
    expected = os.environ.get("FASAL_API_KEY", "").strip()
    if expected and not hmac.compare_digest(x_api_key or "", expected):
        raise HTTPException(status_code=401, detail="Valid X-API-Key header required")


class PlanInput(BaseModel):
    # Every numeric field is capped: unbounded floats (1e308) previously
    # overflowed to Infinity in responses and stored plans.
    crop: str = Field(default="custom", max_length=40, pattern=r"^[A-Za-z0-9 _-]+$")
    acres: float = Field(default=0, ge=0, le=100_000)
    yieldPerAcre: float = Field(default=0, ge=0, le=100_000)
    pricePerMaund: float = Field(default=0, ge=0, le=10_000_000)
    byProductPerAcre: float = Field(default=0, ge=0, le=100_000_000)
    costsPerAcre: dict[str, float] = {}
    revenueSharePct: float = Field(default=100, ge=0, le=100)
    costSharePct: float = Field(default=100, ge=0, le=100)
    borrowedAmount: float = Field(default=0, ge=0, le=1_000_000_000)
    markupPct: float = Field(default=0, ge=0, le=500)

    @field_validator("costsPerAcre")
    @classmethod
    def _known_costs_only(cls, value: dict[str, float]) -> dict[str, float]:
        unknown = set(value) - set(COST_FIELDS)
        if unknown:
            raise ValueError(f"Unknown cost fields: {', '.join(sorted(unknown))}")
        for key, amount in value.items():
            if not (0 <= amount <= 100_000_000):
                raise ValueError(f"Cost '{key}' must be between 0 and 100000000")
        return value


class SimulateRequest(BaseModel):
    plan: PlanInput
    runs: int = Field(default=2000, ge=100, le=20000)
    yieldVolatilityPct: float = Field(default=20, ge=0, le=80)
    priceVolatilityPct: float = Field(default=15, ge=0, le=80)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)


class ParseRequest(BaseModel):
    text: str = Field(min_length=1, max_length=500)


class SavePlanRequest(BaseModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def _name_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name must not be blank")
        return value
    plan: PlanInput


@app.get("/health")
def health() -> dict:
    return {
        "status": "ok",
        "service": "fasal-munafa-api",
        "version": app.version,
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


@app.post("/api/plans", status_code=201, dependencies=[Depends(require_api_key)])
def save_plan(request: SavePlanRequest) -> dict:
    payload = request.plan.model_dump()
    result = calculate_plan(payload)
    return db.create_plan(request.name, payload.get("crop", "custom"), payload, result["profit"])


@app.get("/api/plans", dependencies=[Depends(require_api_key)])
def get_plans() -> list[dict]:
    return db.list_plans()


@app.get("/api/plans/{plan_id}", dependencies=[Depends(require_api_key)])
def get_plan(plan_id: str) -> dict:
    plan = db.get_plan(plan_id)
    if not plan:
        raise HTTPException(status_code=404, detail="Plan not found")
    return plan


@app.delete("/api/plans/{plan_id}", status_code=204, dependencies=[Depends(require_api_key)])
def delete_plan(plan_id: str) -> None:
    if not db.delete_plan(plan_id):
        raise HTTPException(status_code=404, detail="Plan not found")
