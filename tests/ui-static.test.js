/**
 * Static wiring audit: every button has a handler, every anchor resolves,
 * asset versions match the service worker, no inline script/handlers
 * (strict CSP), and the data module stays complete in both languages.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const app = fs.readFileSync(path.join(root, "src/app.js"), "utf8");
const sw = fs.readFileSync(path.join(root, "sw.js"), "utf8");
const data = require("../src/data.js");

test("every static button id is wired in app.js", () => {
  const buttonIds = [...html.matchAll(/<button[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(buttonIds.length >= 9, buttonIds.join(","));
  for (const id of buttonIds) {
    assert.ok(app.includes(`$("${id}")`), `button #${id} has no handler reference`);
  }
});

test("every anchor target exists", () => {
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]));
  for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) {
    assert.ok(ids.has(target), `anchor #${target} missing`);
  }
});

test("asset ?v= versions match between index.html and sw.js", () => {
  const htmlVersions = new Set([...html.matchAll(/\?v=(\d+)/g)].map((m) => m[1]));
  const swVersions = new Set([...sw.matchAll(/\?v=(\d+)/g)].map((m) => m[1]));
  assert.equal(htmlVersions.size, 1);
  assert.deepEqual([...swVersions], [...htmlVersions]);
  for (const asset of ["src/calc.js", "src/data.js", "src/app.js", "styles.css"]) {
    assert.ok(html.includes(asset), `${asset} not loaded`);
    assert.ok(sw.includes(asset), `${asset} not precached`);
  }
});

test("strict CSP present and no inline script or event handlers", () => {
  assert.ok(html.includes("Content-Security-Policy"));
  assert.ok(html.includes("script-src 'self'"));
  assert.ok(!/<script(?![^>]*\bsrc=)/.test(html), "inline script found");
  assert.ok(!/\son\w+\s*=/.test(html), "inline event handler found");
  assert.ok(!/style="/.test(html), "inline style attribute would be CSP-blocked");
});

test("i18n dictionaries have identical keys in English and Urdu", () => {
  assert.deepEqual(Object.keys(data.I18N.ur).sort(), Object.keys(data.I18N.en).sort());
  for (const key of [...html.matchAll(/data-i18n="([^"]+)"/g)].map((m) => m[1])) {
    assert.ok(key in data.I18N.en, `missing i18n key ${key}`);
  }
});

test("manifest icons exist on disk", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.json"), "utf8"));
  assert.ok(manifest.icons.some((i) => i.sizes === "192x192"));
  assert.ok(manifest.icons.some((i) => i.sizes === "512x512"));
  assert.ok(manifest.icons.some((i) => i.purpose === "maskable"));
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(root, icon.src)), `missing ${icon.src}`);
  }
});
