# FasalMunafa

FasalMunafa is a pre-season crop profit, break-even, and risk planner that
helps Pakistani farmers decide before sowing: which crop, on how much land,
at what cost, and with how much risk. It brings break-even analysis, Monte
Carlo risk simulation, batai (sharecropping) and udhaar (borrowed money)
modelling, and Urdu voice cost entry together in one planner, so the
decision is made with numbers instead of hope.

**Know your munafa before you sow.**

**[▶ Live demo](https://muneeebmalik.github.io/fasal-munafa/)**

[![CI](https://github.com/muneeebmalik/fasal-munafa/actions/workflows/ci.yml/badge.svg)](https://github.com/muneeebmalik/fasal-munafa/actions/workflows/ci.yml)

> Demo figures are illustrative only. Enter your own costs, expected yield,
> and current mandi rate. This tool does not give financial advice.

## Table of Contents

1. [Explore the screenshots](#product-tour)
2. [See the engineering](#engineering-highlights)
3. [Live demo](https://muneeebmalik.github.io/fasal-munafa/)
4. [Source code](https://github.com/muneeebmalik/fasal-munafa)
5. [About the author](#about-the-author)

## The problem it addresses

Digital khata and ledger apps for farmers already exist, including
voice-based ones — but they record expenses after the money is spent. The
harder decision happens before the season: is this crop worth sowing at all,
at what price does it break even, and how likely is a loss if yield or the
mandi rate falls? FasalMunafa deliberately does not compete as another
ledger. It focuses on that pre-season decision, including the realities of
batai shares and udhaar markup that decide a farmer's true profit.

## What users can do

| Capability | What it delivers |
| --- | --- |
| **Break-even analysis** | The minimum price per maund and minimum yield per acre needed to avoid a loss, alongside profit, profit per acre, and ROI. |
| **Monte Carlo risk simulation** | 2,000 simulated seasons varying yield and price, showing probability of profit and bad / typical / good season outcomes — not just one hopeful number. |
| **Batai modelling** | Revenue and cost shares for owner-farmers and hari/sharecroppers, so each side sees its own profit. |
| **Udhaar cost** | Borrowed amount plus seasonal markup included in true profit. |
| **Crop scenario comparison** | Save wheat vs cotton vs maize plans and compare profit, break-even, and risk side by side, with a sensitivity table for yield and price moves. |
| **Urdu voice cost entry** | Say or type "khaad par paanch hazaar lagay" and the parser extracts the amount and cost category; full Urdu (اردو) RTL interface included. |
| **Sharing and offline use** | Shareable plan links with the whole plan encoded in the URL, one-tap WhatsApp sharing, JSON export, print/PDF view, and an installable offline-first PWA. |

## A complete planning workflow

1. **Choose the crop.** Pick a preset (wheat, cotton/phutti, rice, maize,
   sugarcane) and edit its illustrative figures.
2. **Set the plan.** Acres, expected yield, mandi rate, and per-acre costs —
   seed, fertiliser, pesticide, irrigation, labour, machinery, land rent —
   typed, slid, or spoken in Urdu.
3. **See the decision.** Profit, ROI, break-even price and yield, and the
   Monte Carlo risk histogram update live.
4. **Compare scenarios.** Save plans and compare crops side by side, with
   batai shares and udhaar cost included.
5. **Share the plan.** Send it on WhatsApp or as a link, export it, or print
   it — and keep using the planner offline after the first visit.

## Product tour

Click any screenshot to open the live project.

### 1. Planner

The whole pre-season decision on one full-window screen.

[![FasalMunafa planner](docs/screenshots/home.jpg)](https://muneeebmalik.github.io/fasal-munafa/?v=13)

*Pick a crop, set acres, expected yield and mandi rate, and edit per-acre
costs — profit, ROI, break-even price/yield and the Monte Carlo risk
histogram update live. Urdu (اردو) RTL toggle, voice cost entry and
WhatsApp sharing are built in.*

## Engineering highlights

### Decision maths, not a ledger

The calculation engine is a pure, tested module: revenue, farmer share,
total cost including udhaar markup, profit, and break-even price and yield
(1 maund = 40 kg). Risk simulation draws yield and price from normal
distributions around the user's estimates using a seeded RNG, so results are
reproducible and testable.

### Urdu voice, evaluated honestly

The Roman-Urdu phrase parser is evaluated against a labelled set of 32 cost
phrases in `data/urdu-phrases.json`: currently **32/32 exact matches** on
amount and category. That is a small in-house set, not a real-world accuracy
claim. Browser speech recognition (`ur-PK`) is used where available, with a
typed fallback everywhere, and parsed entries are always shown for
confirmation.

### Controlled, secure backend

An optional FastAPI backend (MongoDB Atlas or SQLite) provides calculate,
simulate, parse-Urdu, and saved-plans CRUD endpoints, with rate limits,
payload caps, restricted CORS, security headers, and an API key guarding
saved plans. The frontend works fully without it.

### Product interface and repeatable delivery

The planner is a full-window, offline-first PWA with a distinct agriculture
theme, a professional EN | اردو toggle with full RTL layout, dark mode, and
reduced-motion support. Every push runs frontend tests, the parser
evaluation, backend tests, and lint checks in GitHub Actions.

## Architecture at a glance

```mermaid
flowchart LR
    Farmer --> Planner[Planner PWA]
    Planner --> Engine[Calculation Engine]
    Engine --> Risk[Monte Carlo Risk Simulation]
    Planner --> Voice[Urdu Voice Parser]
    Planner --> API[FastAPI Backend]
    API --> DB[(MongoDB / SQLite)]
```

### Planning flow

```mermaid
flowchart LR
    Crop[Choose Crop] --> Costs[Costs, Yield, Mandi Rate]
    Costs --> BreakEven[Profit and Break-Even]
    BreakEven --> Simulation[2,000 Simulated Seasons]
    Simulation --> Compare[Compare and Share]
```

### How the maths works

```text
Revenue          = acres × yield (maund/acre) × price (Rs/maund) + by-product income
Farmer revenue   = revenue × revenue share %
Total cost       = acres × cost per acre × cost share % + borrowed × markup %
Profit           = farmer revenue − total cost
Break-even price = price at which profit = 0
Break-even yield = yield at which profit = 0
```

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | JavaScript, HTML/CSS, offline-first PWA |
| Engine | Pure calculation module, seeded Monte Carlo simulation |
| Voice | Browser speech recognition (`ur-PK`), Roman-Urdu phrase parser |
| API | Python, FastAPI, Pydantic |
| Database | MongoDB Atlas / SQLite |
| Deployment and automation | Docker, GitHub Actions, GitHub Pages |

## What this project demonstrates

| Skill area | Concrete work in the repository |
| --- | --- |
| **Product thinking** | A differentiated pre-season planner instead of another expense ledger, shaped around batai and udhaar. |
| **Algorithms** | Break-even solving, seeded Monte Carlo simulation, and sensitivity analysis. |
| **Applied NLP** | Roman-Urdu cost-phrase parsing with a labelled evaluation set and honest accuracy reporting. |
| **Full-stack development** | Offline PWA frontend, authenticated saved-plans API, and shareable plan links. |
| **Delivery and maintainability** | Modular code, automated tests, parser evaluation, linting, and CI on every push. |

## About the author

FasalMunafa is built by Muneeb Asif, BS Computer Science, IISAT Gujranwala,
as part of a portfolio of practical, well-documented software projects.

## Run locally

No build step and no dependencies for the frontend.

```bash
npm start          # http://localhost:8000
npm test           # 21 frontend tests
npm run eval       # Urdu parser evaluation (32 phrases)
npm run build      # rebuild src/app.js from src/modules/

# Backend (optional; the frontend works without it)
cd backend
pip install -r requirements.txt   # pinned; requirements-dev.txt adds tests/lint
uvicorn app.main:app --reload --port 8000   # docs at /docs
```

Or open `index.html` directly in a browser. For GitHub Pages, publish the
repository root. Tests cover profit/break-even maths, batai shares, udhaar
markup, reproducible Monte Carlo simulation, sensitivity analysis, and
Roman-Urdu phrase parsing (21 frontend tests, 15 backend API tests).

## Project structure

```text
index.html          UI
styles.css          styling (responsive + print)
src/calc.js         pure calculation engine + Urdu parser (browser + Node)
src/data.js         crop presets, cost labels, English/Urdu dictionaries
src/modules/        UI source modules (core/charts, share/update, scenarios, Urdu/events)
src/app.js          generated bundle (npm run build) — edit modules, not this file
scripts/build.js    concatenates src/modules into src/app.js
tests/              Node tests: calc/parser + static UI wiring audit
data/urdu-phrases.json  labelled parser benchmark phrases
scripts/eval-parser.js  parser accuracy evaluation
manifest.json, sw.js    offline PWA support
backend/            FastAPI API (calculate, simulate, parse-Urdu, saved plans)
.env.example        Backend environment variables (placeholders)
LICENSE             MIT license
docs/PRODUCT.md     product rationale, competitors, roadmap
```

## License

MIT — see [LICENSE](LICENSE).
