/**
 * FasalMunafa calculation engine.
 * Pure functions, shared by the browser UI and Node tests.
 */

const COST_FIELDS = [
  "seed",
  "fertiliser",
  "pesticide",
  "irrigation",
  "labour",
  "machinery",
  "landRent",
  "other",
];

function num(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Hard caps mirror the form and the API, enforced here so EVERY caller
// (form, share link, stored scenario, tests) gets finite results —
// previously acres/yield/price of 1e308 overflowed profit to Infinity.
const CAPS = {
  acres: 100000,
  yieldPerAcre: 100000,
  pricePerMaund: 10000000,
  byProductPerAcre: 100000000,
  costPerAcre: 100000000,
  borrowedAmount: 1000000000,
  markupPct: 500,
  volatilityPct: 80,
  parserAmount: 1000000000000,
};
const capped = (value, max) => clamp(num(value), 0, max);

/**
 * Calculate a pre-season crop plan.
 *
 * Input units:
 * - acres: total land area
 * - yieldPerAcre: maund per acre (1 maund = 40 kg)
 * - pricePerMaund: PKR per maund
 * - costsPerAcre: object of PKR-per-acre cost heads
 * - byProductPerAcre: PKR per acre (e.g. straw/bhusa)
 * - revenueSharePct: % of crop revenue kept by the farmer (100 = owner-farmer,
 *   50 = typical batai/hari share)
 * - costSharePct: % of production costs borne by the farmer
 * - borrowedAmount: PKR borrowed for the season (udhaar)
 * - markupPct: total seasonal markup/interest on the borrowed amount, in %
 */
function calculatePlan(input = {}) {
  const acres = capped(input.acres, CAPS.acres);
  const yieldPerAcre = capped(input.yieldPerAcre, CAPS.yieldPerAcre);
  const pricePerMaund = capped(input.pricePerMaund, CAPS.pricePerMaund);
  const byProductPerAcre = capped(input.byProductPerAcre, CAPS.byProductPerAcre);
  const revenueShare = clamp(num(input.revenueSharePct, 100), 0, 100) / 100;
  const costShare = clamp(num(input.costSharePct, 100), 0, 100) / 100;
  const borrowedAmount = capped(input.borrowedAmount, CAPS.borrowedAmount);
  const markupPct = capped(input.markupPct, CAPS.markupPct);

  const costsPerAcre = {};
  let costPerAcreTotal = 0;
  for (const field of COST_FIELDS) {
    const value = capped(input.costsPerAcre?.[field], CAPS.costPerAcre);
    costsPerAcre[field] = value;
    costPerAcreTotal += value;
  }

  const totalYieldMaund = acres * yieldPerAcre;
  const grossRevenue = totalYieldMaund * pricePerMaund + acres * byProductPerAcre;
  const farmerRevenue = grossRevenue * revenueShare;
  const productionCost = acres * costPerAcreTotal * costShare;
  const financeCost = borrowedAmount * (markupPct / 100);
  const totalCost = productionCost + financeCost;
  const profit = farmerRevenue - totalCost;

  const breakEvenPricePerMaund =
    totalYieldMaund > 0 && revenueShare > 0
      ? Math.max(0, (totalCost / revenueShare - acres * byProductPerAcre) / totalYieldMaund)
      : null;

  const breakEvenYieldPerAcre =
    acres > 0 && pricePerMaund > 0 && revenueShare > 0
      ? Math.max(
          0,
          (totalCost / revenueShare - acres * byProductPerAcre) /
            (acres * pricePerMaund),
        )
      : null;

  return {
    acres,
    totalYieldMaund,
    grossRevenue,
    farmerRevenue,
    costsPerAcre,
    costPerAcreTotal,
    productionCost,
    financeCost,
    totalCost,
    profit,
    profitPerAcre: acres > 0 ? profit / acres : 0,
    roiPct: totalCost > 0 ? (profit / totalCost) * 100 : null,
    marginPct: farmerRevenue > 0 ? (profit / farmerRevenue) * 100 : null,
    breakEvenPricePerMaund,
    breakEvenYieldPerAcre,
  };
}

/** Deterministic RNG (mulberry32) so simulations are reproducible in tests. */
function seededRandom(seed = 42) {
  let state = seed >>> 0;
  return function next() {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normalSample(random) {
  // Box-Muller transform.
  let u = 0;
  let v = 0;
  while (u === 0) u = random();
  while (v === 0) v = random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const index = clamp(Math.floor((p / 100) * sorted.length), 0, sorted.length - 1);
  return sorted[index];
}

/**
 * Monte Carlo risk simulation.
 * yieldVolatilityPct / priceVolatilityPct are standard deviations in %.
 * Example: 20 means yield commonly varies about +/-20% around the estimate.
 */
function simulateRisk(input = {}, options = {}) {
  const runs = clamp(Math.floor(num(options.runs, 2000)), 100, 20000);
  const yieldVolatility = clamp(num(options.yieldVolatilityPct, 20), 0, CAPS.volatilityPct) / 100;
  const priceVolatility = clamp(num(options.priceVolatilityPct, 15), 0, CAPS.volatilityPct) / 100;
  const random = seededRandom(num(options.seed, 42));

  const profits = [];
  let profitableRuns = 0;

  for (let i = 0; i < runs; i += 1) {
    const yieldFactor = Math.max(0.05, 1 + normalSample(random) * yieldVolatility);
    const priceFactor = Math.max(0.05, 1 + normalSample(random) * priceVolatility);
    const result = calculatePlan({
      ...input,
      yieldPerAcre: num(input.yieldPerAcre) * yieldFactor,
      pricePerMaund: num(input.pricePerMaund) * priceFactor,
    });
    profits.push(result.profit);
    if (result.profit > 0) profitableRuns += 1;
  }

  profits.sort((a, b) => a - b);
  const mean = profits.reduce((sum, value) => sum + value, 0) / profits.length;

  return {
    runs,
    probabilityOfProfitPct: (profitableRuns / runs) * 100,
    meanProfit: mean,
    p10Profit: percentile(profits, 10),
    medianProfit: percentile(profits, 50),
    p90Profit: percentile(profits, 90),
    worstProfit: profits[0],
    bestProfit: profits[profits.length - 1],
    profits,
  };
}

/**
 * Sensitivity grid: profit when yield and price move by given percentages.
 * Returns rows per yield shock, each with profit per price shock.
 */
function sensitivityGrid(input = {}, shocks = [-20, -10, 0, 10, 20]) {
  return shocks.map((yieldShockPct) => ({
    yieldShockPct,
    cells: shocks.map((priceShockPct) => {
      const result = calculatePlan({
        ...input,
        yieldPerAcre: num(input.yieldPerAcre) * (1 + yieldShockPct / 100),
        pricePerMaund: num(input.pricePerMaund) * (1 + priceShockPct / 100),
      });
      return { priceShockPct, profit: result.profit };
    }),
  }));
}

const URDU_NUMBER_WORDS = {
  aik: 1,
  ek: 1,
  do: 2,
  teen: 3,
  char: 4,
  chaar: 4,
  paanch: 5,
  panch: 5,
  chhe: 6,
  chay: 6,
  saat: 7,
  aath: 8,
  nau: 9,
  das: 10,
  gyarah: 11,
  barah: 12,
  terah: 13,
  chaudah: 14,
  pandrah: 15,
  solah: 16,
  satrah: 17,
  atharah: 18,
  unnees: 19,
  bees: 20,
  tees: 30,
  chalees: 40,
  pachaas: 50,
  saath: 60,
  sattar: 70,
  assi: 80,
  navay: 90,
  sau: 100,
  so: 100,
  // Urdu script (what speech recognition actually returns for ur-PK)
  "ایک": 1, "دو": 2, "تین": 3, "چار": 4, "پانچ": 5, "چھ": 6, "چھے": 6,
  "سات": 7, "آٹھ": 8, "نو": 9, "دس": 10, "گیارہ": 11, "بارہ": 12,
  "تیرہ": 13, "چودہ": 14, "پندرہ": 15, "سولہ": 16, "سترہ": 17,
  "اٹھارہ": 18, "انیس": 19, "بیس": 20, "تیس": 30, "چالیس": 40,
  "پچاس": 50, "ساٹھ": 60, "ستر": 70, "اسی": 80, "نوے": 90, "سو": 100,
};

const URDU_MULTIPLIERS = {
  hazaar: 1000,
  hazar: 1000,
  lakh: 100000,
  lac: 100000,
  crore: 10000000,
  karor: 10000000,
  "ہزار": 1000, "لاکھ": 100000, "کروڑ": 10000000,
};

const CATEGORY_KEYWORDS = [
  ["fertiliser", ["khaad", "khad", "fertiliser", "fertilizer", "urea", "dap", "کھاد", "یوریا"]],
  ["seed", ["beej", "seed", "بیج"]],
  ["pesticide", ["spray", "pesticide", "dawai", "dava", "سپرے", "دوا"]],
  ["labour", ["mazdoor", "mazdoori", "labour", "labor", "مزدور", "مزدوری"]],
  ["irrigation", ["pani", "paani", "tubewell", "tube", "diesel", "bijli", "پانی", "ڈیزل", "بجلی"]],
  ["machinery", ["tractor", "thresher", "machine", "machinery", "ٹریکٹر"]],
  ["landRent", ["theka", "kiraya", "rent", "ٹھیکہ", "کرایہ"]],
];

/**
 * Parse a Roman-Urdu / English cost phrase.
 * Examples:
 * - "khaad par paanch hazaar lagay" -> { amount: 5000, category: "fertiliser" }
 * - "beej par aath hazaar" -> { amount: 8000, category: "seed" }
 * - "mazdooron ko 12000 diye" -> { amount: 12000, category: "labour" }
 * - "do lakh" -> { amount: 200000, category: null }
 */
function parseUrduCostPhrase(text = "") {
  const normalised = String(text)
    .toLowerCase()
    .replace(/,/g, "")
    .replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))
    .replace(/[^a-z0-9\s.\u0600-\u06FF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Category keywords must start a word: substring matching made
  // "parent" match "rent". Long Latin keywords may take suffixes
  // (mazdoor -> mazdooron); Urdu keywords keep substring matching for
  // suffixes like مزدوروں.
  const tokens = normalised.split(" ");
  const keywordHit = (keyword) =>
    /[\u0600-\u06FF]/.test(keyword)
      ? normalised.includes(keyword)
      : tokens.some(
          (token) => token === keyword || (keyword.length >= 6 && token.startsWith(keyword)),
        );
  let category = null;
  for (const [name, keywords] of CATEGORY_KEYWORDS) {
    if (keywords.some(keywordHit)) {
      category = name;
      break;
    }
  }

  const digitMatch = normalised.match(/(\d+(?:\.\d+)?)\s*(hazaar|hazar|lakh|lac|crore|karor|ہزار|لاکھ|کروڑ)?/);
  if (digitMatch) {
    const base = Number(digitMatch[1]);
    const multiplier = digitMatch[2] ? URDU_MULTIPLIERS[digitMatch[2]] : 1;
    const amount = Math.round(base * multiplier);
    return {
      amount: amount > CAPS.parserAmount ? null : amount,
      category,
      transcript: text,
    };
  }

  const words = normalised.split(" ");
  let amount = null;
  for (let i = 0; i < words.length; i += 1) {
    const word = words[i];
    // Fraction idioms farmers actually say: dhai lakh = 250,000,
    // saarhe paanch hazaar = 5,500, sawa do lakh = 225,000.
    if (word === "dhai" || word === "ڈھائی") {
      const next = words[i + 1];
      if (next && next in URDU_MULTIPLIERS) {
        amount = (amount ?? 0) + 2.5 * URDU_MULTIPLIERS[next];
        i += 1;
      }
      continue;
    }
    if (word === "saarhe" || word === "saade" || word === "sade" || word === "ساڑھے") {
      const n = URDU_NUMBER_WORDS[words[i + 1]];
      const mult = URDU_MULTIPLIERS[words[i + 2]];
      if (n !== undefined && mult) {
        amount = (amount ?? 0) + (n + 0.5) * mult;
        i += 2;
      }
      continue;
    }
    if (word === "sawa" || word === "سوا") {
      const n = URDU_NUMBER_WORDS[words[i + 1]];
      const multAfterN = URDU_MULTIPLIERS[words[i + 2]];
      const mult = URDU_MULTIPLIERS[words[i + 1]];
      if (n !== undefined && multAfterN) {
        amount = (amount ?? 0) + (n + 0.25) * multAfterN;
        i += 2;
      } else if (mult) {
        amount = (amount ?? 0) + 1.25 * mult;
        i += 1;
      }
      continue;
    }
    if (word in URDU_NUMBER_WORDS) {
      let value = URDU_NUMBER_WORDS[word];
      const next = words[i + 1];
      if (next && next in URDU_MULTIPLIERS) {
        value *= URDU_MULTIPLIERS[next];
        i += 1;
      } else if (next === "sau" || next === "so" || next === "سو") {
        value *= 100;
        i += 1;
      }
      amount = (amount ?? 0) + value;
    }
  }

  if (amount !== null && amount > CAPS.parserAmount) amount = null;
  return { amount: amount === null ? null : Math.round(amount), category, transcript: text };
}

const api = {
  CAPS,
  COST_FIELDS,
  calculatePlan,
  simulateRisk,
  sensitivityGrid,
  parseUrduCostPhrase,
  seededRandom,
};

if (typeof module !== "undefined" && module.exports) {
  module.exports = api;
}
if (typeof window !== "undefined") {
  window.FasalMunafaCalc = api;
}
