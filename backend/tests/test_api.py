import os
import tempfile

os.environ["FASAL_DB_PATH"] = os.path.join(tempfile.mkdtemp(), "test.db")

from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

client = TestClient(app)

WHEAT = {
    "crop": "wheat",
    "acres": 5,
    "yieldPerAcre": 40,
    "pricePerMaund": 3500,
    "costsPerAcre": {
        "seed": 5400, "fertiliser": 27000, "pesticide": 4000,
        "irrigation": 6200, "labour": 8000, "machinery": 6000,
        "landRent": 0, "other": 0,
    },
}


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_calculate_matches_frontend():
    response = client.post("/api/calculate", json=WHEAT)
    assert response.status_code == 200
    data = response.json()
    assert data["profit"] == 417000
    assert round(data["breakEvenPricePerMaund"]) == 1415


def test_calculate_batai_and_udhaar():
    plan = {**WHEAT, "revenueSharePct": 50, "costSharePct": 50,
            "borrowedAmount": 100000, "markupPct": 10}
    data = client.post("/api/calculate", json=plan).json()
    assert data["farmerRevenue"] == 350000
    assert data["financeCost"] == 10000


def test_simulate_is_reproducible():
    payload = {"plan": WHEAT, "runs": 500, "seed": 7}
    a = client.post("/api/simulate", json=payload).json()
    b = client.post("/api/simulate", json=payload).json()
    assert a["medianProfit"] == b["medianProfit"]
    assert a["p10Profit"] <= a["medianProfit"] <= a["p90Profit"]


def test_parse_urdu():
    data = client.post("/api/parse-urdu", json={"text": "khaad par paanch hazaar lagay"}).json()
    assert data["amount"] == 5000
    assert data["category"] == "fertiliser"


def test_plans_crud():
    created = client.post("/api/plans", json={"name": "Wheat Rabi", "plan": WHEAT})
    assert created.status_code == 201
    plan = created.json()
    assert plan["profit"] == 417000

    listed = client.get("/api/plans").json()
    assert any(p["id"] == plan["id"] for p in listed)

    fetched = client.get(f"/api/plans/{plan['id']}").json()
    assert fetched["name"] == "Wheat Rabi"

    assert client.delete(f"/api/plans/{plan['id']}").status_code == 204
    assert client.get(f"/api/plans/{plan['id']}").status_code == 404


def test_validation_rejects_negative_acres():
    response = client.post("/api/calculate", json={**WHEAT, "acres": -1})
    assert response.status_code == 422


def test_payload_caps_reject_overflow_values():
    assert client.post("/api/calculate", json={**WHEAT, "acres": 10**12}).status_code == 422
    assert client.post("/api/calculate", json={**WHEAT, "markupPct": 9999}).status_code == 422
    bad_costs = {**WHEAT, "costsPerAcre": {"seed": -5}}
    assert client.post("/api/calculate", json=bad_costs).status_code == 422
    unknown = {**WHEAT, "costsPerAcre": {"gold": 100}}
    assert client.post("/api/calculate", json=unknown).status_code == 422


def test_security_headers_and_body_cap():
    response = client.get("/health")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    big = client.post("/api/parse-urdu", content=b'{"text": "' + b"x" * 70000 + b'"}',
                      headers={"Content-Type": "application/json"})
    assert big.status_code == 413


def test_cors_rejects_unknown_origin():
    response = client.options(
        "/api/calculate",
        headers={"Origin": "https://evil.example",
                 "Access-Control-Request-Method": "POST"},
    )
    assert response.headers.get("access-control-allow-origin") != "https://evil.example"


def test_api_key_required_when_configured(monkeypatch):
    monkeypatch.setenv("FASAL_API_KEY", "test-secret-key")
    assert client.get("/api/plans").status_code == 401
    assert client.get("/api/plans", headers={"X-API-Key": "wrong"}).status_code == 401
    ok = client.get("/api/plans", headers={"X-API-Key": "test-secret-key"})
    assert ok.status_code == 200


def test_unknown_fields_and_html_names_rejected():
    assert client.post("/api/calculate", json={**WHEAT, "admin": True}).status_code == 422
    bad_name = client.post(
        "/api/plans", json={"name": "<script>alert(1)</script>", "plan": WHEAT}
    )
    assert bad_name.status_code == 422


def test_csp_header_and_schema_version():
    response = client.get("/health")
    assert "default-src 'none'" in response.headers["content-security-policy"]
    created = client.post("/api/plans", json={"name": "Schema v2", "plan": WHEAT})
    assert created.status_code == 201
    assert created.json()["schemaVersion"] == 2
    client.delete(f"/api/plans/{created.json()['id']}")


def test_chunked_body_without_content_length_is_capped():
    def chunks():
        yield b'{"text": "'
        yield b"x" * 70000
        yield b'"}'

    response = client.post(
        "/api/parse-urdu", content=chunks(),
        headers={"Content-Type": "application/json"},
    )
    assert response.status_code == 413


def test_rate_limit_returns_429_with_retry_after(monkeypatch):
    monkeypatch.setenv("FASAL_RATE_LIMIT_PER_MIN", "3")
    # Earlier tests already used this route, so a 429 must appear within a
    # few calls once the limit drops to 3/min.
    statuses = [
        client.post("/api/parse-urdu", json={"text": "khaad paanch hazaar"}).status_code
        for _ in range(6)
    ]
    assert 429 in statuses
    limited = client.post("/api/parse-urdu", json={"text": "khaad paanch hazaar"})
    assert limited.status_code == 429
    assert int(limited.headers["retry-after"]) >= 1
