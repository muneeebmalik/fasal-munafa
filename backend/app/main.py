"""FasalMunafa API — crop profit, risk simulation, Urdu parsing, saved plans.

Run: uvicorn app.main:app --reload --port 8000
Docs: http://localhost:8000/docs
"""

import hmac
import json
import math
import os
import time
from collections import deque
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator

from . import db
from .calc import COST_FIELDS, calculate_plan, parse_urdu_cost_phrase, simulate_risk

MAX_BODY_BYTES = 64 * 1024  # plans are tiny; anything bigger is abuse or a bug
MAX_PLANS = 1000  # storage-exhaustion guard for shared plan storage

@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(
    title="FasalMunafa API",
    description="Pre-season crop profit, break-even and risk planner for Pakistani farmers.",
    version="0.8.0",
    lifespan=lifespan,
)

# CORS is restricted to the deployed frontend + local dev by default.
# Override with FASAL_CORS_ORIGINS="https://example.com,https://other.example".
_DEFAULT_ORIGINS = (
    "https://muneeebmalik.github.io,http://localhost:8000,http://127.0.0.1:8000"
)
app.add_middleware(
    CORSMiddleware,
    # A literal "*" is dropped, never honoured: this API must not be
    # silently re-opened to every origin by a config typo.
    allow_origins=[
        o.strip()
        for o in os.environ.get("FASAL_CORS_ORIGINS", _DEFAULT_ORIGINS).split(",")
        if o.strip() and o.strip() != "*"
    ],
    allow_methods=["GET", "POST", "DELETE"],
    allow_headers=["Content-Type", "X-API-Key"],
)


class GuardMiddleware:
    """Pure-ASGI guard: rate limit, streamed body cap, security headers.

    - Rate limit: sliding 60s window per client IP + route group on /api/*
      (default 120/min, override FASAL_RATE_LIMIT_PER_MIN; 0 disables for
      trusted local use). X-Forwarded-For is deliberately NOT trusted —
      behind a proxy, limit at the proxy as well.
    - Body cap counts actual streamed bytes, so chunked bodies without a
      Content-Length header cannot bypass it (the old header check could).
    - Security headers on every response, including errors and 429/413.
    """

    def __init__(self, app):
        self.app = app
        self.buckets: dict[tuple[str, str], deque] = {}

    @staticmethod
    def _limit() -> int:
        try:
            return int(os.environ.get("FASAL_RATE_LIMIT_PER_MIN", "120"))
        except ValueError:
            return 120

    def _rate_limited(self, client: str, group: str) -> int | None:
        limit = self._limit()
        if limit <= 0:
            return None
        now = time.monotonic()
        if len(self.buckets) > 10000:  # bound memory under IP churn
            self.buckets = {
                k: v for k, v in self.buckets.items() if v and now - v[-1] < 60
            }
        bucket = self.buckets.setdefault((client, group), deque())
        while bucket and now - bucket[0] >= 60:
            bucket.popleft()
        if len(bucket) >= limit:
            return max(1, math.ceil(60 - (now - bucket[0])))
        bucket.append(now)
        return None

    async def _reject(self, send, status: int, detail: str, extra=None):
        body = json.dumps({"detail": detail}).encode()
        headers = [
            (b"content-type", b"application/json"),
            (b"content-length", str(len(body)).encode()),
        ] + (extra or [])
        await send({"type": "http.response.start", "status": status, "headers": headers})
        await send({"type": "http.response.body", "body": body})

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return
        path = scope.get("path", "")
        method = scope.get("method", "GET")

        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                headers = list(message.get("headers", []))
                present = {k.lower() for k, _ in headers}
                docs = path.startswith(("/docs", "/redoc")) or path == "/openapi.json"
                csp = (
                    "default-src 'self'; script-src 'self' https://cdn.jsdelivr.net "
                    "'unsafe-inline'; style-src 'self' https://cdn.jsdelivr.net "
                    "'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'"
                    if docs
                    else "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
                )
                for name, value in (
                    (b"x-content-type-options", b"nosniff"),
                    (b"x-frame-options", b"DENY"),
                    (b"referrer-policy", b"strict-origin-when-cross-origin"),
                    (b"cache-control", b"no-store"),
                    (b"content-security-policy", csp.encode()),
                ):
                    if name not in present:
                        headers.append((name, value))
                message = {**message, "headers": headers}
            await send(message)

        if path.startswith("/api/") and method != "OPTIONS":
            client = (scope.get("client") or ("unknown",))[0]
            group = "/api/plans" if path.startswith("/api/plans") else path
            retry_after = self._rate_limited(str(client), group)
            if retry_after is not None:
                await self._reject(
                    send_with_headers, 429,
                    "Too many requests. Please wait and try again.",
                    [(b"retry-after", str(retry_after).encode())],
                )
                return

        if method in ("POST", "PUT", "PATCH"):
            body = b""
            while True:
                message = await receive()
                if message["type"] == "http.disconnect":
                    return
                body += message.get("body", b"")
                if len(body) > MAX_BODY_BYTES:
                    await self._reject(send_with_headers, 413, "Request body too large")
                    return
                if not message.get("more_body"):
                    break
            replayed = False

            async def replay_receive():
                nonlocal replayed
                if not replayed:
                    replayed = True
                    return {"type": "http.request", "body": body, "more_body": False}
                return await receive()

            await self.app(scope, replay_receive, send_with_headers)
            return

        await self.app(scope, receive, send_with_headers)


app.add_middleware(GuardMiddleware)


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


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")  # unknown fields are rejected, not ignored


class PlanInput(StrictModel):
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


class SimulateRequest(StrictModel):
    plan: PlanInput
    runs: int = Field(default=2000, ge=100, le=20000)
    yieldVolatilityPct: float = Field(default=20, ge=0, le=80)
    priceVolatilityPct: float = Field(default=15, ge=0, le=80)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)


class ParseRequest(StrictModel):
    text: str = Field(min_length=1, max_length=500)


class SavePlanRequest(StrictModel):
    name: str = Field(min_length=1, max_length=120)

    @field_validator("name")
    @classmethod
    def _name_not_blank(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Name must not be blank")
        if any(c in value for c in "<>") or any(ord(c) < 32 for c in value):
            raise ValueError("Name must not contain <, > or control characters")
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
    if db.count_plans() >= MAX_PLANS:
        raise HTTPException(status_code=409, detail="Saved-plan storage is full")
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
