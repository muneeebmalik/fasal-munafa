// Apply saved theme/language before first paint (no flash, no inline script,
// so a strict script-src 'self' policy stays possible). Values are whitelisted:
// anything unexpected in storage is ignored.
(function () {
  try {
    const theme = localStorage.getItem("fasal-munafa-theme");
    if (theme === "dark" || theme === "light") {
      document.documentElement.dataset.theme = theme;
    }
    const lang = localStorage.getItem("fasal-munafa-lang");
    if (lang === "ur") {
      document.documentElement.lang = "ur";
      document.documentElement.dir = "rtl";
    }
  } catch (e) {
    /* storage unavailable (private mode) — defaults apply */
  }
})();
