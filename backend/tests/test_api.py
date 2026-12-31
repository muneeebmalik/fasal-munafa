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
