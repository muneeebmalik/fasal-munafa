  // Shareable plan links: encode the whole plan in URL parameters.
  const SHARE_FIELDS = [
    "crop", "acres", "yieldPerAcre", "pricePerMaund", "byProductPerAcre",
    "revenueSharePct", "costSharePct", "borrowedAmount", "markupPct",
    "yieldVolatilityPct", "priceVolatilityPct",
  ];
  const FIELD_CAPS = {
    acres: [0, 100000], yieldPerAcre: [0, 100000], pricePerMaund: [0, 10000000],
    byProductPerAcre: [0, 100000000], revenueSharePct: [0, 100], costSharePct: [0, 100],
    borrowedAmount: [0, 1000000000], markupPct: [0, 500],
    yieldVolatilityPct: [0, 80], priceVolatilityPct: [0, 80],
  };

  function planToParams(input) {
    const params = new URLSearchParams();
    SHARE_FIELDS.forEach((field) => {
      const value = field in input ? input[field] : $(field)?.value;
      if (value !== undefined && value !== null) params.set(field, value);
    });
    Object.entries(input.costsPerAcre).forEach(([key, value]) =>
      params.set(`c_${key}`, value),
    );
    return params;
  }

  // Build share links from the current page URL: location.origin is the
  // string "null" on file://, which used to produce broken "null/…" links.
  function shareUrl(input) {
    const url = new URL(window.location.href);
    url.search = planToParams(input).toString();
    url.hash = "";
    return url.toString();
  }

  // A shared link is untrusted input: whitelist the crop and clamp every
  // number, so a crafted URL cannot break the form or produce nonsense.
  function applyPlanValues(values) {
    if (!values || typeof values !== "object") return;
    const crop = values.crop;
    if (typeof crop === "string" && (crop in PRESETS || crop === "custom")) {
      $("crop").value = crop;
    }
    for (const [field, [min, max]] of Object.entries(FIELD_CAPS)) {
      if (values[field] !== undefined && values[field] !== null && $(field)) {
        $(field).value = clampNum(values[field], min, max);
      }
    }
    const costs = values.costsPerAcre || {};
    document.querySelectorAll("[data-cost]").forEach((el) => {
      const raw = costs[el.dataset.cost] ?? values[`c_${el.dataset.cost}`];
      if (raw !== undefined && raw !== null) el.value = clampNum(raw, 0, 100000000);
    });
    document.querySelectorAll("[data-range-for]").forEach((range) => {
      range.value = $(range.dataset.rangeFor).value;
    });
  }

  function loadPlanFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("acres")) return;
    applyPlanValues(Object.fromEntries(params.entries()));
  }

  let latest = null;

  function update() {
    const input = readInput();
    const result = calculatePlan(input);
    const risk = simulateRisk(input, {
      runs: 2000,
      yieldVolatilityPct: clampNum($("yieldVolatilityPct").value, 0, 80),
      priceVolatilityPct: clampNum($("priceVolatilityPct").value, 0, 80),
      seed: 42,
    });
    latest = { input, result, risk };

    const profitEl = $("profit");
    animateProfit(result.profit);
    profitEl.classList.toggle("negative", result.profit < 0);
    $("profitPerAcre").textContent = `${money(result.profitPerAcre)} per acre`;
    $("farmerRevenue").textContent = money(result.farmerRevenue);
    $("totalCost").textContent = money(result.totalCost);
    $("costPerAcre").textContent = money(result.costPerAcreTotal);
    $("roi").textContent = pct(result.roiPct);
    const donut = $("roiDonut");
    if (donut) {
      const roiVal = result.roiPct == null ? 0 : result.roiPct;
      const fill = Math.max(0, Math.min(100, roiVal));
      donut.style.background = `conic-gradient(${roiVal < 0 ? "#b3261e" : "#c47f17"} ${fill * 3.6}deg, rgba(30,107,58,0.15) 0deg)`;
      $("roiDonutText").textContent = pct(result.roiPct);
    }
    $("breakEvenPrice").textContent =
      result.breakEvenPricePerMaund === null
        ? "—"
        : `${money(result.breakEvenPricePerMaund)} / maund`;
    $("breakEvenYield").textContent =
      result.breakEvenYieldPerAcre === null
        ? "—"
        : `${result.breakEvenYieldPerAcre.toFixed(1)} maund / acre`;
    $("margin").textContent = pct(result.marginPct);
    $("financeCost").textContent = money(result.financeCost);
    $("totalYield").textContent =
      `${Math.round(result.totalYieldMaund).toLocaleString("en-PK")} maund`;

    renderSensitivity(input);
    renderBreakdown(result);
    $("chanceProfit").textContent = pct(risk.probabilityOfProfitPct);
    $("p10").textContent = money(risk.p10Profit);
    $("median").textContent = money(risk.medianProfit);
    $("p90").textContent = money(risk.p90Profit);
    drawHistogram(risk.profits);
    $("histogram").setAttribute(
      "aria-label",
      `Profit distribution chart. Chance of profit ${pct(risk.probabilityOfProfitPct)}. ` +
        `Bad season ${money(risk.p10Profit)}, typical season ${money(risk.medianProfit)}, ` +
        `good season ${money(risk.p90Profit)}.`,
    );
  }

  function applyPreset(key) {
    const preset = PRESETS[key];
    if (!preset) return;
    $("yieldPerAcre").value = preset.yieldPerAcre;
    $("pricePerMaund").value = preset.pricePerMaund;
    document.querySelectorAll("[data-cost]").forEach((el) => {
      el.value = preset.costsPerAcre[el.dataset.cost] ?? 0;
    });
  }

