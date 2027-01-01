"use strict";
/* Browser smoke test: serves the project locally and drives headless Chrome
   through the critical user journey. Requires puppeteer-core and a Chrome
   binary (CHROME_PATH env, or google-chrome on PATH as in GitHub Actions). */
const http = require("http");
const fs = require("fs");
const path = require("path");
const puppeteer = require("puppeteer-core");

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg" };

function serve(root) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const urlPath = decodeURIComponent(req.url.split("?")[0]);
      const file = path.join(root, urlPath === "/" ? "index.html" : urlPath);
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404); res.end("not found"); return;
      }
      res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, "127.0.0.1", () => resolve(srv));
  });
}

async function run(journey) {
  const root = path.join(__dirname, "..");
  const srv = await serve(root);
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await puppeteer.launch({
    executablePath: process.env.CHROME_PATH || "/usr/bin/google-chrome",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  try {
    await journey(page, base);
    if (errors.length) throw new Error("Page errors: " + errors.join("; "));
    console.log("SMOKE PASS");
  } finally {
    await browser.close();
    srv.close();
  }
}

function assert(cond, msg) { if (!cond) throw new Error("Smoke assertion failed: " + msg); }

module.exports = { run, assert };
