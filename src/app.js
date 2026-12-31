(function () {
  const { calculatePlan, simulateRisk, sensitivityGrid, parseUrduCostPhrase } =
    window.FasalMunafaCalc;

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

  const $ = (id) => document.getElementById(id);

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
    return {
      crop: $("crop").value,
      acres: Number($("acres").value) || 0,
      yieldPerAcre: Number($("yieldPerAcre").value) || 0,
      pricePerMaund: Number($("pricePerMaund").value) || 0,
      byProductPerAcre: Number($("byProductPerAcre").value) || 0,
      costsPerAcre,
      revenueSharePct: Number($("revenueSharePct").value) || 0,
      costSharePct: Number($("costSharePct").value) || 0,
      borrowedAmount: Number($("borrowedAmount").value) || 0,
      markupPct: Number($("markupPct").value) || 0,
    };
  }

  function drawHistogram(profits) {
    const canvas = $("histogram");
    const ctx = canvas.getContext("2d");
    // HiDPI / Retina rendering: draw at device pixel ratio so bars and
    // labels stay razor sharp instead of blurry/pixelated.
    const dpr = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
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
      ctx.roundRect(bx, by, bw, Math.max(barHeight, 2), [5, 5, 0, 0]);
      ctx.fill();
    });

    // Zero line
    if (min < 0 && max > 0) {
      const x = ((0 - min) / span) * width;
      ctx.strokeStyle = "#1d2a1e";
      ctx.beginPath();
      ctx.moveTo(x, 8);
      ctx.lineTo(x, height - 24);
      ctx.stroke();
      ctx.fillStyle = "#1d2a1e";
      ctx.font = "600 12px Inter, system-ui, sans-serif";
      ctx.fillText("break-even", Math.min(x + 6, width - 76), 20);
    }

    ctx.fillStyle = "#5c6b5d";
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

  const COST_LABELS = {
    en: { seed: "Seed", fertiliser: "Fertiliser", pesticide: "Spray", irrigation: "Irrigation", labour: "Labour", machinery: "Machinery", landRent: "Land rent", other: "Other" },
    ur: { seed: "بیج", fertiliser: "کھاد", pesticide: "اسپرے", irrigation: "پانی", labour: "مزدوری", machinery: "مشینری", landRent: "ٹھیکہ", other: "دیگر" },
  };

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
          <span class="bar-label">${(COST_LABELS[document.documentElement.lang] || COST_LABELS.en)[key] || key}</span>
          <span class="bar-track"><span class="bar-fill" style="display:block;width:${Math.max(4, (value / max) * 100)}%"></span></span>
          <span class="bar-value">${money(value)}</span>
        </div>`,
      )
      .join("");
  }

  // Shareable plan links: encode the whole plan in URL parameters.
  const SHARE_FIELDS = [
    "crop", "acres", "yieldPerAcre", "pricePerMaund", "byProductPerAcre",
    "revenueSharePct", "costSharePct", "borrowedAmount", "markupPct",
  ];

  function planToParams(input) {
    const params = new URLSearchParams();
    SHARE_FIELDS.forEach((field) => params.set(field, input[field]));
    Object.entries(input.costsPerAcre).forEach(([key, value]) =>
      params.set(`c_${key}`, value),
    );
    return params;
  }

  function loadPlanFromUrl() {
    const params = new URLSearchParams(window.location.search);
    if (!params.has("acres")) return;
    SHARE_FIELDS.forEach((field) => {
      if (params.has(field) && $(field)) $(field).value = params.get(field);
    });
    document.querySelectorAll("[data-cost]").forEach((el) => {
      const key = `c_${el.dataset.cost}`;
      if (params.has(key)) el.value = params.get(key);
    });
  }

  let latest = null;

  function update() {
    const input = readInput();
    const result = calculatePlan(input);
    const risk = simulateRisk(input, {
      runs: 2000,
      yieldVolatilityPct: Number($("yieldVolatilityPct").value) || 0,
      priceVolatilityPct: Number($("priceVolatilityPct").value) || 0,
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
      donut.style.background = `conic-gradient(${roiVal < 0 ? "#b3261e" : "#2e7d46"} ${fill * 3.6}deg, rgba(30,107,58,0.15) 0deg)`;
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

    renderSensitivity(input);
    renderBreakdown(result);
    $("chanceProfit").textContent = pct(risk.probabilityOfProfitPct);
    $("p10").textContent = money(risk.p10Profit);
    $("median").textContent = money(risk.medianProfit);
    $("p90").textContent = money(risk.p90Profit);
    drawHistogram(risk.profits);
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

  // Scenarios (localStorage)
  const STORAGE_KEY = "fasal-munafa-scenarios";
  function loadScenarios() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
    } catch {
      return [];
    }
  }
  function saveScenarios(scenarios) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(scenarios));
  }
  function renderScenarios() {
    const scenarios = loadScenarios();
    const body = $("scenarioBody");
    if (!scenarios.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty">No saved scenarios yet.</td></tr>';
      return;
    }
    body.innerHTML = scenarios
      .map(
        (s, i) => `<tr>
          <td><strong>${s.name}</strong></td>
          <td>${s.acres}</td>
          <td>${money(s.profit)}</td>
          <td>${money(s.profitPerAcre)}</td>
          <td>${s.breakEvenPricePerMaund === null ? "—" : money(s.breakEvenPricePerMaund) + " / maund"}</td>
          <td>${pct(s.probabilityOfProfitPct)}</td>
          <td><button type="button" data-delete="${i}">Delete</button></td>
        </tr>`,
      )
      .join("");
    body.querySelectorAll("[data-delete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = loadScenarios();
        next.splice(Number(btn.dataset.delete), 1);
        saveScenarios(next);
        renderScenarios();
      });
    });
  }

  $("saveScenarioBtn").addEventListener("click", () => {
    if (!latest) return;
    const presetLabel = PRESETS[latest.input.crop]?.label || "Custom crop";
    const scenarios = loadScenarios();
    scenarios.push({
      name: `${presetLabel} #${scenarios.length + 1}`,
      acres: latest.input.acres,
      profit: latest.result.profit,
      profitPerAcre: latest.result.profitPerAcre,
      breakEvenPricePerMaund: latest.result.breakEvenPricePerMaund,
      probabilityOfProfitPct: latest.risk.probabilityOfProfitPct,
      input: latest.input,
      savedAt: new Date().toISOString(),
    });
    saveScenarios(scenarios);
    renderScenarios();
    showToast(`Saved ${presetLabel} scenario ✓`);
  });

  $("exportBtn").addEventListener("click", () => {
    if (!latest) return;
    const payload = {
      app: "FasalMunafa",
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
    URL.revokeObjectURL(url);
  });

  $("printBtn").addEventListener("click", () => window.print());

  $("shareBtn").addEventListener("click", async () => {
    if (!latest) return;
    const url = `${window.location.origin}${window.location.pathname}?${planToParams(latest.input)}`;
    try {
      await navigator.clipboard.writeText(url);
      $("shareBtn").textContent = "Link copied ✓";
      showToast("Share link copied ✓");
    } catch {
      window.prompt("Copy your share link:", url);
    }
    setTimeout(() => ($("shareBtn").textContent = "Copy share link"), 2500);
  });

  // Urdu voice / phrase entry
  function applyPhrase(text) {
    const parsed = parseUrduCostPhrase(text);
    const status = $("voiceStatus");
    if (!parsed.amount) {
      status.textContent = `Could not find an amount in “${text}”. Try “khaad par paanch hazaar”.`;
      return;
    }
    if (!parsed.category) {
      status.textContent = `Found ${money(parsed.amount)}, but no cost category. Mention khaad, beej, mazdoor, spray, diesel, tractor, or theka.`;
      return;
    }
    const field = document.querySelector(`[data-cost="${parsed.category}"]`);
    const acres = Number($("acres").value) || 1;
    // Voice amounts are treated as total spent; convert to per-acre for the form.
    field.value = Math.round(parsed.amount / acres);
    status.textContent = `Added ${money(parsed.amount)} to ${parsed.category} (${money(parsed.amount / acres)} per acre over ${acres} acres). Check it before trusting it.`;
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
        $("voiceText").value = transcript;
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
      const link = `${window.location.origin}${window.location.pathname}?${planToParams(input)}`;
      const text = [
        `🌾 FasalMunafa plan: ${label}, ${input.acres} acres`,
        `Expected profit: ${money(result.profit)} (${money(result.profitPerAcre)}/acre)`,
        `Break-even: ${money(result.breakEvenPricePerMaund)}/maund`,
        `Chance of profit: ${risk.probabilityOfProfitPct.toFixed(0)}%`,
        link,
      ].join("\n");
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank");
    });
  }

  $("crop").addEventListener("change", (event) => {
    applyPreset(event.target.value);
    update();
  });

  document.querySelectorAll("input").forEach((el) => {
    el.addEventListener("input", update);
  });

  // Crop chips (clickable alternative to the dropdown)
  const CROP_CHIPS = {
    en: [["wheat", "🌾 Wheat"], ["cotton", "☁️ Cotton"], ["rice", "🍚 Rice"], ["maize", "🌽 Maize"], ["sugarcane", "🎋 Sugarcane"], ["custom", "✏️ Custom"]],
    ur: [["wheat", "🌾 گندم"], ["cotton", "☁️ کپاس"], ["rice", "🍚 چاول"], ["maize", "🌽 مکئی"], ["sugarcane", "🎋 گنا"], ["custom", "✏️ اپنی فصل"]],
  };
  function renderChips() {
    const wrap = $("cropChips");
    if (!wrap) return;
    wrap.innerHTML = (CROP_CHIPS[document.documentElement.lang] || CROP_CHIPS.en).map(
      ([value, label]) =>
        `<button type="button" class="chip${$("crop").value === value ? " active" : ""}" data-crop="${value}">${label}</button>`,
    ).join("");
    wrap.querySelectorAll("[data-crop]").forEach((chip) => {
      chip.addEventListener("click", () => {
        $("crop").value = chip.dataset.crop;
        applyPreset(chip.dataset.crop);
        renderChips();
        update();
        showToast(`${chip.textContent.trim()} selected`);
      });
    });
  }

  // Sliders synced with number inputs
  document.querySelectorAll("[data-range-for]").forEach((range) => {
    const target = $(range.dataset.rangeFor);
    range.addEventListener("input", () => {
      target.value = range.value;
    });
    target.addEventListener("input", () => {
      range.value = target.value;
    });
  });

  // Urdu / English interface toggle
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
    },
  };

  function applyLanguage(lang) {
    document.documentElement.lang = lang === "ur" ? "ur" : "en";
    document.documentElement.dir = lang === "ur" ? "rtl" : "ltr";
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const text = I18N[lang][el.dataset.i18n];
      if (text) el.innerHTML = text;
    });
    const langBtn = $("langBtn");
    if (langBtn) langBtn.textContent = lang === "ur" ? "English" : "اردو";
    try {
      localStorage.setItem("fasal-munafa-lang", lang);
    } catch {}
    if (typeof renderChips === "function") renderChips();
    if (latest) renderBreakdown(latest.result);
  }

  const langBtn = $("langBtn");
  if (langBtn) {
    let savedLang = "en";
    try {
      savedLang = localStorage.getItem("fasal-munafa-lang") || "en";
    } catch {}
    if (savedLang === "ur") applyLanguage("ur");
    langBtn.addEventListener("click", () => {
      applyLanguage(document.documentElement.lang === "ur" ? "en" : "ur");
    });
  }

  // Dark mode toggle (remembered)
  const themeBtn = $("themeBtn");
  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    if (themeBtn) themeBtn.textContent = theme === "dark" ? "☀️ Light" : "🌙 Dark";
    try {
      localStorage.setItem("fasal-munafa-theme", theme);
    } catch {}
  }
  if (themeBtn) {
    let savedTheme = "light";
    try {
      savedTheme = localStorage.getItem("fasal-munafa-theme") || "light";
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
})();

  // Glass ripple on buttons
  document.addEventListener("click", (event) => {
    const btn = event.target.closest("button, .chip, .dock a");
    if (!btn) return;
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
