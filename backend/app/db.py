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
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS plans (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            crop TEXT NOT NULL DEFAULT 'custom',
            payload TEXT NOT NULL,
            profit REAL,
            created_at TEXT NOT NULL
        )
        """
    )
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
        "payload": payload,
        "profit": row["profit"],
        "createdAt": row["created_at"],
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
        }
        result = _mongo().insert_one(doc)
        return {"id": str(result.inserted_id), **doc}
    with _connect() as conn:
        cursor = conn.execute(
            "INSERT INTO plans (name, crop, payload, profit, created_at) VALUES (?, ?, ?, ?, ?)",
            (name, crop, json.dumps(payload), profit, created_at),
        )
        plan_id = cursor.lastrowid
    return get_plan(plan_id)


def list_plans(limit: int = 100) -> list[dict]:
    limit = max(1, min(100, limit))
    if using_mongo():
        docs = _mongo().find().sort("_id", -1).limit(limit)
        return [{"id": str(d.pop("_id")), **d} for d in docs]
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
        return {"id": str(doc.pop("_id")), **doc}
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
