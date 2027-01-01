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

