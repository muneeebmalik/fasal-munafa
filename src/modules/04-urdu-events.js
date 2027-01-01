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
