"""SQLite storage for saved crop plans."""

import json
import os
import sqlite3
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(os.environ.get("FASAL_DB_PATH", Path(__file__).parent.parent / "fasal.db"))


def connect() -> sqlite3.Connection:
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


def init_db() -> None:
    with connect() as conn:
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


def create_plan(name: str, crop: str, payload: dict, profit: float) -> dict:
    created_at = datetime.now(timezone.utc).isoformat()
    with connect() as conn:
        cursor = conn.execute(
            "INSERT INTO plans (name, crop, payload, profit, created_at) VALUES (?, ?, ?, ?, ?)",
            (name, crop, json.dumps(payload), profit, created_at),
        )
        plan_id = cursor.lastrowid
    return get_plan(plan_id)


def list_plans(limit: int = 100) -> list[dict]:
    with connect() as conn:
        rows = conn.execute(
            "SELECT * FROM plans ORDER BY id DESC LIMIT ?", (limit,)
        ).fetchall()
    return [_row_to_dict(row) for row in rows]


def get_plan(plan_id: int) -> dict | None:
    with connect() as conn:
        row = conn.execute("SELECT * FROM plans WHERE id = ?", (plan_id,)).fetchone()
    return _row_to_dict(row) if row else None


def delete_plan(plan_id: int) -> bool:
    with connect() as conn:
        cursor = conn.execute("DELETE FROM plans WHERE id = ?", (plan_id,))
        return cursor.rowcount > 0


def _row_to_dict(row: sqlite3.Row) -> dict:
    return {
        "id": row["id"],
        "name": row["name"],
        "crop": row["crop"],
        "payload": json.loads(row["payload"]),
        "profit": row["profit"],
        "createdAt": row["created_at"],
    }
