// Decision brief: every claim is derived from the live state, and its break-evens are consistent with the zone rule.
import assert from "node:assert/strict";
import { test } from "node:test";
import { blankRow, checkRow } from "../src/lib/basket.ts";
import { jobKey } from "../src/lib/figi-types.ts";
import { analyse, vendorShare } from "../src/lib/linkage.ts";
import { buildBrief } from "../src/lib/brief.ts";
import { prepaid } from "../src/lib/prepaid.ts";
import { PRESETS, DEFAULT_SPONSORS, DEFAULT_LEVERS, allLeversOn, noLevers, valueLines, verdict } from "../src/lib/model.ts";

const ok = (key, sc, comp) => ({ key, status: "ok", match: "single", source: "live", listings: 2, venues: ["US", "UN"], linkedVenues: ["US", "UN"], primary: { figi: key, exchCode: "US", shareClassFIGI: sc, compositeFIGI: comp, securityType: "Common Stock", securityType2: "Common Stock", marketSector: "Equity" }, shareClassFIGIs: [sc], compositeFIGIs: [comp] });

function state(nLinks, nativeLinks, fee = 600_000, levers = DEFAULT_LEVERS) {
  const rows = [];
  const res = {};
  for (let i = 0; i < nLinks; i++) {
    const und = { id_value: `UND${i} US` };
    const adr = blankRow({ id_type: "TICKER", id_value: `ADR${i} US`, asset_class: "ADR", underlying_id_type: "TICKER", underlying_id_value: und.id_value });
    rows.push(adr);
    const ka = jobKey(checkRow(adr).job);
    const ku = jobKey(checkRow(adr).underlying);
    res[ka] = ok(ka, i < nativeLinks ? `SC${i}` : `SCA${i}`, `CA${i}`);
    res[ku] = ok(ku, `SC${i}`, `CU${i}`);
  }
  const gap = analyse(rows, res);
  const vendor = vendorShare(gap);
  const inputs = PRESETS.cautious;
  const lines = valueLines(inputs, vendor?.share ?? 1);
  const { verdict: v, fund, three } = verdict(lines.walkAway, fee, DEFAULT_SPONSORS, levers);
  const prepay = prepaid({ p: 0.5, walkAway: lines.walkAway, negotiatedCost: v.effective, inputs, credited: levers.creditOn, evalFee: levers.evalFee, sponsors: DEFAULT_SPONSORS });
  return buildBrief({ gap, vendor, inputs, lines, fee, sponsors: DEFAULT_SPONSORS, levers, verdict: v, fund, three, prepay });
}

test("brief reads the live gap and ranks levers by saving", () => {
  const b = state(10, 1);
  assert.equal(b.ready, true);
  assert.equal(b.proof.length, 9);
  assert.match(b.summary[0], /resolves only 1 of 10 declared cross-asset links/);
  for (let i = 1; i < b.levers.length; i++) assert.ok(b.levers[i - 1].saving >= b.levers[i].saving);
  assert.ok(b.actions.length >= 3 && b.stages.length === 3);
});

test("minimal lever set is the shortest ranked prefix that reaches Buy", () => {
  const b = state(10, 1);
  assert.equal(b.zone, "amber");
  assert.ok(b.minimalSet && b.minimalSet.length > 0);
  const last = b.minimalSet.at(-1);
  assert.ok(["green", "blue"].includes(last.zone));
  if (b.minimalSet.length > 1) assert.ok(!["green", "blue"].includes(b.minimalSet.at(-2).zone));
});

test("break-even fees sit exactly on the zone boundary", () => {
  const b = state(10, 1);
  const w = valueLines(PRESETS.cautious, 0.9).walkAway;
  const z = (f, l) => verdict(w, f, DEFAULT_SPONSORS, l).verdict.zone;
  const buy = (zn) => zn === "green" || zn === "blue";
  assert.ok(buy(z(b.breakEven.feeNoLevers, noLevers(DEFAULT_LEVERS))) && !buy(z(b.breakEven.feeNoLevers + 1000, noLevers(DEFAULT_LEVERS))));
  const all = allLeversOn(DEFAULT_LEVERS);
  assert.ok(buy(z(b.breakEven.feeAllLevers, all)) && !buy(z(b.breakEven.feeAllLevers + 1000, all)));
  assert.ok(b.breakEven.feeAllLevers > b.breakEven.feeNoLevers);
});

test("proof gate: delivering exactly that many links keeps the deal alive with all levers", () => {
  const b = state(10, 1);
  const n = b.breakEven.proofNeeded;
  assert.ok(n > 0 && n <= 9);
  const all = allLeversOn(DEFAULT_LEVERS);
  const zoneFor = (links) => verdict(valueLines(PRESETS.cautious, links / 10).walkAway, 600_000, DEFAULT_SPONSORS, all).verdict.zone;
  assert.ok(["green", "blue"].includes(zoneFor(n)));
  assert.equal(["green", "blue"].includes(zoneFor(n - 1)), false);
});

test("everything resolving natively walks, and the brief says so", () => {
  const b = state(5, 5);
  assert.equal(b.zone, "red");
  assert.match(b.headline, /^Walk/);
  assert.equal(b.minimalSet, null);
  assert.match(b.actions[0].action, /Decline/);
});

test("blueprint and risks follow the data, not a template", () => {
  const amber = state(10, 1);
  const red = state(5, 5);
  assert.deepEqual(amber.stages.map((s) => s.name), ["Stage 0 · Free diligence", "Stage 1 · Paid evaluation", "Stage 2 · Contract"]);
  assert.deepEqual(red.stages.map((s) => s.name), ["Stage 0 · Close out", "Stage 1 · Stay on free OpenFIGI", "Stage 2 · Reopen trigger"]);
  assert.match(amber.stages[0].steps[0], /map the 9 links/);
  // A term already won drops its risk; a term still open keeps it.
  const capped = state(10, 1, 600_000, { ...DEFAULT_LEVERS, capOn: true, historyOn: true });
  assert.ok(state(10, 1, 600_000, { ...DEFAULT_LEVERS, capOn: false }).risks.some((r) => r.risk === "Renewal creep"));
  assert.ok(!capped.risks.some((r) => r.risk === "Renewal creep" || r.risk === "Lock-in on exit"));
  assert.ok(capped.risks.some((r) => r.risk === "AI charges added later"));
  // Different fee, different numbers everywhere.
  const cheap = state(10, 1, 300_000);
  assert.notEqual(cheap.headline, amber.headline);
  assert.equal(cheap.zone === "amber", false);
});

test("memo carries the prepaid decision and the test thresholds", () => {
  const amber = state(10, 1);
  assert.equal(amber.testPlan.length, 4);
  assert.match(amber.testPlan[0].pass, /≤ 0\.5% field mismatches; ≥ 99% of the 500 links correct/);
  assert.match(amber.testPlan[1].check, /20 past dates/);
  assert.match(amber.testPlan[1].pass, /no look-ahead; delisted names included/);
  assert.ok(amber.summary.includes(amber.prepayRec));
  // Cheap quote → real surplus → a positive prepay cap in the recommendation.
  const cheap = state(10, 1, 200_000);
  assert.match(cheap.prepayRec, /^Prepay up to ~\$0\.\d\dM \(credited\) once Stage 0 confirms a cross-asset gap/);
  assert.match(cheap.prepayRec, /Worst case: fee \+ ≤ \$0\.06M staff time/);
  assert.match(state(5, 5).prepayRec, /^Don't prepay/);
});
