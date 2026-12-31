# FasalMunafa — Product rationale

## Problem

Farmers commit most of a season's money before knowing whether the crop can
profit: seed, fertiliser, pesticide, irrigation, labour, machinery, land rent,
and often udhaar (credit) with markup. Paper khatas and ledger apps record
what happened. They rarely answer, before sowing:

- What price per maund do I need just to break even?
- What yield do I need at the expected mandi rate?
- How likely is a loss if yield or price drops?
- Which crop is safer on the same land this season?
- How do batai shares and udhaar markup change my real profit?

## Differentiation

Checked 31 December 2026. Existing products include voice-based digital
khata ledgers (e.g. KisaanKhata hackathon project, ZaraiOS early access),
hari/batai settlement ledgers, mandi ERP systems, and simple crop profit
calculators. FasalMunafa avoids head-on ledger competition and combines:

1. Pre-season planning instead of after-the-fact recording
2. Break-even price and yield
3. Monte Carlo risk simulation with probability of profit
4. Batai revenue/cost shares and udhaar markup in one model
5. Side-by-side crop scenario comparison
6. Urdu voice/phrase cost entry with a tested parser

## Target users

- Small/medium farmers deciding between crops before Rabi/Kharif sowing
- Hari/sharecroppers and landowners evaluating batai arrangements
- Agriculture students and extension workers demonstrating crop economics

## Non-goals

- Not a ledger, bank, lender, mandi, or marketplace
- No guaranteed profit or financial advice
- No live mandi prices until a reliable, dated source is integrated

## Success metrics (portfolio version)

- Demo usable without signup in under 60 seconds
- Calculation engine fully unit-tested
- Urdu parser accuracy reported on a labelled phrase set
- Live demo deployed (GitHub Pages) with screenshots in README
