/**
 * Evaluate the Roman-Urdu cost parser against the labelled phrase set.
 * Usage: npm run eval
 */
const fs = require("node:fs");
const path = require("node:path");
const { parseUrduCostPhrase } = require("../src/calc.js");

const phrases = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "data", "urdu-phrases.json"), "utf8"),
);

let amountCorrect = 0;
let categoryCorrect = 0;
let bothCorrect = 0;

for (const phrase of phrases) {
  const parsed = parseUrduCostPhrase(phrase.text);
  const amountOk = parsed.amount === phrase.amount;
  const categoryOk = parsed.category === phrase.category;
  if (amountOk) amountCorrect += 1;
  if (categoryOk) categoryCorrect += 1;
  if (amountOk && categoryOk) bothCorrect += 1;
  else {
    console.log(
      `MISS "${phrase.text}" expected ${phrase.amount}/${phrase.category}, got ${parsed.amount}/${parsed.category}`,
    );
  }
}

const pct = (n) => `${((n / phrases.length) * 100).toFixed(1)}%`;
console.log(`Phrases: ${phrases.length}`);
console.log(`Amount accuracy:   ${amountCorrect}/${phrases.length} (${pct(amountCorrect)})`);
console.log(`Category accuracy: ${categoryCorrect}/${phrases.length} (${pct(categoryCorrect)})`);
console.log(`Exact match:       ${bothCorrect}/${phrases.length} (${pct(bothCorrect)})`);
