# Gauge

**Evaluate a data deal before you pay for it.** Prototype by Atrikumar Dadhaniya: an interactive tool for deciding whether to evaluate and buy a market-data set: **pay only for the gap, fund the bet, lock the price early.**

All inputs are illustrative. It is not investment, legal or compliance advice.

## What it does

| Step | Question | What you see |
|---|---|---|
| 1 Gap check | Is there a gap worth paying for? | A sample basket mapped live through the free OpenFIGI API: what is already linked across venues vs across asset classes |
| 2 Value | What would we pay, at most? | Tagged sliders, a value waterfall, the walk-away price and a ±25% tornado |
| 3 Funding | Who owns each dollar? | Splits the 3-year average cost (after levers): firm tranche up to walk-away, the gap above it against sponsor pledges ($/yr), 1.5× late-joiner catch-up |
| 4 Negotiate | Which levers close the gap? | Scope, eval-fee credit, renewal cap, AI rights, history on exit → 3-year effective cost and a live zone gauge |
| Memo | | One printable page (Download as PDF) |

A sticky verdict bar (zone dial · walk-away · quoted fee · effective cost · one-line call) updates from every screen.

Navigation: sidebar steps (bottom tab bar on mobile), keys `1`–`5` for screens, and a command palette on `⌘K` / `Ctrl+K` (jump to a screen, type `750k` to set the fee, type `AAPL US` to add a ticker, switch presets, levers or theme). Dark mode by default; light mode from the sidebar. Every number is tagged **[S]** sourced, **[D]** derived from sourced data or **[A]** assumption. Sources and the live assumptions ledger are in the drawer on every tab.

## The zone rule

One rule, in `classify()` in `src/lib/model.ts`, drives the verdict bar, the gauge, every screen and the memo. Cost = 3-year average effective cost after the active levers.

| Zone | When |
|---|---|
| Buy (green) | cost ≤ walk-away |
| Buy, sponsored (blue) | cost > walk-away and sponsor pledges cover the whole gap |
| Reshape (amber) | neither, but with every lever on (at its slider setting) it would be Buy or Buy, sponsored |
| Walk (red) | even with every lever on, cost > walk-away + pledges |

When levers move the zone, a label shows it (for example `Reshape → Buy after levers`).

Demo: at the $0.60M quote with no levers the 3-year cost is $0.81M → Reshape. All five levers at default settings bring it to $0.49M → Buy, sponsored; with the scope cut at 40% it falls to $0.37M → Buy. At a $2M quote with no sponsors it stays Walk.

Tests: `npm test` (Node 22.6+).

Deep links: `/#gap`, `/#value`, `/#funding`, `/#negotiate`, `/#memo`.

## OpenFIGI route

`POST /api/figi` with `{ "jobs": [{ "idType", "idValue", "exchCode?", "marketSecDes?" }] }`, or `GET /api/figi` for the default basket.

- Calls OpenFIGI v3 `/mapping`, in batches of 10 jobs without a key and 100 with one.
- Retries on 429 (honouring `retry-after`) and 5xx (exponential backoff).
- A ticker pinned to one exchange is expanded through its share-class FIGI to find every venue it trades on.
- If OpenFIGI is unavailable, it falls back to `data/snapshot.json`; the UI then shows "snapshot pulled on <date>".
- `?mode=live` disables the fallback; `?mode=snapshot` serves only the snapshot.

Rebuild the snapshot while the dev server runs: `node scripts/build-snapshot.mjs`.

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000
```

Optional: set `OPENFIGI_API_KEY` in `.env.local` locally, or in the Vercel project's environment variables. It is never committed. Without it, the public limits apply (25 requests/min).

Stack: Next.js (app router) · TypeScript · Tailwind · Chart.js.
