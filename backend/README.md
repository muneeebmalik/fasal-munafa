# FasalMunafa Backend

FastAPI backend with MongoDB (Atlas) or SQLite storage for FasalMunafa. The frontend works fully without it
(static GitHub Pages demo); the backend adds saved plans and a server-side API
with the same calculation engine.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/health` | Service status |
| POST | `/api/calculate` | Profit, break-even, ROI for a crop plan |
| POST | `/api/simulate` | Monte Carlo risk simulation |
| POST | `/api/parse-urdu` | Parse a Roman-Urdu cost phrase |
| POST | `/api/plans` | Save a plan |
| GET | `/api/plans` | List saved plans |
| GET | `/api/plans/{id}` | Get one plan |
| DELETE | `/api/plans/{id}` | Delete a plan |

Interactive docs at `/docs` when running.

## Run locally

```bash
cd backend
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Test

```bash
pip install -r requirements-dev.txt
pytest
```

## Docker

```bash
docker build -t fasal-munafa-api backend
docker run -p 8000:8000 -v fasal-data:/data fasal-munafa-api
```

## Notes

- Database: set `MONGODB_URI` to a MongoDB Atlas connection string to use
  MongoDB (recommended for deployment, plans persist). Without it, the API
  falls back to SQLite at `FASAL_DB_PATH` (default `backend/fasal.db`).
- CORS defaults to the GitHub Pages frontend + localhost; override with
  `FASAL_CORS_ORIGINS` (comma-separated).
- Saved-plan endpoints require an `X-API-Key` header when `FASAL_API_KEY` is
  set. Set it before deploying with real data: without it, anyone who can
  reach the API can list or delete saved plans.
- Calculation logic in `app/calc.py` mirrors `src/calc.js`. Both engines are
  tested against the same shared cases in `tests/calc-cases.json` (frontend:
  `tests/calc.test.js`, backend: `backend/tests/test_calc_parity.py`), so
  they produce identical headline numbers or a test goes red.
- Abuse guards: `/api/*` is rate-limited per client IP (default 120/min,
  `FASAL_RATE_LIMIT_PER_MIN`, 0 disables for trusted local use), request
  bodies are capped at 64 KB by actual streamed bytes, unknown JSON fields
  are rejected, stored plans are capped at 1,000, and every response sends
  CSP/nosniff/frame/referrer headers. CORS never honours a `*` origin.
- Storage is schema v2 (`schemaVersion` on every plan); v1 SQLite databases
  and legacy Mongo documents are migrated/normalised automatically.
