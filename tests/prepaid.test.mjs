// Prepaid-fee decision: the reviewer's worked example and its sensitivities.
import assert from "node:assert/strict";
import { test } from "node:test";
import { maxFeeCredited, maxFeeUncredited, prepaid, staffTime } from "../src/lib/prepaid.ts";
import { DEFAULT_SPONSORS, PRESETS } from "../src/lib/model.ts";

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
