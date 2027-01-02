"""Cross-check the Python engine against the shared headline cases.

tests/calc-cases.json at the repo root is the single source: the frontend
suite (tests/calc.test.js) asserts src/calc.js against it, and this file
asserts backend/app/calc.py against the same numbers, so the two engines
cannot drift apart without a test going red on one side.
"""

import json
from pathlib import Path

import pytest
from app.calc import calculate_plan

CASES_PATH = Path(__file__).resolve().parents[2] / "tests" / "calc-cases.json"
CASES = json.loads(CASES_PATH.read_text(encoding="utf-8"))["cases"]


@pytest.mark.parametrize("case", CASES, ids=[case["name"] for case in CASES])
def test_python_engine_matches_shared_cases(case):
    result = calculate_plan(case["input"])
    for field, expected in case["expected"].items():
        if expected is None:
            assert result[field] is None, field
        else:
            assert result[field] == pytest.approx(expected, rel=1e-9, abs=1e-9), field
