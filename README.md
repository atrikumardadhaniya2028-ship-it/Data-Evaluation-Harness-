# Gauge

**Evaluate a data deal before you pay for it.** Prototype by Atrikumar Dadhaniya: an interactive tool for deciding whether to evaluate and buy a market-data set: **pay only for the gap, fund the bet, lock the price early.**

Instrument data is live from OpenFIGI; value, fee and funding inputs are editable assumptions. It is not investment, legal or compliance advice.

## What it does

| Step | Question | What you see |
|---|---|---|
| 1 Gap check | Is there a gap worth paying for? | Your own instruments, mapped live through the free OpenFIGI API: FIGIs, security type, venues, what is linked across venues vs across asset classes |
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

Demo (defaults match the written case response): a $0.43M walk-away, a $425K quote and the two price-lock terms (fee credited to year 1, renewals capped) give a 3-year cost of $0.54M → Buy, sponsored; the max prepaid fee is $0.12M credited ($0.06M without the credit). With no terms it is $0.62M → Reshape; with all five, $0.35M → Buy. At a $2M quote with no sponsors it stays Walk.

## Step 1: your instrument sheet

Nothing is pre-loaded. On the Gap check screen:

- **Upload** a `.csv` (papaparse) or `.xlsx` (SheetJS, first sheet) by drag-and-drop or click. **Template CSV / XLSX** download the column layout (also at [`public/templates/gauge-instrument-template.csv`](public/templates/gauge-instrument-template.csv)). **Load starter basket** fills the same 26 public instruments.
- Columns: `id_type, id_value, exch_code, market_sector, asset_class, name, underlying_id_type, underlying_id_value, underlying_exch_code, relationship, notes`. Only `id_value` is required; `id_type` is auto-detected when blank. Common aliases (`isin`, `ticker`, `exchange`, `class`, `underlying`…) are accepted, in any order. Up to 500 rows.
- **Preview and edit**: every cell is editable; add or delete rows. Rows that fail validation show their error and are skipped by the run; rows with no `id_value` are skipped at upload and listed.
- **Run**: every valid row and every declared underlying becomes one unique OpenFIGI lookup. The client sends batches to `/api/figi`, shows a progress bar, waits out 429s (the server returns `retryAfterMs`) and resends only those lookups. Edited rows re-run; unchanged ones are kept. Each row ends **Mapped**, **Multiple matches** (more than one share class) or **Not found**.

Results, all computed from the sheet + OpenFIGI's response:

1. **Venue links**: rows whose share-class FIGI spans more than one exchange (in OpenFIGI's listings or across rows of your sheet) are linked for free.
2. **Cross-asset**: for rows with a declared underlying, the link resolves natively only if the two share a share-class or composite FIGI. Reported as "declared links resolved natively: X of Y".
3. **Coverage gap**: rows OpenFIGI could not find.

KPI tiles, a bar chart by asset class, a filterable results table and a results CSV export; the conclusion sentence, the verdict bar and the memo use the same numbers. OpenFIGI identifies instruments; it does not link derivatives, ADRs or ETFs to underlyings. Those links are what the vendor must prove.

The sheet and results are saved in the browser (localStorage). Public identifiers only.

**Downstream steps follow the data.** The Value step counts only the share of links free OpenFIGI can't supply: (declared links not resolved natively + rows not found) ÷ (declared links + rows not found). Cost avoided, research time and fewer errors are multiplied by that share; exchange fees and integration are not. So the walk-away price, zone, funding split, negotiation ceiling and memo all move when the sheet or its results change. With no run yet, the full in-house build is counted. If everything resolves natively, the share is 0% and the deal walks.

Tests: `npm test` (Node 22.6+).

Deep links: `/#gap`, `/#value`, `/#funding`, `/#negotiate`, `/#memo`.

## OpenFIGI route

`POST /api/figi` with `{ "jobs": [{ "idType", "idValue", "exchCode?", "marketSecDes?" }] }` (up to 100 per call), or `GET /api/figi?q=AAPL US,US0378331005,ESH7 Index` (comma-separated identifiers, same auto-detection as the UI).

- Calls OpenFIGI v3 `/mapping`, in batches of 10 jobs without a key and 100 with one.
- Retries on 429 (honouring `retry-after`) and 5xx (exponential backoff). If OpenFIGI is still rate-limiting, the remaining jobs come back `retryable` with `retryAfterMs`, and the client resends them.
- Each result carries `match: "single" | "multiple"` (multiple = the identifier hit more than one share class).
- A lookup that returns one listing (a ticker pinned to one exchange, a FIGI, CUSIP or SEDOL) is expanded through its share-class FIGI to find every venue the share trades on.
- If OpenFIGI is unavailable, identifiers held in `data/snapshot.json` fall back to it; the UI then shows "snapshot pulled on <date>". Others are reported as unavailable.
- `?mode=live` disables the fallback; `?mode=snapshot` serves only the snapshot.

Refresh the snapshot while the dev server runs: `node scripts/build-snapshot.mjs`.

## Run locally

```bash
npm install
npm run dev          # http://localhost:3000
```

Optional: set `OPENFIGI_API_KEY` in `.env.local` locally, or in the Vercel project's environment variables. It is never committed. Without it, the public limits apply (25 requests/min).

Stack: Next.js (app router) · TypeScript · Tailwind · Chart.js.
