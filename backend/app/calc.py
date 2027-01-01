"""Calculation engine (Python port of src/calc.js). Pure functions."""

import random
import re
import statistics

COST_FIELDS = [
    "seed", "fertiliser", "pesticide", "irrigation",
    "labour", "machinery", "landRent", "other",
]


CAPS = {
    "acres": 100_000, "yieldPerAcre": 100_000, "pricePerMaund": 10_000_000,
    "byProductPerAcre": 100_000_000, "costPerAcre": 100_000_000,
    "borrowedAmount": 1_000_000_000, "markupPct": 500, "parserAmount": 10**12,
}


def _capped(value, cap):
    try:
        number = float(value or 0)
    except (TypeError, ValueError):
        return 0.0
    if number != number or number in (float("inf"), float("-inf")):
        return 0.0
    return min(cap, max(0.0, number))


def calculate_plan(data: dict) -> dict:
    acres = _capped(data.get("acres"), CAPS["acres"])
    yield_per_acre = _capped(data.get("yieldPerAcre"), CAPS["yieldPerAcre"])
    price = _capped(data.get("pricePerMaund"), CAPS["pricePerMaund"])
    by_product = _capped(data.get("byProductPerAcre"), CAPS["byProductPerAcre"])
    revenue_share = min(100, max(0, data.get("revenueSharePct", 100))) / 100
    cost_share = min(100, max(0, data.get("costSharePct", 100))) / 100
    borrowed = _capped(data.get("borrowedAmount"), CAPS["borrowedAmount"])
    markup = _capped(data.get("markupPct"), CAPS["markupPct"])

    costs = {f: _capped((data.get("costsPerAcre") or {}).get(f), CAPS["costPerAcre"]) for f in COST_FIELDS}
    cost_per_acre = sum(costs.values())

    total_yield = acres * yield_per_acre
    gross_revenue = total_yield * price + acres * by_product
    farmer_revenue = gross_revenue * revenue_share
    production_cost = acres * cost_per_acre * cost_share
    finance_cost = borrowed * markup / 100
    total_cost = production_cost + finance_cost
    profit = farmer_revenue - total_cost

    break_even_price = None
    if total_yield > 0 and revenue_share > 0:
        break_even_price = max(0.0, (total_cost / revenue_share - acres * by_product) / total_yield)

    break_even_yield = None
    if acres > 0 and price > 0 and revenue_share > 0:
        break_even_yield = max(
            0.0,
            (total_cost / revenue_share - acres * by_product) / (acres * price),
        )

    return {
        "acres": acres,
        "totalYieldMaund": total_yield,
        "grossRevenue": gross_revenue,
        "farmerRevenue": farmer_revenue,
        "costsPerAcre": costs,
        "costPerAcreTotal": cost_per_acre,
        "productionCost": production_cost,
        "financeCost": finance_cost,
        "totalCost": total_cost,
        "profit": profit,
        "profitPerAcre": profit / acres if acres else 0,
        "roiPct": profit / total_cost * 100 if total_cost else None,
        "marginPct": profit / farmer_revenue * 100 if farmer_revenue else None,
        "breakEvenPricePerMaund": break_even_price,
        "breakEvenYieldPerAcre": break_even_yield,
    }


def simulate_risk(data: dict, runs: int = 2000, yield_volatility_pct: float = 20,
                  price_volatility_pct: float = 15, seed: int = 42) -> dict:
    runs = min(20000, max(100, runs))
    yield_volatility_pct = min(80, max(0, yield_volatility_pct))
    price_volatility_pct = min(80, max(0, price_volatility_pct))
    rng = random.Random(seed)
    profits = []
    for _ in range(runs):
        yield_factor = max(0.05, 1 + rng.gauss(0, yield_volatility_pct / 100))
        price_factor = max(0.05, 1 + rng.gauss(0, price_volatility_pct / 100))
        result = calculate_plan({
            **data,
            "yieldPerAcre": (data.get("yieldPerAcre", 0) or 0) * yield_factor,
            "pricePerMaund": (data.get("pricePerMaund", 0) or 0) * price_factor,
        })
        profits.append(result["profit"])
    profits.sort()

    def pct(p):
        return profits[min(len(profits) - 1, int(p / 100 * len(profits)))]

    return {
        "runs": runs,
        "probabilityOfProfitPct": sum(1 for p in profits if p > 0) / runs * 100,
        "meanProfit": statistics.fmean(profits),
        "p10Profit": pct(10),
        "medianProfit": pct(50),
        "p90Profit": pct(90),
        "worstProfit": profits[0],
        "bestProfit": profits[-1],
    }


URDU_NUMBERS = {
    "aik": 1, "ek": 1, "do": 2, "teen": 3, "char": 4, "chaar": 4,
    "paanch": 5, "panch": 5, "chhe": 6, "chay": 6, "saat": 7, "aath": 8,
    "nau": 9, "das": 10, "gyarah": 11, "barah": 12, "terah": 13,
    "chaudah": 14, "pandrah": 15, "solah": 16, "satrah": 17, "atharah": 18,
    "unnees": 19, "bees": 20, "tees": 30, "chalees": 40, "pachaas": 50,
    "saath": 60, "sattar": 70, "assi": 80, "navay": 90, "sau": 100, "so": 100,
    "ایک": 1, "دو": 2, "تین": 3, "چار": 4, "پانچ": 5, "چھ": 6, "چھے": 6, "سات": 7,
    "آٹھ": 8, "نو": 9, "دس": 10, "گیارہ": 11, "بارہ": 12, "تیرہ": 13,
    "چودہ": 14, "پندرہ": 15, "سولہ": 16, "سترہ": 17, "اٹھارہ": 18,
    "انیس": 19, "بیس": 20, "تیس": 30, "چالیس": 40, "پچاس": 50,
    "ساٹھ": 60, "ستر": 70, "اسی": 80, "نوے": 90, "سو": 100,
}
URDU_MULTIPLIERS = {
    "hazaar": 1000, "hazar": 1000, "lakh": 100000, "lac": 100000,
    "crore": 10000000, "karor": 10000000, "ہزار": 1000, "لاکھ": 100000, "کروڑ": 10000000,
}
CATEGORY_KEYWORDS = [
    ("fertiliser", ["khaad", "khad", "fertiliser", "fertilizer", "urea", "dap", "کھاد", "یوریا"]),
    ("seed", ["beej", "seed", "بیج"]),
    ("pesticide", ["spray", "pesticide", "dawai", "dava", "سپرے", "دوا"]),
    ("labour", ["mazdoor", "mazdoori", "labour", "labor", "مزدور", "مزدوری"]),
    ("irrigation", ["pani", "paani", "tubewell", "tube", "diesel", "bijli", "پانی", "ڈیزل", "بجلی"]),
    ("machinery", ["tractor", "thresher", "machine", "machinery", "ٹریکٹر"]),
    ("landRent", ["theka", "kiraya", "rent", "ٹھیکہ", "کرایہ"]),
]


def parse_urdu_cost_phrase(text: str) -> dict:
    normalised = text.lower().replace(",", "")
    normalised = normalised.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789"))
    normalised = re.sub(r"[^a-z0-9\s.\u0600-\u06FF]", " ", normalised)
    normalised = re.sub(r"\s+", " ", normalised).strip()

    tokens = normalised.split()

    def keyword_hit(keyword):
        if any("\u0600" <= ch <= "\u06ff" for ch in keyword):
            return keyword in normalised
        return any(t == keyword or (len(keyword) >= 6 and t.startswith(keyword)) for t in tokens)

    category = None
    for name, keywords in CATEGORY_KEYWORDS:
        if any(keyword_hit(k) for k in keywords):
            category = name
            break

    match = re.search(r"(\d+(?:\.\d+)?)\s*(hazaar|hazar|lakh|lac|crore|karor|ہزار|لاکھ|کروڑ)?", normalised)
    if match:
        amount = round(float(match.group(1)) * URDU_MULTIPLIERS.get(match.group(2), 1))
        if amount > CAPS["parserAmount"]:
            amount = None
        return {"amount": amount, "category": category, "transcript": text}

    words = normalised.split()
    amount = None
    i = 0
    while i < len(words):
        word = words[i]
        if word in ("dhai", "ڈھائی"):
            nxt = words[i + 1] if i + 1 < len(words) else None
            if nxt in URDU_MULTIPLIERS:
                amount = (amount or 0) + 2.5 * URDU_MULTIPLIERS[nxt]
                i += 1
        elif word in ("saarhe", "saade", "sade", "ساڑھے"):
            n = URDU_NUMBERS.get(words[i + 1]) if i + 1 < len(words) else None
            mult = URDU_MULTIPLIERS.get(words[i + 2]) if i + 2 < len(words) else None
            if n is not None and mult:
                amount = (amount or 0) + (n + 0.5) * mult
                i += 2
        elif word in ("sawa", "سوا"):
            n = URDU_NUMBERS.get(words[i + 1]) if i + 1 < len(words) else None
            mult_after = URDU_MULTIPLIERS.get(words[i + 2]) if i + 2 < len(words) else None
            mult = URDU_MULTIPLIERS.get(words[i + 1]) if i + 1 < len(words) else None
            if n is not None and mult_after:
                amount = (amount or 0) + (n + 0.25) * mult_after
                i += 2
            elif mult:
                amount = (amount or 0) + 1.25 * mult
                i += 1
        elif word in URDU_NUMBERS:
            value = URDU_NUMBERS[word]
            nxt = words[i + 1] if i + 1 < len(words) else None
            if nxt in URDU_MULTIPLIERS:
                value *= URDU_MULTIPLIERS[nxt]
                i += 1
            elif nxt in ("sau", "so", "سو"):
                value *= 100
                i += 1
            amount = (amount or 0) + value
        i += 1
    if amount is not None:
        amount = round(amount)
        if amount > CAPS["parserAmount"]:
            amount = None
    return {"amount": amount, "category": category, "transcript": text}
