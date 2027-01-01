"""Storage for saved crop plans.

Uses MongoDB when MONGODB_URI is set (e.g. MongoDB Atlas free tier),
otherwise falls back to a local SQLite file for development and tests.
"""

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(os.environ.get("FASAL_DB_PATH", Path(__file__).parent.parent / "fasal.db"))
MONGODB_URI = os.environ.get("MONGODB_URI", "").strip()

SCHEMA_VERSION = 2
_mongo_collection = None


def _mongo():
    global _mongo_collection
    if _mongo_collection is None:
        from pymongo import MongoClient

        client = MongoClient(MONGODB_URI, serverSelectionTimeoutMS=5000)
        _mongo_collection = client.get_default_database("fasal_munafa")["plans"]
    return _mongo_collection


def using_mongo() -> bool:
    return bool(MONGODB_URI)


# ---------- SQLite ----------

def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS plans (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            crop TEXT NOT NULL DEFAULT 'custom',
            payload TEXT NOT NULL,
            profit REAL,
            created_at TEXT NOT NULL,
            schema_version INTEGER NOT NULL DEFAULT 2
        )
        """
    )
    # v1 -> v2 migration for databases created before schema_version existed.
    columns = {row[1] for row in conn.execute("PRAGMA table_info(plans)")}
    if "schema_version" not in columns:
        conn.execute(
            "ALTER TABLE plans ADD COLUMN schema_version INTEGER NOT NULL DEFAULT 1"
        )
    conn.execute("CREATE INDEX IF NOT EXISTS idx_plans_created_at ON plans(created_at)")
    conn.execute(f"PRAGMA user_version={SCHEMA_VERSION}")
    return conn


def _sqlite_row(row: sqlite3.Row) -> dict:
    try:
        payload = json.loads(row["payload"])
    except (ValueError, TypeError):
        payload = {}
    return {
        "id": row["id"],
        "name": row["name"],
        "crop": row["crop"],
        "payload": payload if isinstance(payload, dict) else {},
        "profit": row["profit"],
        "createdAt": row["created_at"],
        "schemaVersion": row["schema_version"] if "schema_version" in row.keys() else 1,
    }


# ---------- Public API ----------

def init_db() -> None:
    if using_mongo():
        _mongo().create_index("createdAt")
    else:
        with _connect():
            pass


def create_plan(name: str, crop: str, payload: dict, profit: float) -> dict:
    created_at = datetime.now(timezone.utc).isoformat()
    if using_mongo():
        doc = {
            "name": name, "crop": crop, "payload": payload,
            "profit": profit, "createdAt": created_at,
            "schemaVersion": SCHEMA_VERSION,
        }
        result = _mongo().insert_one(doc)
        return {"id": str(result.inserted_id), **doc}
    with _connect() as conn:
        cursor = conn.execute(
            "INSERT INTO plans (name, crop, payload, profit, created_at, schema_version)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (name, crop, json.dumps(payload), profit, created_at, SCHEMA_VERSION),
        )
        plan_id = cursor.lastrowid
    return get_plan(plan_id)


def _mongo_doc(doc: dict) -> dict:
    """Normalise legacy Mongo docs (pre-schemaVersion) to the v2 shape."""
    return {
        "id": str(doc.pop("_id")),
        "name": str(doc.get("name", "Saved plan")),
        "crop": str(doc.get("crop", "custom")),
        "payload": doc.get("payload") if isinstance(doc.get("payload"), dict) else {},
        "profit": doc.get("profit"),
        "createdAt": doc.get("createdAt"),
        "schemaVersion": doc.get("schemaVersion", 1),
    }


def count_plans() -> int:
    if using_mongo():
        return _mongo().count_documents({})
    with _connect() as conn:
        return conn.execute("SELECT COUNT(*) FROM plans").fetchone()[0]


def list_plans(limit: int = 100) -> list[dict]:
    limit = max(1, min(100, limit))
    if using_mongo():
        docs = _mongo().find().sort("_id", -1).limit(limit)
        return [_mongo_doc(d) for d in docs]
    with _connect() as conn:
        rows = conn.execute("SELECT * FROM plans ORDER BY id DESC LIMIT ?", (limit,)).fetchall()
    return [_sqlite_row(row) for row in rows]


def get_plan(plan_id) -> dict | None:
    if using_mongo():
        from bson import ObjectId
        from bson.errors import InvalidId

        try:
            doc = _mongo().find_one({"_id": ObjectId(str(plan_id))})
        except InvalidId:
            return None
        if not doc:
            return None
        return _mongo_doc(doc)
    with _connect() as conn:
        row = conn.execute("SELECT * FROM plans WHERE id = ?", (plan_id,)).fetchone()
    return _sqlite_row(row) if row else None


def delete_plan(plan_id) -> bool:
    if using_mongo():
        from bson import ObjectId
        from bson.errors import InvalidId

        try:
            result = _mongo().delete_one({"_id": ObjectId(str(plan_id))})
        except InvalidId:
            return False
        return result.deleted_count > 0
    with _connect() as conn:
        cursor = conn.execute("DELETE FROM plans WHERE id = ?", (plan_id,))
        return cursor.rowcount > 0
