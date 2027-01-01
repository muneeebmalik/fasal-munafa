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

