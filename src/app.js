(function () {
  const { calculatePlan, simulateRisk, sensitivityGrid, parseUrduCostPhrase } =
    window.FasalMunafaCalc;
  const { PRESETS, COST_LABELS, CROP_CHIPS, I18N } = window.FasalMunafaData;

  const $ = (id) => document.getElementById(id);
  const prefersReducedMotion = () =>
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Escape anything that came from storage/URL before it reaches innerHTML.
  const escapeHtml = (value) =>
    String(value ?? "").replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clampNum = (value, min, max, fallback = 0) => {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
  };

  // Toast notifications
  let toastTimer = null;
  function showToast(message) {
    const toast = $("toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  // Animated profit number
  let displayedProfit = 0;
  let profitAnimation = null;
  function animateProfit(target) {
    const el = $("profit");
    if (prefersReducedMotion()) {
      displayedProfit = target;
      el.textContent = money(target);
      return;
    }
    const from = displayedProfit;
    const start = performance.now();
    const duration = 450;
    cancelAnimationFrame(profitAnimation);
    const step = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      displayedProfit = from + (target - from) * eased;
      el.textContent = money(displayedProfit);
      if (t < 1) profitAnimation = requestAnimationFrame(step);
    };
    profitAnimation = requestAnimationFrame(step);
  }
  const money = (value) =>
    value === null || value === undefined || !Number.isFinite(value)
      ? "—"
      : `${value < 0 ? "−" : ""}Rs ${Math.abs(Math.round(value)).toLocaleString("en-PK")}`;
  const pct = (value) =>
    value === null || value === undefined || !Number.isFinite(value)
      ? "—"
      : `${value.toFixed(1)}%`;

  function readInput() {
    const costsPerAcre = {};
    document.querySelectorAll("[data-cost]").forEach((el) => {
      costsPerAcre[el.dataset.cost] = Number(el.value) || 0;
    });
    for (const key of Object.keys(costsPerAcre)) {
      costsPerAcre[key] = clampNum(costsPerAcre[key], 0, 100000000);
    }
    return {
      crop: $("crop").value in PRESETS || $("crop").value === "custom"
        ? $("crop").value
        : "custom",
      acres: clampNum($("acres").value, 0, 100000),
      yieldPerAcre: clampNum($("yieldPerAcre").value, 0, 100000),
      pricePerMaund: clampNum($("pricePerMaund").value, 0, 10000000),
      byProductPerAcre: clampNum($("byProductPerAcre").value, 0, 100000000),
      costsPerAcre,
      revenueSharePct: clampNum($("revenueSharePct").value, 0, 100),
      costSharePct: clampNum($("costSharePct").value, 0, 100),
      borrowedAmount: clampNum($("borrowedAmount").value, 0, 1000000000),
      markupPct: clampNum($("markupPct").value, 0, 500),
    };
  }

  function drawHistogram(profits) {
    const canvas = $("histogram");
    const ctx = canvas.getContext("2d");
    // HiDPI / Retina rendering: draw at device pixel ratio so bars and
    // labels stay razor sharp instead of blurry/pixelated.
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const width = canvas.clientWidth || 640;
    const height = 220;
    if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.height = `${height}px`;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    if (!profits.length) return;

    const min = Math.min(...profits);
    const max = Math.max(...profits);
    const buckets = new Array(24).fill(0);
    const span = max - min || 1;
    profits.forEach((profit) => {
      const index = Math.min(23, Math.floor(((profit - min) / span) * 24));
      buckets[index] += 1;
    });
    const peak = Math.max(...buckets);
    const barWidth = width / buckets.length;

    buckets.forEach((count, i) => {
      const bucketMin = min + (i / buckets.length) * span;
      const barHeight = (count / peak) * (height - 36);
      const grad = ctx.createLinearGradient(0, height - 24 - barHeight, 0, height - 24);
      if (bucketMin < 0) { grad.addColorStop(0, "#e08a82"); grad.addColorStop(1, "#b3261e"); }
      else { grad.addColorStop(0, "#57b877"); grad.addColorStop(1, "#1e6b3a"); }
      ctx.fillStyle = grad;
      const bx = i * barWidth + 2, by = height - 24 - barHeight, bw = barWidth - 4;
      ctx.beginPath();
      if (typeof ctx.roundRect === "function") {
        ctx.roundRect(bx, by, bw, Math.max(barHeight, 2), [3, 3, 0, 0]);
      } else {
        ctx.rect(bx, by, bw, Math.max(barHeight, 2)); // older browsers
      }
      ctx.fill();
    });

    // Zero line
    if (min < 0 && max > 0) {
      const x = ((0 - min) / span) * width;
      ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#1d2a1e";
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x, height - 24);
      ctx.stroke();
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = "600 12px Inter, system-ui, sans-serif";
      ctx.fillText("break-even", Math.min(x + 6, width - 76), 20);
    }

    ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--muted").trim() || "#5c6b5d";
    ctx.font = "600 12px Inter, system-ui, sans-serif";
    ctx.fillText(money(min), 6, height - 6);
    const maxLabel = money(max);
    ctx.fillText(maxLabel, width - ctx.measureText(maxLabel).width - 6, height - 6);
  }

  function renderSensitivity(input) {
    if (typeof sensitivityGrid !== "function") return;
    const shocks = [-20, -10, 0, 10, 20];
    const grid = sensitivityGrid(input, shocks);
    const header = `<tr><th>Yield \\ Price</th>${shocks
      .map((s) => `<th>${s > 0 ? "+" : ""}${s}%</th>`)
      .join("")}</tr>`;
    const rows = grid
      .map(
        (row) => `<tr><th>${row.yieldShockPct > 0 ? "+" : ""}${row.yieldShockPct}%</th>${row.cells
          .map((cell) => {
            const cls = [
              cell.profit < 0 ? "loss" : "gain",
              row.yieldShockPct === 0 && cell.priceShockPct === 0 ? "base" : "",
            ].join(" ");
            return `<td class="${cls}">${money(cell.profit)}</td>`;
          })
          .join("")}</tr>`,
      )
      .join("");
    $("sensitivityTable").innerHTML = header + rows;
  }

  function renderBreakdown(result) {
    const wrap = $("costBreakdown");
    if (!wrap) return;
    const entries = Object.entries(result.costsPerAcre)
      .filter(([, value]) => value > 0)
      .sort((a, b) => b[1] - a[1]);
    if (!entries.length) {
      wrap.innerHTML = '<p class="note">No costs entered yet.</p>';
      return;
    }
    const max = entries[0][1];
    wrap.innerHTML = entries
      .map(
        ([key, value]) => `<div class="breakdown-row">
          <span class="bar-label">${escapeHtml((COST_LABELS[document.documentElement.lang] || COST_LABELS.en)[key] || key)}</span>
          <span class="bar-track"><span class="bar-fill" data-width="${Math.max(4, (value / max) * 100)}"></span></span>
          <span class="bar-value">${money(value)}</span>
        </div>`,
      )
      .join("");
    // Width via CSSOM, not a style attribute, so the strict CSP
    // (style-src 'self', no 'unsafe-inline') does not block the bars.
    wrap.querySelectorAll(".bar-fill").forEach((fill) => {
      fill.style.display = "block";
      fill.style.width = `${fill.dataset.width}%`;
    });
  }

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

  // Scenarios (localStorage, versioned).
  // v1 was a bare array, v2 { version: 2, scenarios }, v3 adds a stable id,
  // a whitelisted/clamped input object (incl. risk volatility, which v2
  // dropped), and integrity: derived figures are recomputed from the stored
  // input instead of trusted, so tampered/corrupt storage cannot display
  // invented profit. Old data migrates on first read; storage failures
  // (private mode / quota) degrade to an in-memory list + toast.
  const STORAGE_KEY = "fasal-munafa-scenarios";
  const STORAGE_VERSION = 3;
  const MAX_SCENARIOS = 50;
  let memoryScenarios = null;

  function sanitisePlanInput(raw) {
    if (!raw || typeof raw !== "object") return null;
    const clean = {
      crop:
        typeof raw.crop === "string" && (raw.crop in PRESETS || raw.crop === "custom")
          ? raw.crop
          : "custom",
      costsPerAcre: {},
    };
    for (const [field, [min, max]] of Object.entries(FIELD_CAPS)) {
      const fallback = field.endsWith("SharePct")
        ? 100
        : field === "yieldVolatilityPct"
          ? 20
          : field === "priceVolatilityPct"
            ? 15
            : 0;
      clean[field] = clampNum(raw[field], min, max, fallback);
    }
    for (const key of Object.keys(COST_LABELS.en)) {
      clean.costsPerAcre[key] = clampNum(raw.costsPerAcre?.[key], 0, 100000000);
    }
    return clean;
  }

  function sanitiseScenario(raw, index = 0) {
    if (!raw || typeof raw !== "object") return null;
    const numOrNull = (v) =>
      v !== null && v !== undefined && Number.isFinite(Number(v)) ? Number(v) : null;
    const input = sanitisePlanInput(raw.input);
    const name = String(raw.name || "Saved scenario").slice(0, 80);
    const savedAt =
      typeof raw.savedAt === "string" && !Number.isNaN(Date.parse(raw.savedAt))
        ? raw.savedAt
        : null;
    // Stable id for migrated records (deterministic, so reloads match).
    const id =
      typeof raw.id === "string" && raw.id
        ? raw.id.slice(0, 64)
        : `migrated-${index}-${savedAt || "undated"}-${name}`;
    const record = {
      id,
      schemaVersion: STORAGE_VERSION,
      name,
      acres: input ? input.acres : clampNum(raw.acres, 0, 100000),
      profit: numOrNull(raw.profit),
      profitPerAcre: numOrNull(raw.profitPerAcre),
      breakEvenPricePerMaund: numOrNull(raw.breakEvenPricePerMaund),
      probabilityOfProfitPct:
        raw.probabilityOfProfitPct == null
          ? null
          : clampNum(raw.probabilityOfProfitPct, 0, 100),
      input,
      savedAt,
    };
    if (input) {
      const recomputed = calculatePlan(input); // integrity over stored figures
      record.profit = recomputed.profit;
      record.profitPerAcre = recomputed.profitPerAcre;
      record.breakEvenPricePerMaund = recomputed.breakEvenPricePerMaund;
    }
    return record;
  }

  function loadScenarios() {
    if (memoryScenarios) return memoryScenarios;
    let parsed = null;
    try {
      parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    } catch {
      parsed = null; // corrupt or unavailable storage: start clean, never crash
    }
    const list = Array.isArray(parsed)
      ? parsed // v1 migration
      : Array.isArray(parsed?.scenarios)
        ? parsed.scenarios // v2/v3
        : [];
    const seen = new Set();
    return list
      .map((raw, i) => sanitiseScenario(raw, i))
      .filter((sc) => sc && !seen.has(sc.id) && seen.add(sc.id))
      .slice(0, MAX_SCENARIOS);
  }

  function saveScenarios(scenarios) {
    const clean = scenarios
      .map((raw, i) => sanitiseScenario(raw, i))
      .filter(Boolean)
      .slice(0, MAX_SCENARIOS);
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: STORAGE_VERSION, scenarios: clean }),
      );
      memoryScenarios = null;
      return true;
    } catch {
      memoryScenarios = clean;
      showToast("Browser storage is unavailable, so scenarios will not persist after reload.");
      return false;
    }
  }

  function renderScenarios() {
    const scenarios = loadScenarios();
    const body = $("scenarioBody");
    const lang = document.documentElement.lang === "ur" ? "ur" : "en";
    if (!scenarios.length) {
      body.innerHTML = `<tr><td colspan="7" class="empty">${escapeHtml(I18N[lang].noScenarios)}</td></tr>`;
      return;
    }
    body.innerHTML = scenarios
      .map(
        (sc, i) => `<tr>
          <td><strong>${escapeHtml(sc.name)}</strong></td>
          <td>${escapeHtml(sc.acres)}</td>
          <td>${money(sc.profit)}</td>
          <td>${money(sc.profitPerAcre)}</td>
          <td>${sc.breakEvenPricePerMaund === null ? "—" : money(sc.breakEvenPricePerMaund) + " / maund"}</td>
          <td>${pct(sc.probabilityOfProfitPct)}</td>
          <td class="row-actions">
            ${sc.input ? `<button type="button" data-load="${i}">${escapeHtml(I18N[lang].loadScenario)}</button>` : ""}
            <button type="button" data-delete="${i}">${escapeHtml(I18N[lang].deleteScenario)}</button>
          </td>
        </tr>`,
      )
      .join("");
    body.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = loadScenarios();
        const [removed] = next.splice(Number(btn.dataset.delete), 1);
        saveScenarios(next);
        renderScenarios();
        showToast(`Deleted scenario "${removed?.name || ""}".`);
      });
    });
    body.querySelectorAll("[data-load]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const scenario = loadScenarios()[Number(btn.dataset.load)];
        if (!scenario?.input) return;
        applyPlanValues(scenario.input);
        renderChips();
        update();
        showToast(`Loaded scenario "${scenario.name}".`);
        document.getElementById("plan")?.scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
        });
      });
    });
  }

  $("saveScenarioBtn").addEventListener("click", () => {
    if (!latest) return;
    const presetLabel = PRESETS[latest.input.crop]?.label || "Custom crop";
    const scenarios = loadScenarios();
    if (scenarios.length >= MAX_SCENARIOS) {
      showToast(`Scenario limit reached (${MAX_SCENARIOS}). Delete one before saving another.`);
      return;
    }
    let suffix = scenarios.filter((sc) => sc.name.startsWith(presetLabel)).length + 1;
    while (scenarios.some((sc) => sc.name === `${presetLabel} #${suffix}`)) suffix += 1;
    scenarios.push({
      id: window.crypto?.randomUUID?.() || `sc-${Date.now()}-${suffix}`,
      name: `${presetLabel} #${suffix}`,
      acres: latest.input.acres,
      profit: latest.result.profit,
      profitPerAcre: latest.result.profitPerAcre,
      breakEvenPricePerMaund: latest.result.breakEvenPricePerMaund,
      probabilityOfProfitPct: latest.risk.probabilityOfProfitPct,
      input: {
        ...latest.input,
        yieldVolatilityPct: clampNum($("yieldVolatilityPct").value, 0, 80),
        priceVolatilityPct: clampNum($("priceVolatilityPct").value, 0, 80),
      },
      savedAt: new Date().toISOString(),
    });
    saveScenarios(scenarios);
    renderScenarios();
    showToast(`Saved scenario: ${presetLabel} #${suffix}.`);
  });

  $("exportBtn").addEventListener("click", () => {
    if (!latest) return;
    const payload = {
      app: "FasalMunafa",
      schemaVersion: 2,
      exportedAt: new Date().toISOString(),
      input: latest.input,
      result: latest.result,
      risk: { ...latest.risk, profits: undefined },
      disclaimer: "Illustrative planning estimate only; not financial advice.",
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "fasal-munafa-plan.json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Plan exported as JSON.");
  });

  $("printBtn").addEventListener("click", () => window.print());

  $("shareBtn").addEventListener("click", async () => {
    if (!latest) return;
    const url = shareUrl(latest.input);
    try {
      await navigator.clipboard.writeText(url);
      showToast("Share link copied to clipboard.");
    } catch {
      window.prompt("Copy your share link:", url);
    }
  });

  // Urdu voice / phrase entry
  function applyPhrase(text) {
    const status = $("voiceStatus");
    const phrase = String(text || "").trim().slice(0, 200);
    if (!phrase) {
      status.textContent = "Type or speak a cost phrase first, for example \u201Ckhaad par paanch hazaar\u201D.";
      return;
    }
    const parsed = parseUrduCostPhrase(phrase);
    if (!parsed.amount) {
      status.textContent = `Could not find an amount in \u201C${phrase}\u201D. Try \u201Ckhaad par paanch hazaar\u201D.`;
      return;
    }
    if (!parsed.category) {
      status.textContent = `Found ${money(parsed.amount)}, but no cost category. Mention khaad, beej, mazdoor, spray, diesel, tractor, or theka.`;
      return;
    }
    const field = document.querySelector(`[data-cost="${parsed.category}"]`);
    const acres = clampNum($("acres").value, 0, 100000) || 1;
    // Voice amounts are the total spent; the form holds per-acre costs, so
    // this sets (replaces) that cost head. Say so plainly.
    const perAcre = Math.min(100000000, Math.round(parsed.amount / acres));
    field.value = perAcre;
    if ($("crop").value !== "custom") {
      $("crop").value = "custom"; // hand-changed cost: preset name no longer true
      renderChips();
    }
    const label = COST_LABELS.en[parsed.category] || parsed.category;
    status.textContent = `Set ${label} to ${money(perAcre)} per acre (${money(parsed.amount)} total over ${acres} acres). Please verify before relying on it.`;
    update();
  }

  $("voiceParseBtn").addEventListener("click", () => applyPhrase($("voiceText").value));
  $("voiceText").addEventListener("keydown", (event) => {
    if (event.key === "Enter") applyPhrase($("voiceText").value);
  });

  let activeRecognition = null;
  $("voiceBtn").addEventListener("click", async () => {
    const btn = $("voiceBtn");
    const status = $("voiceStatus");
    if (activeRecognition) { activeRecognition.stop(); return; }
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      status.textContent =
        "Voice recognition is not available in this browser (try Chrome). Type the Urdu phrase below instead — the parser works the same way.";
      return;
    }
    // Ask for mic permission first so denial gives a clear message.
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      status.textContent =
        "Microphone is blocked. Allow mic access for this site in your browser settings, or type the phrase below.";
      return;
    }
    const langs = ["ur-PK", "ur", "en-PK"];
    const start = (langIndex) => {
      const recognition = new SpeechRecognition();
      activeRecognition = recognition;
      recognition.lang = langs[langIndex];
      recognition.interimResults = true;
      recognition.maxAlternatives = 3;
      btn.classList.add("listening");
      btn.textContent = "🔴 Listening… tap to stop";
      status.textContent = "Listening… speak in Urdu now, e.g. \u201Cکھاد پر پانچ ہزار لگے\u201D";
      recognition.onresult = (event) => {
        let transcript = "";
        for (const result of event.results) transcript += result[0].transcript;
        $("voiceText").value = transcript.slice(0, 200);
        if (event.results[event.results.length - 1].isFinal) applyPhrase(transcript);
      };
      recognition.onerror = (event) => {
        const messages = {
          "not-allowed": "Microphone permission was denied. Allow mic access for this site, or type the phrase below.",
          "service-not-allowed": "Voice service is blocked in this browser. Open the demo in Chrome, or type the phrase below.",
          "no-speech": "No speech heard. Tap the button and speak clearly, or type the phrase below.",
          "audio-capture": "No microphone found on this device. Type the phrase below instead.",
          "network": "Voice recognition needs internet (Chrome sends audio to Google). Check your connection, or type the phrase below.",
          "aborted": "Listening stopped.",
        };
        if (event.error === "language-not-supported" && langIndex + 1 < langs.length) {
          start(langIndex + 1);
          return;
        }
        status.textContent = messages[event.error] ||
          `Voice recognition failed (${event.error}). Type the phrase below instead.`;
      };
      recognition.onend = () => {
        if (activeRecognition === recognition) activeRecognition = null;
        btn.classList.remove("listening");
        btn.textContent = I18N[document.documentElement.lang === "ur" ? "ur" : "en"].voiceBtn;
      };
      try { recognition.start(); } catch { /* already started */ }
    };
    start(0);
  });

  const whatsappBtn = $("whatsappBtn");
  if (whatsappBtn) {
    whatsappBtn.addEventListener("click", () => {
      if (!latest) return;
      const { input, result, risk } = latest;
      const label = PRESETS[input.crop]?.label || "Custom crop";
      const link = shareUrl(input);
      const text = [
        `🌾 FasalMunafa plan: ${label}, ${input.acres} acres`,
        `Expected profit: ${money(result.profit)} (${money(result.profitPerAcre)}/acre)`,
        result.breakEvenPricePerMaund === null
          ? "Break-even: not available for these inputs"
          : `Break-even: ${money(result.breakEvenPricePerMaund)}/maund`,
        `Chance of profit: ${risk.probabilityOfProfitPct.toFixed(0)}%`,
        link,
      ].join("\n");
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    });
  }

  $("crop").addEventListener("change", (event) => {
    applyPreset(event.target.value);
    update();
  });

  document.querySelectorAll("input").forEach((el) => {
    el.addEventListener("input", update);
  });
  // Proper English validation: out-of-range or empty numbers are corrected
  // in the form itself (not silently clamped only inside the maths) and
  // the farmer is told exactly what changed.
  document.querySelectorAll('input[type="number"]').forEach((el) => {
    el.addEventListener("change", () => {
      const label =
        el.closest("label")?.querySelector("span")?.textContent?.trim() || "This field";
      const min = el.min === "" ? 0 : Number(el.min);
      const max = el.max === "" ? Infinity : Number(el.max);
      if (el.value.trim() === "" || !Number.isFinite(Number(el.value))) {
        el.value = min;
        showToast(`Please enter a number for ${label}. It has been set to ${min}.`);
      } else if (Number(el.value) < min || Number(el.value) > max) {
        el.value = clampNum(el.value, min, max);
        showToast(
          `Please enter a value between ${min.toLocaleString("en-PK")} and ` +
            `${max.toLocaleString("en-PK")} for ${label}. It has been corrected to ` +
            `${Number(el.value).toLocaleString("en-PK")}.`,
        );
      } else {
        return;
      }
      document
        .querySelectorAll(`[data-range-for="${el.id}"]`)
        .forEach((range) => (range.value = el.value));
      update();
    });
  });
  // Editing preset numbers by hand means it is no longer that preset.
  document
    .querySelectorAll("#yieldPerAcre, #pricePerMaund, [data-cost]")
    .forEach((el) =>
      el.addEventListener("input", () => {
        if ($("crop").value !== "custom") {
          $("crop").value = "custom";
          renderChips();
        }
      }),
    );

  // Crop chips (clickable alternative to the dropdown)
  function renderChips() {
    const wrap = $("cropChips");
    if (!wrap) return;
    wrap.innerHTML = (CROP_CHIPS[document.documentElement.lang] || CROP_CHIPS.en).map(
      ([value, label]) =>
        `<button type="button" class="chip${$("crop").value === value ? " active" : ""}" data-crop="${value}" aria-pressed="${$("crop").value === value}">${label}</button>`,
    ).join("");
    wrap.querySelectorAll("[data-crop]").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("crop").value = chip.dataset.crop;
        applyPreset(chip.dataset.crop);
        renderChips();
        update();
        showToast(`${chip.textContent.trim()} selected.`);
      });
    });
  }

  // Sliders synced with number inputs
  document.querySelectorAll("[data-range-for]").forEach((range) => {
    const target = $(range.dataset.rangeFor);
    range.addEventListener("input", () => {
      target.value = range.value;
      update();
    });
    target.addEventListener("input", () => {
      range.value = target.value;
    });
  });

  // Urdu / English interface toggle
  function applyLanguage(lang) {
    document.documentElement.lang = lang === "ur" ? "ur" : "en";
    document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const text = I18N[lang][el.dataset.i18n];
      if (!text) return;
      // Only the hero title contains markup (a highlighted word); the rest
      // is plain text and is set as text, never parsed as HTML.
      if (el.dataset.i18n === "heroTitle") el.innerHTML = text;
      else el.textContent = text;
    });
    const langBtn = $("langBtn");
    if (langBtn) {
      langBtn.setAttribute("aria-pressed", String(lang === "ur"));
      langBtn.querySelectorAll("[data-lang-opt]").forEach((opt) =>
        opt.classList.toggle("active", opt.dataset.langOpt === lang),
      );
    }
    try {
      localStorage.setItem("fasal-munafa-lang", lang);
    } catch {}
    renderChips();
    renderScenarios();
    if (latest) renderBreakdown(latest.result);
  }

  const langBtn = $("langBtn");
  if (langBtn) {
    let savedLang = "en";
    try {
      savedLang = localStorage.getItem("fasal-munafa-lang") === "ur" ? "ur" : "en";
    } catch {}
    applyLanguage(savedLang);
    langBtn.addEventListener("click", () => {
      applyLanguage(document.documentElement.lang === "ur" ? "en" : "ur");
    });
  }

  // Dark mode toggle (remembered)
  const themeBtn = $("themeBtn");
  function applyTheme(theme) {
    const clean = theme === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = clean;
    if (themeBtn) themeBtn.setAttribute("aria-checked", String(clean === "dark"));
    try {
      localStorage.setItem("fasal-munafa-theme", clean);
    } catch {}
    if (latest) drawHistogram(latest.risk.profits);
  }
  if (themeBtn) {
    let savedTheme = "light";
    try {
      savedTheme = localStorage.getItem("fasal-munafa-theme") === "dark" ? "dark" : "light";
    } catch {}
    applyTheme(savedTheme);
    themeBtn.addEventListener("click", () => {
      applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
    });
  }

  // Reveal cards on scroll
  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) =>
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("visible");
            observer.unobserve(entry.target);
          }
        }),
      { threshold: 0.08 },
    );
    document.querySelectorAll(".reveal").forEach((el) => observer.observe(el));
  } else {
    document.querySelectorAll(".reveal").forEach((el) => el.classList.add("visible"));
  }

  loadPlanFromUrl();
  renderChips();
  renderScenarios();
  update();

  // Offline support (PWA): cache the app shell after first visit.
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }

  // Glass ripple on buttons
  document.addEventListener("click", (event) => {
    const btn = event.target.closest("button, .chip, .dock a");
    if (!btn || prefersReducedMotion()) return;
    const rect = btn.getBoundingClientRect();
    const ripple = document.createElement("span");
    ripple.className = "ripple";
    const size = Math.max(rect.width, rect.height) * 2;
    ripple.style.width = ripple.style.height = `${size}px`;
    ripple.style.left = `${event.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${event.clientY - rect.top - size / 2}px`;
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 650);
  });
})();
