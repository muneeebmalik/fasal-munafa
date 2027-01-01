# FasalMunafa 🌾

**Know your munafa before you sow.**

**[▶ Live demo](https://muneeebmalik.github.io/fasal-munafa/)**

[![CI](https://github.com/muneeebmalik/fasal-munafa/actions/workflows/ci.yml/badge.svg)](https://github.com/muneeebmalik/fasal-munafa/actions/workflows/ci.yml)

FasalMunafa is a pre-season crop profit, break-even, and risk planner for Pakistani farmers. Instead of recording expenses after the money is spent (a digital khata), it helps a farmer decide *before sowing*: which crop, on how much land, at what cost, and with how much risk.

> Demo figures are illustrative only. Enter your own costs, expected yield, and current mandi rate. This tool does not give financial advice.

## Why this is different

Digital khata/ledger apps for farmers already exist, including voice-based ones. FasalMunafa deliberately does **not** compete as another ledger. It focuses on the decision before the season:

- **Break-even analysis** — the minimum price per maund and minimum yield per acre needed to avoid a loss
- **Monte Carlo risk simulation** — 2,000 simulated seasons varying yield and price, showing probability of profit and bad/typical/good season outcomes, not just one hopeful number
- **Batai modelling** — revenue and cost shares for owner-farmers and hari/sharecroppers
- **Udhaar cost** — borrowed amount plus seasonal markup included in true profit
- **Crop scenario comparison** — save wheat vs cotton vs maize plans and compare profit, break-even, and risk side by side
- **Urdu voice cost entry** — say or type “khaad par paanch hazaar lagay” and the parser extracts amount + category

## Screenshots

Click any screenshot to open the live project.

### Planner

[![FasalMunafa planner](https://api.microlink.io?url=https%3A%2F%2Fmuneeebmalik.github.io%2Ffasal-munafa%2F%3Fv%3D13&screenshot=true&meta=false&embed=screenshot.url)](https://muneeebmalik.github.io/fasal-munafa/?v=13)

*Pick a crop, set acres, expected yield and mandi rate, and edit per-acre
costs — profit, ROI, break-even price/yield and the Monte Carlo risk
histogram update live. Urdu (اردو) RTL toggle, voice cost entry and
WhatsApp sharing are built in.*

### Full page

[![FasalMunafa full page](https://api.microlink.io?url=https%3A%2F%2Fmuneeebmalik.github.io%2Ffasal-munafa%2F%3Fv%3D13&screenshot=true&meta=false&embed=screenshot.url&screenshot.fullPage=true)](https://muneeebmalik.github.io/fasal-munafa/?v=13)

*The whole planner on one page: crop presets, cost heads, batai
(sharecropper) and udhaar (loan markup) modelling, sensitivity table,
saved-scenario comparison and shareable plan links. Works offline as an
installable PWA.*

## Features

- Crop presets (wheat, cotton/phutti, rice, maize, sugarcane) with editable illustrative figures
- Per-acre cost heads: seed, fertiliser, pesticide, irrigation, labour, machinery, land rent, other
- By-product income (e.g. bhusa/straw)
- Profit, profit per acre, ROI, break-even price, break-even yield
- Risk histogram with break-even line
- Save/compare scenarios in the browser (localStorage)
- Sensitivity table: profit when yield and price move ±10–20%
- Shareable plan links (whole plan encoded in the URL)
- Offline-first PWA: installable, works without internet after first visit
- Polished UI: animated gradient hero, glass cards, crop selection chips, sliders, dark mode, toast notifications, animated profit counter, scroll-reveal transitions (with reduced-motion support)
- Urdu (اردو) interface toggle with full RTL layout
- Cost breakdown chart (“where the money goes”) and one-tap WhatsApp plan sharing
- Export plan as JSON, print/PDF view
- Roman-Urdu phrase parser with unit tests; browser speech recognition (`ur-PK`) where available, typed fallback everywhere

## Run it

No build step and no dependencies.

```bash
npm start
# open http://localhost:8000
```

Or open `index.html` directly in a browser. For GitHub Pages, publish the repository root.

## Test it

```bash
npm test
npm run eval
```

Tests cover profit/break-even maths, batai shares, udhaar markup, reproducible Monte Carlo simulation, sensitivity analysis, and Roman-Urdu phrase parsing (21 frontend tests, 15 backend API tests). CI runs frontend tests, the parser evaluation, backend tests, and ESLint/Ruff lint checks on every push.

The Urdu parser is evaluated against a labelled set of 32 Roman-Urdu cost phrases in `data/urdu-phrases.json`: currently **32/32 exact matches** on amount and category. This is a small in-house set, not a real-world accuracy claim — expanding it with field recordings is on the roadmap.

## How the maths works

```text
Revenue        = acres × yield (maund/acre) × price (Rs/maund) + by-product income
Farmer revenue = revenue × revenue share %
Total cost     = acres × cost per acre × cost share % + borrowed × markup %
Profit         = farmer revenue − total cost
Break-even price = price at which profit = 0
Break-even yield = yield at which profit = 0
```

1 maund = 40 kg. Risk simulation draws yield and price from normal distributions around the user's estimates using a seeded RNG, so results are reproducible.

## Project structure

```text
index.html          UI
styles.css          styling (responsive + print)
src/calc.js         pure calculation engine + Urdu parser (browser + Node)
src/data.js         crop presets, cost labels, English/Urdu dictionaries
src/app.js          UI wiring, histogram, scenarios, voice entry
tests/              Node tests: calc/parser + static UI wiring audit
data/urdu-phrases.json  labelled parser benchmark phrases
scripts/eval-parser.js  parser accuracy evaluation
manifest.json, sw.js    offline PWA support
.github/workflows/ci.yml  CI: frontend/backend tests, parser evaluation, lint
.env.example            Backend environment variables (placeholders)
LICENSE                 MIT license
docs/PRODUCT.md     product rationale, competitors, roadmap
```

## Backend API

A FastAPI backend (MongoDB Atlas or SQLite) lives in [`backend/`](backend/README.md): calculate,
simulate, parse-Urdu, and saved-plans CRUD endpoints, with tests and a
Dockerfile. The frontend works without it; run the backend to save plans
server-side.

```bash
cd backend && pip install -r requirements.txt   # pinned; requirements-dev.txt adds tests/lint
uvicorn app.main:app --reload --port 8000   # docs at /docs
```

## Roadmap

- [x] Urdu script (اردو) interface toggle with RTL layout
- [ ] Punjabi voice phrases
- [x] Offline-first PWA
- [x] Urdu farm-phrase dataset + parser accuracy benchmark (32 phrases)
- [ ] Receipt photo OCR for input purchases
- [ ] Optional mandi price reference data with source + date shown
- [x] FastAPI backend with saved plans (MongoDB/SQLite, Docker, tests)
- [ ] Deploy backend + user accounts and shareable report links
- [ ] Expand phrase dataset with real field recordings and accents

## Limitations

- Preset figures are illustrative, not current market data.
- Speech recognition quality depends on browser, accent, and noise; always confirm parsed entries.
- Simulation is a risk illustration based on user assumptions, not a forecast.

## License

MIT — see [LICENSE](LICENSE).

## Author

Built by [Muneeb Asif](https://github.com/muneeebmalik), BS Computer Science graduate, as part of a portfolio of practical, well-documented software projects.
