// Zone rule tests. Run: npm test
// One rule, used everywhere: cost = 3-year average effective cost after active levers.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DEFAULT_LEVERS, DEFAULT_SPONSORS, PRESETS, allLeversOn, classify, fmtM, valueLines, verdict, zoneChange } from "../src/lib/model.ts";

const W = valueLines(PRESETS.cautious).walkAway; // $429,260
const run = (fee, levers, sponsors = DEFAULT_SPONSORS) => verdict(W, fee, sponsors, levers);
const show = (name, r) =>
  console.log(
    `  ${name.padEnd(46)} cost ${fmtM(r.verdict.effective)}  walk-away ${fmtM(W)}  pledges ${fmtM(r.verdict.pledged)}  → ${r.verdict.zone.toUpperCase()}` +
      (zoneChange(r.verdict) ? `  [${zoneChange(r.verdict)}]` : ""),
  );

test("1. fee $0.60M, no levers → amber (Reshape)", () => {
  const r = run(600_000, DEFAULT_LEVERS);
  show("fee $0.60M, no levers", r);
  assert.equal(r.verdict.zone, "amber");
  assert.ok(r.verdict.effective > r.verdict.ceiling, "cost is above walk-away + pledges");
  assert.ok(r.verdict.allLevers <= r.verdict.ceiling, "levers can bring it into range");
});

test("2. fee $0.60M, all levers (scope cut 40%) → green (Buy)", () => {
  const r = run(600_000, allLeversOn({ ...DEFAULT_LEVERS, scopeCut: 40 }));
  show("fee $0.60M, all levers, scope −40%", r);
  assert.equal(r.verdict.zone, "green");
  assert.ok(r.verdict.effective <= W);
  assert.equal(zoneChange(r.verdict), "Reshape → Buy after levers");
});

test("2b. fee $0.60M, all levers at default scope cut 20% → blue (Buy, sponsored)", () => {
  const r = run(600_000, allLeversOn(DEFAULT_LEVERS));
  show("fee $0.60M, all levers, scope −20% (default)", r);
  assert.equal(r.verdict.zone, "blue");
  assert.equal(zoneChange(r.verdict), "Reshape → Buy, sponsored after levers");
});

test("3. fee $2M, all levers, no sponsors → red (Walk)", () => {
  const r = run(2_000_000, allLeversOn(DEFAULT_LEVERS), []);
  show("fee $2.00M, all levers, no sponsors", r);
  assert.equal(r.verdict.zone, "red");
  assert.equal(r.verdict.pledged, 0);
});

test("Funding splits the same 3-year cost the zone uses", () => {
  for (const [fee, levers] of [
    [600_000, DEFAULT_LEVERS],
    [600_000, allLeversOn(DEFAULT_LEVERS)],
    [2_000_000, DEFAULT_LEVERS],
    [300_000, DEFAULT_LEVERS],
  ]) {
    const { fund, verdict: v } = run(fee, levers);
    assert.equal(fund.cost, v.effective);
    assert.ok(Math.abs(fund.firm + fund.gap - fund.cost) < 1e-6, "firm + gap = cost");
    assert.equal(fund.sponsored, v.effective <= v.ceiling);
  }
});

test("Rule boundaries (classify)", () => {
  // cost, walk-away, pledges, all-levers cost
  assert.equal(classify(400, 400, 0, 400), "green"); // exactly at walk-away
  assert.equal(classify(401, 400, 0, 300), "amber"); // levers reach green
  assert.equal(classify(450, 400, 50, 450), "blue"); // pledges exactly cover the gap
  assert.equal(classify(451, 400, 50, 449), "amber"); // levers reach blue
  assert.equal(classify(500, 400, 50, 451), "red"); // even all levers miss
});
