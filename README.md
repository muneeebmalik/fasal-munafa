# FasalMunafa

Know your munafa before you sow.

**[Live demo](https://muneeebmalik.github.io/fasal-munafa/)**

[![CI](https://github.com/muneeebmalik/fasal-munafa/actions/workflows/ci.yml/badge.svg)](https://github.com/muneeebmalik/fasal-munafa/actions/workflows/ci.yml)

> The figures in the demo are illustrative. Put in your own costs,
> expected yield, and the current mandi rate. This is a planning tool,
> not financial advice.

## Why this exists

Ledger apps for farmers already exist, including voice-based ones. They
record money after it has been spent. FasalMunafa is about the decision
before the season starts. Is this crop worth sowing on this land? At what
mandi price do I break even? If the yield drops, how likely is a loss?

Two local realities shape the maths. In batai, the landowner and the
sharecropper split revenue and costs by an agreed share, so each side has
a different profit on the same field. And udhaar, borrowed money with a
seasonal markup, quietly eats into whatever the crop earns. Both are in
the calculation, not bolted on afterwards.

[![FasalMunafa planner](docs/screenshots/home.jpg)](https://muneeebmalik.github.io/fasal-munafa/)

## What you can work out with it

Pick a crop preset (wheat, cotton, rice, maize, sugarcane), set your
acres, expected yield, and mandi rate, then edit the per-acre costs. Seed,
fertiliser, pesticide, irrigation, labour, machinery, land rent. Profit,
profit per acre, ROI, break-even price per maund, and break-even yield
update as you type.

A single profit number is optimistic by nature, so the planner also runs
a Monte Carlo simulation: 2,000 seasons with yield and price drawn from
distributions around your estimates. You get the probability of making a
profit and what a bad, typical, and good season look like. The random
generator is seeded, so the same plan always produces the same result and
the simulation can be tested.

Save a few plans and compare crops side by side, with a sensitivity table
showing what happens when yield or price moves. Plans can be shared as a
link with the whole plan encoded in the URL, sent on WhatsApp, exported as
JSON, or printed. After the first visit it works offline as an installable
PWA.

## Urdu in, numbers out

Costs can be spoken or typed in Roman Urdu. Say "khaad par paanch hazaar
lagay" and the parser pulls out the amount and the cost category. There
is a full Urdu interface with RTL layout too.

How good is the parser? It is tested against a labelled set of 32 cost
phrases in `data/urdu-phrases.json` and currently matches all 32 on amount
and category. That is a small set I wrote myself, so treat it as a
regression test, not a real-world accuracy claim. Parsed entries are
always shown for confirmation before they change your plan. Speech
recognition uses the browser's `ur-PK` support where available, with
typing as the fallback everywhere.

## The maths

```text
Revenue          = acres x yield (maund/acre) x price (Rs/maund) + by-product income
Farmer revenue   = revenue x revenue share %
Total cost       = acres x cost per acre x cost share % + borrowed x markup %
Profit           = farmer revenue - total cost
Break-even price = price at which profit = 0
Break-even yield = yield at which profit = 0
```

One maund is 40 kg. The engine in `src/calc.js` is a pure module that
runs in the browser and in Node, which is how the tests exercise it.

## Backend, optional

The planner works fully without a server. An optional FastAPI backend
offers calculate, simulate, parse-Urdu, and saved-plans endpoints, with
rate limits, payload caps, restricted CORS, and an API key guarding saved
plans. Storage is MongoDB Atlas or SQLite.

## Running it

The frontend has no runtime dependencies, and the committed files run as
they are on GitHub Pages. There is one build step, and it only matters
when editing: the dashboard source lives in `src/modules/`, and
`npm run build` concatenates those modules into the committed
`src/app.js` that the page loads. Edit a module, run the build, and
commit both files.

```bash
npm start
npm test
npm run eval
npm run build
```

`npm run eval` runs the Urdu parser against its 32 labelled phrases. Tests
cover the profit and break-even maths, batai shares, udhaar markup, the
seeded simulation, sensitivity analysis, and phrase parsing. 22 frontend
tests, 19 backend tests. Both suites also check their calculation engine
against the same shared cases in `tests/calc-cases.json`, so the browser
and backend maths cannot drift apart quietly. CI runs all of it on every
push.

Backend, if you want it:

```bash
cd backend
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Author

Built by Muneeb Asif, BS Computer Science, IISAT Gujranwala. MIT licensed,
see [LICENSE](LICENSE).
