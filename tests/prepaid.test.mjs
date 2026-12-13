// Prepaid-fee decision: the reviewer's worked example and its sensitivities.
import assert from "node:assert/strict";
import { test } from "node:test";
import { maxFeeCredited, maxFeeUncredited, prepaid, staffTime } from "../src/lib/prepaid.ts";
import { CATCH_UP, DEFAULT_FEE, DEFAULT_LEVERS, DEFAULT_SPONSORS, PRESETS, valueLines, verdict } from "../src/lib/model.ts";
import { TEST_THRESHOLDS } from "../src/lib/prepaid.ts";

const near = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) < tol, `${a} ≈ ${b}`);
const M = (x) => `$${(x / 1e6).toFixed(3)}M`;

test("p = 0.5, surplus $0.18M, staff $0.06M → $0.12M with credit, $0.06M without", () => {
  const c = maxFeeCredited(0.5, 180_000, 60_000);
  const u = maxFeeUncredited(0.5, 180_000, 60_000);
  console.log(`  RESULT p=0.5: with credit ${M(c)}, without ${M(u)}`);
  near(c, 120_000);
  near(u, 60_000);
  near(c / u, 2); // the credit doubles it
});

test("p = 0.3 → lower max fee, both ways", () => {
  const c = maxFeeCredited(0.3, 180_000, 60_000);
  const u = maxFeeUncredited(0.3, 180_000, 60_000);
  console.log(`  RESULT p=0.3: with credit ${M(c)}, without ${M(u)}`);
  assert.ok(c < 120_000 && u < 60_000);
  near(c, (0.3 * 180_000) / 0.7 - 60_000);
  near(u, 0.3 * 180_000 - 0.7 * 60_000);
});

test("staff time from the cautious inputs: about $0.06M if run, $0.02M if killed at day 30", () => {
  const s = staffTime(PRESETS.cautious);
  console.log(`  RESULT staff: full ${M(s.full)}, killed at day 30 ${M(s.killed)}`);
  near(s.full, 0.25 * 75_000 + 2 * 20 * 1_040); // $60,350
  near(s.killed, 18_750);
});

test("live wiring: surplus counts walk-away + sponsor pledges; firm up to max, sponsors above", () => {
  // Pledges $85K + $60K + $25K = $170K/yr. Walk-away $0.40M + $0.17M − cost $0.51M = $0.06M/yr → S = $0.18M.
  const base = { p: 0.5, walkAway: 400_000, negotiatedCost: 510_000, inputs: PRESETS.cautious, evalFee: 150_000, sponsors: DEFAULT_SPONSORS };
  const r = prepaid({ ...base, credited: true });
  console.log(`  RESULT live: S ${M(r.surplus)} (pledges ${M(r.pledged)}), max ${M(r.max)} credited, firm ${M(r.firmPays)}, sponsors ${M(r.aboveMax)}`);
  near(r.pledged, 170_000);
  near(r.surplus, 180_000);
  near(r.max, 180_000 - 60_350);
  near(r.firmPays, r.max);
  near(r.sponsorRows.reduce((a, x) => a + x.pay, 0), 150_000 - r.max);
  near(r.worstCase, 150_000 + 60_350);
  // Without the pledges the same deal has no surplus: nothing to prepay.
  const alone = prepaid({ ...base, credited: true, sponsors: [] });
  assert.ok(alone.surplus < 0);
  assert.equal(alone.max, 0);
  assert.equal(alone.unowned, 150_000);
  // The credit lever off lowers the max.
  assert.ok(prepaid({ ...base, credited: false }).max < r.max);
});

test("cautious numbers match the written case response", () => {
  const v = valueLines(PRESETS.cautious); // full build, before the live Gap check scales it
  const r2 = (x) => Math.round(x / 1e4) / 100; // $M to 2 dp
  assert.deepEqual([r2(v.costAvoided), r2(v.researchTime), r2(v.fewerErrors), r2(-v.exchangeFees), r2(-v.integration), r2(v.walkAway)], [0.3, 0.25, 0.03, 0.1, 0.05, 0.43]);
  assert.equal(r2(staffTime(PRESETS.cautious).full), 0.06);
  assert.deepEqual([r2(maxFeeUncredited(0.5, 180_000, staffTime(PRESETS.cautious).full)), r2(maxFeeCredited(0.5, 180_000, staffTime(PRESETS.cautious).full))], [0.06, 0.12]);
  assert.deepEqual(DEFAULT_SPONSORS.map((x) => x.units), ["Systematic Futures, Options", "Systematic Equities, Equity Arbitrage", "Convertibles"]);
  assert.equal(CATCH_UP, 1.5);
  const T = TEST_THRESHOLDS;
  assert.deepEqual([T.day30.mismatchMax, T.day30.sample, T.day30.correctMin, T.day45.pastDates, T.day45.correctMin, T.day60.backtestSpeedup], [0.005, 500, 0.99, 20, 0.99, 0.5]);
});

test("default state reproduces the case response headline figures", () => {
  const lines = valueLines(PRESETS.cautious, 1); // every cross-asset link needs the vendor
  const { verdict: v, fund } = verdict(lines.walkAway, DEFAULT_FEE, DEFAULT_SPONSORS, DEFAULT_LEVERS);
  const r = prepaid({ p: 0.5, walkAway: lines.walkAway, negotiatedCost: v.effective, inputs: PRESETS.cautious, credited: DEFAULT_LEVERS.creditOn, evalFee: DEFAULT_LEVERS.evalFee, sponsors: DEFAULT_SPONSORS });
  const r2 = (x) => Math.round(x / 1e4) / 100;
  console.log(`  RESULT default: walk-away ${M(lines.walkAway)}, 3-yr cost ${M(v.effective)} (${v.zone}), S ${M(r.surplus)}, prepay ${M(r.withCredit)} credited / ${M(r.withoutCredit)} not, firm tranche ${M(fund.firm)}`);
  assert.equal(r2(lines.walkAway), 0.43);
  assert.equal(r2(r.surplus), 0.18);
  assert.equal(r2(r.withCredit), 0.12);
  assert.equal(r2(r.withoutCredit), 0.06);
  assert.equal(r2(fund.firm), 0.43); // firm pays up to walk-away; sponsors the rest
  assert.equal(r2(r.staff.full), 0.06);
  assert.equal(v.zone, "blue"); // Buy, sponsored on the default terms
  assert.equal(v.baselineZone, "amber"); // reshape without them
});
