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
- CORS is open for the demo frontend; restrict origins and add authentication
  before storing real user data in production.
- Calculation logic in `app/calc.py` mirrors `src/calc.js`; tests assert both
  produce identical headline numbers.
