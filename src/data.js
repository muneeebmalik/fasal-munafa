/**
 * FasalMunafa static data: crop presets, cost labels, crop chips and the
 * English/Urdu interface dictionaries. Split out of app.js (Pass 4) so the
 * UI logic file stays readable; loaded before app.js, also require()-able.
 */
(function () {
const PRESETS = {
  wheat: {
    label: "Wheat",
    yieldPerAcre: 40,
    pricePerMaund: 3500,
    costsPerAcre: { seed: 5400, fertiliser: 27000, pesticide: 4000, irrigation: 6200, labour: 8000, machinery: 6000, landRent: 0, other: 0 },
  },
  cotton: {
    label: "Cotton / Phutti",
    yieldPerAcre: 25,
    pricePerMaund: 8500,
    costsPerAcre: { seed: 9000, fertiliser: 30000, pesticide: 18000, irrigation: 10000, labour: 22000, machinery: 8000, landRent: 0, other: 3000 },
  },
  rice: {
    label: "Rice",
    yieldPerAcre: 45,
    pricePerMaund: 4200,
    costsPerAcre: { seed: 6000, fertiliser: 28000, pesticide: 8000, irrigation: 18000, labour: 20000, machinery: 9000, landRent: 0, other: 2000 },
  },
  maize: {
    label: "Maize",
    yieldPerAcre: 70,
    pricePerMaund: 2200,
    costsPerAcre: { seed: 12000, fertiliser: 32000, pesticide: 6000, irrigation: 12000, labour: 12000, machinery: 8000, landRent: 0, other: 2000 },
  },
  sugarcane: {
    label: "Sugarcane",
    yieldPerAcre: 700,
    pricePerMaund: 425,
    costsPerAcre: { seed: 35000, fertiliser: 45000, pesticide: 12000, irrigation: 30000, labour: 45000, machinery: 25000, landRent: 0, other: 8000 },
  },
};

const COST_LABELS = {
  en: { seed: "Seed", fertiliser: "Fertiliser", pesticide: "Spray", irrigation: "Irrigation", labour: "Labour", machinery: "Machinery", landRent: "Land rent", other: "Other" },
  ur: { seed: "بیج", fertiliser: "کھاد", pesticide: "اسپرے", irrigation: "پانی", labour: "مزدوری", machinery: "مشینری", landRent: "ٹھیکہ", other: "دیگر" },
};

const CROP_CHIPS = {
  en: [["wheat", "🌾 Wheat"], ["cotton", "☁️ Cotton"], ["rice", "🍚 Rice"], ["maize", "🌽 Maize"], ["sugarcane", "🎋 Sugarcane"], ["custom", "✏️ Custom"]],
  ur: [["wheat", "🌾 گندم"], ["cotton", "☁️ کپاس"], ["rice", "🍚 چاول"], ["maize", "🌽 مکئی"], ["sugarcane", "🎋 گنا"], ["custom", "✏️ اپنی فصل"]],
};

const I18N = {
  en: {
    heroTitle: "Know your munafa <span>before</span> you sow.",
    heroLede: "A pre-season crop planner for Pakistani farmers. Compare crops, find your break-even price and yield, include batai share and udhaar cost, and see the risk — not just one hopeful number.",
    planHeading: "1. Your crop plan", chooseCrop: "Choose your crop",
    land: "Land (acres)", yield: "Expected yield (maund / acre)",
    price: "Expected price (Rs / maund)", byProduct: "By-product income (Rs / acre, e.g. bhusa)",
    costsHeading: "Costs per acre (Rs)", voiceBtn: "🎙 Speak a cost in Urdu", addPhrase: "Add phrase",
    seed: "Seed (بیج)", fertiliser: "Fertiliser / Khaad (کھاد)", pesticide: "Pesticide / Spray",
    irrigation: "Irrigation / Diesel / Bijli", labour: "Labour (مزدوری)",
    machinery: "Machinery / Harvest", landRent: "Land rent / Theka", other: "Other",
    bataiHeading: "Batai & udhaar", revenueShare: "Your share of crop revenue (%)",
    costShare: "Your share of costs (%)", borrowed: "Amount borrowed / udhaar (Rs)",
    markup: "Seasonal markup on udhaar (%)", riskAssumptions: "Risk assumptions",
    yieldUncertainty: "Yield uncertainty (± %)", priceUncertainty: "Price uncertainty (± %)",
    resultsHeading: "2. Your result", expectedProfit: "Expected profit",
    totalRevenue: "Total revenue (your share)", totalCost: "Total cost (incl. udhaar markup)",
    costPerAcre: "Cost per acre", breakEvenPrice: "Break-even price", breakEvenYield: "Break-even yield",
    chanceProfit: "chance of profit", badSeason: "Bad season (10th percentile)",
    typicalSeason: "Typical season (median)", goodSeason: "Good season (90th percentile)",
    breakdownHeading: "Where the money goes",
    saveScenario: "Save as scenario", shareLink: "Copy share link",
    exportPlan: "Export plan (JSON)", printPdf: "Print / PDF",
    compareHeading: "3. Compare scenarios",
    disclaimer: "Demo figures are illustrative only. Always enter your own costs, expected yield, and current mandi rate. This tool does not give financial advice.",
    shareHelp: "100 = owner-farmer · 50 = typical batai/hari share",
    markupHelp: "Extra you repay above the borrowed amount, for the season",
    riskSim: "Risk simulation", riskSeasons: "(2,000 seasons)",
    riskNote: "Simulation varies yield and price around your estimates. It shows risk, not a prediction.",
    sensitivity: "Sensitivity", sensitivitySub: "profit if yield / price change",
    sensitivityNote: "Rows: yield change. Columns: price change. Red cells lose money.",
    compareNote: "Save a wheat plan, change the crop and numbers, save again — then compare profit, break-even, and risk side by side before deciding what to sow.",
    thScenario: "Scenario", thAcres: "Acres", thProfit: "Profit", thProfitAcre: "Profit / acre",
    thBreakEven: "Break-even price", thChance: "Chance of profit",
    voiceHint: "Try: “khaad par paanch hazaar lagay” — or type a phrase below.",
    margin: "Profit margin on revenue", financeCost: "Udhaar markup cost",
    totalYield: "Total expected yield", whatsapp: "Share on WhatsApp",
    navPlan: "Plan", navResult: "Result", navCompare: "Compare",
    noScenarios: "No saved scenarios yet. Save your current plan to compare it here.",
    loadScenario: "Load", deleteScenario: "Delete",
  },
  ur: {
    heroTitle: "بوائی سے <span>پہلے</span> اپنا منافع جانیں۔",
    heroLede: "پاکستانی کسانوں کے لیے فصل کی منصوبہ بندی۔ فصلوں کا موازنہ کریں، بریک ایون قیمت اور پیداوار جانیں، بٹائی اور ادھار کی لاگت شامل کریں، اور خطرہ بھی دیکھیں۔",
    planHeading: "۱۔ آپ کی فصل کا منصوبہ", chooseCrop: "اپنی فصل منتخب کریں",
    land: "زمین (ایکڑ)", yield: "متوقع پیداوار (من فی ایکڑ)",
    price: "متوقع قیمت (روپے فی من)", byProduct: "ضمنی آمدنی (روپے فی ایکڑ، مثلاً بھوسا)",
    costsHeading: "فی ایکڑ اخراجات (روپے)", voiceBtn: "🎙 اردو میں خرچ بولیں", addPhrase: "شامل کریں",
    seed: "بیج", fertiliser: "کھاد", pesticide: "اسپرے / دوائی",
    irrigation: "پانی / ڈیزل / بجلی", labour: "مزدوری",
    machinery: "مشینری / کٹائی", landRent: "ٹھیکہ / کرایہ", other: "دیگر",
    bataiHeading: "بٹائی اور ادھار", revenueShare: "فصل کی آمدنی میں آپ کا حصہ (%)",
    costShare: "اخراجات میں آپ کا حصہ (%)", borrowed: "ادھار کی رقم (روپے)",
    markup: "ادھار پر موسمی منافع (%)", riskAssumptions: "خطرے کے اندازے",
    yieldUncertainty: "پیداوار میں غیر یقینی (± %)", priceUncertainty: "قیمت میں غیر یقینی (± %)",
    resultsHeading: "۲۔ آپ کا نتیجہ", expectedProfit: "متوقع منافع",
    totalRevenue: "کل آمدنی (آپ کا حصہ)", totalCost: "کل لاگت (ادھار سمیت)",
    costPerAcre: "فی ایکڑ لاگت", breakEvenPrice: "بریک ایون قیمت", breakEvenYield: "بریک ایون پیداوار",
    chanceProfit: "منافع کا امکان", badSeason: "برا موسم (۱۰واں درجہ)",
    typicalSeason: "عام موسم (درمیانی)", goodSeason: "اچھا موسم (۹۰واں درجہ)",
    breakdownHeading: "پیسہ کہاں جاتا ہے",
    saveScenario: "منصوبہ محفوظ کریں", shareLink: "لنک کاپی کریں",
    exportPlan: "منصوبہ برآمد کریں (JSON)", printPdf: "پرنٹ / PDF",
    compareHeading: "۳۔ منصوبوں کا موازنہ",
    disclaimer: "ڈیمو اعداد صرف مثال ہیں۔ ہمیشہ اپنے اخراجات، متوقع پیداوار اور موجودہ منڈی نرخ درج کریں۔ یہ آلہ مالی مشورہ نہیں دیتا۔",
    shareHelp: "۱۰۰ = مالک کسان · ۵۰ = عام بٹائی حصہ",
    markupHelp: "موسم کے لیے ادھار سے زائد ادائیگی",
    riskSim: "خطرے کی نقل", riskSeasons: "(۲٬۰۰۰ موسم)",
    riskNote: "یہ نقل پیداوار اور قیمت کو آپ کے اندازوں کے گرد بدلتی ہے۔ یہ خطرہ دکھاتی ہے، پیش گوئی نہیں۔",
    sensitivity: "حساسیت", sensitivitySub: "پیداوار / قیمت بدلنے پر منافع",
    sensitivityNote: "قطاریں: پیداوار کی تبدیلی۔ کالم: قیمت کی تبدیلی۔ سرخ خانے نقصان دکھاتے ہیں۔",
    compareNote: "گندم کا منصوبہ محفوظ کریں، فصل اور اعداد بدلیں، دوبارہ محفوظ کریں — پھر بوائی سے پہلے منافع، بریک ایون اور خطرے کا موازنہ کریں۔",
    thScenario: "منصوبہ", thAcres: "ایکڑ", thProfit: "منافع", thProfitAcre: "منافع فی ایکڑ",
    thBreakEven: "بریک ایون قیمت", thChance: "منافع کا امکان",
    voiceHint: "مثال: ”کھاد پر پانچ ہزار لگے“ — یا نیچے لکھیں۔",
    margin: "آمدنی پر منافع کا تناسب", financeCost: "ادھار کی اضافی لاگت",
    totalYield: "کل متوقع پیداوار", whatsapp: "واٹس ایپ پر بھیجیں",
    navPlan: "منصوبہ", navResult: "نتیجہ", navCompare: "موازنہ",
    noScenarios: "ابھی کوئی منصوبہ محفوظ نہیں۔ موازنے کے لیے موجودہ منصوبہ محفوظ کریں۔",
    loadScenario: "کھولیں", deleteScenario: "حذف کریں",
  },
};

const api = { PRESETS, COST_LABELS, CROP_CHIPS, I18N };
if (typeof module !== "undefined" && module.exports) {
  module.exports = api;
}
if (typeof window !== "undefined") {
  window.FasalMunafaData = api;
}
})();
