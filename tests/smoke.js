"use strict";
const { run, assert } = require("./smoke-common");
run(async (page, base) => {
  await page.goto(base + "/", { waitUntil: "networkidle2" });
  const before = await page.$eval("#profit", (el) => el.textContent.trim());
  assert(before.includes("Rs"), "profit shown, got " + before);
  await page.$eval("#acres", (el) => { el.value = "10"; el.dispatchEvent(new Event("input", { bubbles: true })); });
  await new Promise((r) => setTimeout(r, 600));
  const after = await page.$eval("#profit", (el) => el.textContent.trim());
  assert(after !== before, "profit updates when acres change: " + before + " -> " + after);
  await page.click("#langBtn");
  const dir = await page.evaluate(() => document.documentElement.dir);
  assert(dir === "rtl", "Urdu toggle switches to RTL, got " + dir);
  console.log("FasalMunafa smoke: profit", before, "->", after, "| RTL ok");
}).catch((e) => { console.error(e); process.exit(1); });
