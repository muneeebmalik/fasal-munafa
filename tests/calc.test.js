const test = require("node:test");
const assert = require("node:assert/strict");
const {
  calculatePlan,
  simulateRisk,
  sensitivityGrid,
  parseUrduCostPhrase,
} = require("../src/calc.js");
const phrases = require("../data/urdu-phrases.json");
const sharedCases = require("./calc-cases.json").cases;

const wheat = {
  acres: 5,
  yieldPerAcre: 40,
  pricePerMaund: 3500,
  costsPerAcre: {
    seed: 5400,
    fertiliser: 27000,
    pesticide: 4000,
    irrigation: 6200,
    labour: 8000,
    machinery: 6000,
    landRent: 0,
    other: 0,
  },
};

test("calculates profit, ROI and break-even for an owner-farmer", () => {
  const result = calculatePlan(wheat);
  assert.equal(result.costPerAcreTotal, 56600);
  assert.equal(result.farmerRevenue, 700000);
  assert.equal(result.totalCost, 283000);
  assert.equal(result.profit, 417000);
  assert.equal(result.profitPerAcre, 83400);
  assert.equal(Math.round(result.breakEvenPricePerMaund), 1415);
  assert.ok(Math.abs(result.breakEvenYieldPerAcre - 16.17) < 0.01);
});

test("applies batai revenue/cost shares", () => {
  const result = calculatePlan({
    ...wheat,
    revenueSharePct: 50,
    costSharePct: 50,
  });
  assert.equal(result.farmerRevenue, 350000);
  assert.equal(result.productionCost, 141500);
  assert.equal(result.profit, 208500);
});

test("adds udhaar markup as a finance cost", () => {
  const result = calculatePlan({
    ...wheat,
    borrowedAmount: 200000,
    markupPct: 15,
  });
  assert.equal(result.financeCost, 30000);
  assert.equal(result.profit, 417000 - 30000);
});

test("risk simulation is reproducible and ordered", () => {
  const a = simulateRisk(wheat, { runs: 1000, seed: 7 });
  const b = simulateRisk(wheat, { runs: 1000, seed: 7 });
  assert.equal(a.medianProfit, b.medianProfit);
  assert.ok(a.p10Profit <= a.medianProfit);
  assert.ok(a.medianProfit <= a.p90Profit);
  assert.ok(a.probabilityOfProfitPct > 90);
});

test("risk simulation shows real downside for a marginal crop", () => {
  const marginal = { ...wheat, pricePerMaund: 1600 };
  const risk = simulateRisk(marginal, {
    runs: 2000,
    seed: 42,
    yieldVolatilityPct: 25,
    priceVolatilityPct: 20,
  });
  assert.ok(risk.probabilityOfProfitPct < 90);
  assert.ok(risk.p10Profit < risk.medianProfit);
});

test("parses Roman-Urdu cost phrases", () => {
  assert.deepEqual(parseUrduCostPhrase("khaad par paanch hazaar lagay"), {
    amount: 5000,
    category: "fertiliser",
    transcript: "khaad par paanch hazaar lagay",
  });
  assert.equal(parseUrduCostPhrase("beej par aath hazaar").amount, 8000);
  assert.equal(parseUrduCostPhrase("beej par aath hazaar").category, "seed");
  assert.equal(parseUrduCostPhrase("mazdooron ko 12000 diye").amount, 12000);
  assert.equal(parseUrduCostPhrase("mazdooron ko 12000 diye").category, "labour");
  assert.equal(parseUrduCostPhrase("do lakh").amount, 200000);
  assert.equal(parseUrduCostPhrase("spray par 2 hazaar").amount, 2000);
  assert.equal(parseUrduCostPhrase("spray par 2 hazaar").category, "pesticide");
});

test("sensitivity grid is monotonic in yield and price", () => {
  const grid = sensitivityGrid(wheat, [-20, 0, 20]);
  assert.equal(grid.length, 3);
  // Centre cell equals the base plan.
  assert.equal(grid[1].cells[1].profit, calculatePlan(wheat).profit);
  // Profit rises with price across a row and with yield down a column.
  assert.ok(grid[1].cells[0].profit < grid[1].cells[2].profit);
  assert.ok(grid[0].cells[1].profit < grid[2].cells[1].profit);
});

test("parser matches the labelled Urdu phrase dataset", () => {
  for (const phrase of phrases) {
    const parsed = parseUrduCostPhrase(phrase.text);
    assert.equal(parsed.amount, phrase.amount, phrase.text);
    assert.equal(parsed.category, phrase.category, phrase.text);
  }
});

test("handles empty input without NaN", () => {
  const result = calculatePlan({});
  assert.equal(result.profit, 0);
  assert.equal(result.breakEvenPricePerMaund, null);
});

test("parses Urdu-script cost phrases (speech recognition output)", () => {
  const parsed = parseUrduCostPhrase("کھاد پر پانچ ہزار لگے");
  assert.equal(parsed.amount, 5000);
  assert.equal(parsed.category, "fertiliser");
  assert.equal(parseUrduCostPhrase("بیج پر آٹھ ہزار").category, "seed");
});

test("extreme or invalid input stays finite", () => {
  const result = calculatePlan({
    acres: Infinity,
    yieldPerAcre: "abc",
    pricePerMaund: -5,
    costsPerAcre: { seed: NaN, fertiliser: -100 },
    revenueSharePct: 250,
  });
  assert.ok(Number.isFinite(result.profit));
  assert.equal(result.farmerRevenue, 0);
});

test("calc caps keep every output finite at extreme values", () => {
  const result = calculatePlan({
    acres: 1e308,
    yieldPerAcre: 1e308,
    pricePerMaund: 1e308,
    borrowedAmount: 1e308,
    markupPct: 1e308,
    costsPerAcre: { seed: 1e308 },
  });
  for (const value of Object.values(result)) {
    if (typeof value === "number") assert.ok(Number.isFinite(value));
  }
  assert.equal(result.acres, 100000);
});

test("real metrics: ROI, margin, finance cost and total yield", () => {
  const result = calculatePlan({ ...wheat, borrowedAmount: 200000, markupPct: 15 });
  assert.equal(result.totalYieldMaund, 200);
  assert.equal(result.financeCost, 30000);
  assert.equal(result.profit, 387000);
  assert.ok(Math.abs(result.roiPct - (387000 / 313000) * 100) < 1e-9);
  assert.ok(Math.abs(result.marginPct - (387000 / 700000) * 100) < 1e-9);
});

test("parser fraction idioms and word-boundary categories", () => {
  assert.equal(parseUrduCostPhrase("khaad dhai lakh").amount, 250000);
  assert.equal(parseUrduCostPhrase("beej saarhe paanch hazaar").amount, 5500);
  assert.equal(parseUrduCostPhrase("spray sawa do lakh").amount, 225000);
  assert.equal(parseUrduCostPhrase("parent ko paanch hazaar").category, null);
  assert.equal(parseUrduCostPhrase("khaad 999999999999999").amount, null);
});

test("simulation volatility is capped, not explosive", () => {
  const risk = simulateRisk(wheat, {
    runs: 500,
    seed: 3,
    yieldVolatilityPct: 100000,
    priceVolatilityPct: -50,
  });
  assert.ok(risk.profits.every(Number.isFinite));
  assert.ok(risk.probabilityOfProfitPct >= 0 && risk.probabilityOfProfitPct <= 100);
});

test("matches the shared headline cases the backend is checked against", () => {
  // tests/calc-cases.json is also asserted by backend/tests/test_calc_parity.py
  // against app/calc.py, so src/calc.js and the Python port cannot drift apart.
  for (const { name, input, expected } of sharedCases) {
    const result = calculatePlan(input);
    for (const [field, value] of Object.entries(expected)) {
      if (value === null) {
        assert.equal(result[field], null, `${name}: ${field}`);
      } else {
        const tolerance = 1e-9 * Math.max(1, Math.abs(value));
        assert.ok(Math.abs(result[field] - value) <= tolerance, `${name}: ${field}`);
      }
    }
  }
});
