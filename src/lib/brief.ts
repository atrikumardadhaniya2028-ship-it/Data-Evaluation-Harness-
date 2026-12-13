// The decision brief: turns the live state (sheet + OpenFIGI results + value, funding, levers)
// into insights, actions, a negotiation sheet, break-evens and a staged blueprint.
// Every sentence is built from computed numbers; nothing here is a fixed conclusion.
// It computes and explains numbers; it gives no legal or compliance judgement.

import type { Analysis, ResultRow, VendorShare } from "./linkage.ts";
import { TEST_THRESHOLDS, type Prepaid } from "./prepaid.ts";
import {
  MARKET_RENEWAL,
  ZONE_META,
  allLeversOn,
  classify,
  fmtK,
  fmtM,
  noLevers,
  threeYear,
  tornado,
  valueLines,
  verdict,
  type LeverKey,
  type Levers,
  type Sponsor,
  type ThreeYear,
  type ValueInputs,
  type ValueLines,
  type Verdict,
  type Zone,
  type FundingResult,
} from "./model.ts";

export interface BriefInput {
  gap: Analysis;
  vendor: VendorShare | null;
  inputs: ValueInputs;
  lines: ValueLines;
  fee: number;
  sponsors: Sponsor[];
  levers: Levers;
  verdict: Verdict;
  fund: FundingResult;
  three: ThreeYear;
  prepay: Prepaid;
}

export type Tone = "good" | "warn" | "bad" | "neutral";

export interface Insight {
  title: string;
  finding: string;
  soWhat: string;
  tone: Tone;
}

export interface Action {
  action: string;
  owner: string;
  when: string;
  measure: string;
  priority: "Now" | "Next" | "Before signing" | "Day 90";
}

export interface LeverRow {
  key: LeverKey;
  name: string;
  ask: string;
  saving: number; // $/yr on the 3-yr average, alone, from no levers
  cumulative: number; // 3-yr average after this and every lever above it
  zone: Zone;
}

export interface LinkTypeRow {
  type: string;
  declared: number;
  native: number;
  needs: number;
  sideMissing: number;
}

export interface Stage {
  name: string;
  window: string;
  cost: string;
  goal: string;
  steps: string[];
  exit: string[];
  stop: string[];
}

export interface TestStep {
  when: string;
  check: string;
  pass: string;
  ifFail: string;
}

export interface Risk {
  risk: string;
  signal: string;
  response: string;
}

export interface Brief {
  ready: boolean; // Gap check has results
  zone: Zone;
  headline: string;
  ask: string;
  summary: string[];
  insights: Insight[];
  linkTypes: LinkTypeRow[];
  proof: ResultRow[]; // rows the vendor must prove
  notFound: ResultRow[];
  multiple: ResultRow[];
  missingUnderlyings: ResultRow[];
  levers: LeverRow[];
  minimalSet: LeverRow[] | null; // smallest prefix of ranked levers that reaches Buy
  breakEven: {
    feeNoLevers: number | null; // highest quoted fee that is Buy / Buy sponsored with no levers
    feeAllLevers: number | null; // ...with every lever
    shareToWalk: number | null; // vendor share below which even all levers walk
    proofNeeded: number | null; // of the links needing mapping, how many the vendor must actually deliver
    extraPledge: number; // $/yr of pledges still missing at current terms
  };
  drivers: { label: string; swing: number }[];
  actions: Action[];
  stages: Stage[];
  risks: Risk[];
  fullBuild: number;
  prepayRec: string; // the prepaid-fee recommendation
  testPlan: TestStep[];
}

const BUY: Zone[] = ["green", "blue"];
const isBuy = (z: Zone) => BUY.includes(z);
const pct = (x: number, dp = 0) => `${(x * 100).toFixed(dp)}%`;
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const LEVER_TEXT: Record<LeverKey, (l: Levers) => { name: string; ask: string }> = {
  scopeOn: (l) => ({ name: `Scope cut ${l.scopeCut}%`, ask: `License only what the Gap check shows is missing (the cross-asset links), not venue matching OpenFIGI already gives free; price it ${l.scopeCut}% lower.` }),
  creditOn: (l) => ({ name: "Evaluation fee credited", ask: `Credit the ${fmtK(l.evalFee)} evaluation fee against year 1 if we buy.` }),
  capOn: (l) => ({ name: `Renewal cap ${l.cap}%`, ask: `Cap annual renewals at ${l.cap}% for the term (market average ${pct(MARKET_RENEWAL)}/yr [S]).` }),
  aiOn: (l) => ({ name: "AI rights included", ask: `Include AI / model-training use in today's fee; avoid a separate ${fmtK(l.aiCharge)}/yr charge from year 2 [S range $30K–$1M].` }),
  historyOn: (l) => ({ name: "History kept on exit", ask: `Keep delivered history if we leave; no purge-and-rebuy (${fmtK(l.exitCost)} at exit).` }),
};

/** Largest x in [lo, hi] with ok(x) true, assuming ok is monotone (true then false). */
function maxWhere(ok: (x: number) => boolean, lo: number, hi: number, iters = 40): number | null {
  if (!ok(lo)) return null;
  if (ok(hi)) return hi;
  for (let i = 0; i < iters; i++) {
    const mid = (lo + hi) / 2;
    if (ok(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

function linkTypes(a: Analysis): LinkTypeRow[] {
  const m = new Map<string, LinkTypeRow>();
  for (const r of a.rows) {
    if (!r.declared || r.link === "pending" || r.link === "none") continue;
    const t = r.check.relationship ?? "Linked to";
    const row = m.get(t) ?? { type: t, declared: 0, native: 0, needs: 0, sideMissing: 0 };
    row.declared++;
    if (r.link === "native") row.native++;
    else if (r.link === "needs-mapping") row.needs++;
    else if (r.link === "unmapped") row.sideMissing++;
    m.set(t, row);
  }
  return [...m.values()].sort((x, y) => y.declared - x.declared);
}

export function buildBrief(s: BriefInput): Brief {
  const { gap: a, vendor, inputs, lines, fee, sponsors, levers: l, verdict: v, fund, prepay: pp } = s;
  const share = vendor?.share ?? 1;
  const ready = a.hasResults;
  const fullBuild = valueLines(inputs).walkAway;
  const walk = lines.walkAway;

  // ---- levers, ranked by what each saves alone ----
  const base = noLevers(l);
  const baseCost = threeYear(fee, base).effective;
  const allCost = threeYear(fee, allLeversOn(l)).effective;
  const ranked = (Object.keys(LEVER_TEXT) as LeverKey[])
    .map((key) => ({ key, saving: baseCost - threeYear(fee, { ...base, [key]: true }).effective, ...LEVER_TEXT[key](l) }))
    .sort((x, y) => y.saving - x.saving);
  let acc: Levers = base;
  const leverRows: LeverRow[] = ranked.map((r) => {
    acc = { ...acc, [r.key]: true };
    const cumulative = threeYear(fee, acc).effective;
    return { ...r, cumulative, zone: classify(cumulative, walk, v.pledged, allCost) };
  });
  const firstBuy = leverRows.findIndex((r) => isBuy(r.zone));
  const minimalSet = isBuy(v.baselineZone) ? [] : firstBuy >= 0 ? leverRows.slice(0, firstBuy + 1) : null;

  // ---- break-evens ----
  const zoneAt = (f: number, lev: Levers, w = walk) => verdict(w, f, sponsors, lev).verdict.zone;
  const feeNoLevers = maxWhere((f) => isBuy(zoneAt(f, base)), 0, 20e6);
  const feeAllLevers = maxWhere((f) => isBuy(zoneAt(f, allLeversOn(l))), 0, 20e6);
  // Proof gate: the fewest of the unresolved links the vendor must actually deliver for the deal to
  // reach Buy (or Buy, sponsored) with every lever on. Tested link by link on the same zone rule.
  const needLinks = vendor?.need ?? 0;
  const buyWithLinks = (n: number) => isBuy(zoneAt(fee, allLeversOn(l), valueLines(inputs, vendor && vendor.of ? n / vendor.of : 0).walkAway));
  let proofNeeded: number | null = null;
  if (ready && vendor && vendor.of > 0) for (let n = 0; n <= needLinks; n++) if (buyWithLinks(n)) { proofNeeded = n; break; }
  const shareToWalk = proofNeeded !== null && vendor && vendor.of ? proofNeeded / vendor.of : null;
  const extraPledge = Math.max(0, v.effective - v.ceiling);

  // ---- evidence lists ----
  const proof = a.rows.filter((r) => r.link === "needs-mapping");
  const missingUnderlyings = a.rows.filter((r) => r.link === "unmapped" && r.underlyingResult && r.underlyingResult.status !== "ok");
  const notFound = a.rows.filter((r) => r.status === "not-found" || r.status === "error");
  const multiple = a.rows.filter((r) => r.status === "multiple");
  const types = linkTypes(a);
  const drivers = tornado(inputs, 0.25, share).slice(0, 3).map((d) => ({ label: d.label, swing: d.swing }));

  // ---- headline + ask ----
  const zone = v.zone;
  const label = ZONE_META[zone].label;
  const allLabel = ZONE_META[v.allLeversZone].label;
  const headline =
    zone === "green"
      ? `Buy. The 3-year cost of ${fmtM(v.effective)}/yr is inside the ${fmtM(walk)} walk-away.`
      : zone === "blue"
        ? `Buy, sponsored. ${fmtM(v.effective)}/yr is above the ${fmtM(walk)} walk-away, and sponsor pledges cover the ${fmtM(v.effective - Math.max(0, walk))} gap.`
        : zone === "amber"
          ? `Reshape before buying. As quoted it costs ${fmtM(v.effective)}/yr against a ${fmtM(v.ceiling)} ceiling; with the levers it reaches ${allLabel}.`
          : `Walk. Even with every lever, ${fmtM(v.allLevers)}/yr stays above the ${fmtM(v.ceiling)} ceiling (walk-away + sponsor pledges); ${proof.length + missingUnderlyings.length || (ready && a.notFound) ? "build the missing links in-house on top of OpenFIGI" : "free OpenFIGI already covers this sheet"}.`;
  // ---- prepaid fee + test plan ----
  const T = TEST_THRESHOLDS;
  const credTxt = pp.credited ? "credited" : "not credited";
  const sponsorPart = pp.aboveMax > 0 ? (fund.sponsorsIn ? `; sponsors fund the ${fmtK(pp.aboveMax)} above it` : `; the ${fmtK(pp.aboveMax)} above it has no sponsor yet`) : "";
  const prepayRec =
    zone === "red"
      ? `Don't prepay: the deal walks even with every term. A test would risk the ${fmtK(pp.evalFee)} fee + ≤ ${fmtM(pp.staff.full)} staff time for nothing.`
      : pp.max > 0
        ? `Prepay up to ~${fmtM(pp.max)} (${credTxt}) once Stage 0 confirms a cross-asset gap${pp.aboveMax > 0 ? sponsorPart : `; the vendor's ${fmtK(pp.evalFee)} ask is within it`}. Worst case: fee + ≤ ${fmtM(pp.staff.full)} staff time.`
        : `Don't prepay from the central budget at current terms: the negotiated 3-year cost (${fmtM(v.effective)}/yr) is above walk-away + sponsor pledges (${fmtM(v.ceiling)}/yr), so there is no surplus to risk. Sponsors fund the full ${fmtK(pp.evalFee)} fee once Stage 0 confirms a cross-asset gap. Worst case: fee + ≤ ${fmtM(pp.staff.full)} staff time.`;
  const testPlan: TestStep[] = [
    {
      when: "Day 30",
      check: `Field-level match against our data, and a ${T.day30.sample}-link sample from the proof list${ready && proof.length + missingUnderlyings.length ? ` (all ${proof.length + missingUnderlyings.length} open links included)` : ""}.`,
      pass: `≤ ${(T.day30.mismatchMax * 100).toFixed(1)}% field mismatches; ≥ ${(T.day30.correctMin * 100).toFixed(0)}% of the ${T.day30.sample} links correct.`,
      ifFail: `Stop. Loss so far: the fee + ≈ ${fmtM(pp.staff.killed)} staff time.`,
    },
    {
      when: "Day 45",
      check: `Point-in-time check: the same ${T.day30.sample} links on ${T.day45.pastDates} past dates, weighted to ${T.day45.events.join(", ")}.`,
      pass: `≥ ${(T.day45.correctMin * 100).toFixed(0)}% correct per date; no look-ahead; delisted names included.`,
      ifFail: "Stop: history the research can't trust is worth nothing to a backtest.",
    },
    {
      when: "Day 60",
      check: fund.sponsorsIn ? `${plural(fund.sponsorsIn, "sponsoring desk")} run their use cases on the venues we lack.` : "Research teams run their use cases on the venues we lack.",
      pass: `Idea-to-backtest time cut by ${(T.day60.backtestSpeedup * 100).toFixed(0)}% (halved).`,
      ifFail: "Drop the failing use case from scope and re-price; its sponsor's pledge falls away.",
    },
    {
      when: "Day 90",
      check: "Re-run Gauge with measured coverage and the final quote.",
      pass: `3-year average ≤ ${fmtM(Math.max(0, walk))}/yr (Buy) or ≤ ${fmtM(v.ceiling)}/yr with written pledges (Buy, sponsored).`,
      ifFail: "Reshape the terms once more, or walk and build in-house.",
    },
  ];

  const ask =
    zone === "red"
      ? "Decision requested: decline the paid evaluation and approve an in-house build of the missing links."
      : `Decision requested: approve a free Stage 0 now, and a paid evaluation only on the terms in section 04${minimalSet && minimalSet.length ? ` (at minimum: ${minimalSet.map((x) => x.name).join(", ")})` : ""}, with the prepaid fee capped as in section 05.`;

  // ---- executive summary ----
  const summary: string[] = [];
  if (ready) {
    summary.push(
      a.declared && a.native / a.declared >= 0.5
        ? `Free OpenFIGI already links ${pct(a.pctVenue / 100)} of our instruments across venues and resolves ${a.native} of ${a.declared} declared cross-asset links on its own, so little is left for a vendor to add.`
        : a.declared
        ? `Free OpenFIGI already links ${pct(a.pctVenue / 100)} of our instruments across venues, but resolves only ${a.native} of ${a.declared} declared cross-asset links. The paid value is in those ${a.declared - a.native} links, not in venue matching.`
        : `Free OpenFIGI links ${pct(a.pctVenue / 100)} of our instruments across venues. No cross-asset links were declared, so the case for paying is not yet tested.`,
    );
  } else summary.push("The Gap check has not been run, so the value below assumes the vendor replaces the full in-house build. Run step 1 before relying on this memo.");
  summary.push(
    walk <= 0
      ? `So the data is worth nothing extra to us: free OpenFIGI covers the gap, and buying would still add ${fmtM(-lines.exchangeFees - lines.integration)}/yr of exchange fees and integration. The vendor's quote of ${fmtM(fee)}/yr becomes ${fmtM(v.baseline)}/yr over 3 years.`
      : `That makes the data worth at most ${fmtM(walk)}/yr to us${vendor ? ` (it counts ${pct(share)} of the build value, because free OpenFIGI covers the rest; a full in-house build would be worth ${fmtM(fullBuild)})` : ""}. The vendor's quote of ${fmtM(fee)}/yr becomes ${fmtM(v.baseline)}/yr over 3 years once renewals, the evaluation fee, AI charges and exit costs are counted.`,
  );
  if (zone !== "red")
    summary.push(
      minimalSet && minimalSet.length
        ? `${plural(minimalSet.length, "negotiated term")} (${minimalSet.map((x) => x.name).join(", ")}) bring${minimalSet.length === 1 ? "s" : ""} it to ${fmtM(minimalSet[minimalSet.length - 1].cumulative)}/yr → ${ZONE_META[minimalSet[minimalSet.length - 1].zone].label}. ${feeNoLevers !== null ? `Without terms, the quote would have to fall to ${fmtM(feeNoLevers)}/yr.` : ""}`
        : `It is ${label} as quoted, with no terms needed.`,
    );
  else summary.push(`No combination of the five terms gets it below ${fmtM(v.ceiling)}/yr. ${feeAllLevers !== null ? `It would only work at a quote of ${fmtM(feeAllLevers)}/yr or less, with every term.` : "No quote makes it work on current value."}`);
  if (ready && proofNeeded && needLinks > 0 && zone !== "red")
    summary.push(`Gate for Stage 0: the vendor must correctly deliver at least ${proofNeeded} of the ${needLinks} links we can't get free; below that, the deal walks even with every term.`);
  summary.push(prepayRec);

  // ---- insights ----
  const insights: Insight[] = [];
  if (ready) {
    insights.push({
      title: "Venue matching is already free",
      finding: `${pct(a.pctVenue / 100)} of mapped rows (${a.venueLinked} of ${a.mapped}) share a share-class FIGI across more than one venue${a.sheetGroups ? `; ${plural(a.sheetGroups, "share class", "share classes")} ${a.sheetGroups === 1 ? "appears" : "appear"} on several exchanges inside our own sheet` : ""}.`,
      soWhat: "Don't pay for cross-venue or cross-listing matching. Strike it from the vendor's scope and price.",
      tone: a.pctVenue >= 50 ? "good" : "warn",
    });
    if (a.declared) {
      const byType = types.map((t) => `${t.type} ${t.declared - t.native}/${t.declared}`).join(", ");
      insights.push({
        title: "Cross-asset links are the real gap",
        finding: `${a.declared - a.native} of ${a.declared} declared links don't connect through any OpenFIGI field (needing mapping, by type: ${byType}).`,
        soWhat:
          a.native / a.declared >= 0.5
            ? "Most declared links already resolve natively, so the paid gap is thin: push hard on price or scope."
            : "This is the only thing worth paying for. Make the vendor prove these specific links before any fee is paid.",
        tone: a.native / a.declared >= 0.5 ? "good" : "bad",
      });
    } else
      insights.push({
        title: "The cross-asset case is untested",
        finding: "No row declares an underlying, so the sheet can't show whether the vendor adds anything beyond free identifiers.",
        soWhat: "Add underlying identifiers for ADRs, options, futures and convertibles, then re-run before negotiating.",
        tone: "warn",
      });
    if (missingUnderlyings.length)
      insights.push({
        title: "Some underlyings aren't in OpenFIGI at all",
        finding: `${plural(missingUnderlyings.length, "declared link")} point to underlyings OpenFIGI can't find (${[...new Set(missingUnderlyings.map((r) => r.check.underlying?.idValue.trim()))].slice(0, 6).join(", ")}). Index tickers are a common case.`,
        soWhat: "Ask the vendor how it identifies these reference entities; free identifiers can't anchor them.",
        tone: "warn",
      });
    if (a.notFound || a.multiple)
      insights.push({
        title: "Data quality in our own sheet",
        finding: `${plural(a.notFound, "row")} not found in OpenFIGI${a.multiple ? ` and ${plural(a.multiple, "row")} matching more than one share class` : ""}.`,
        soWhat: "Fix identifiers or add exchange codes before the vendor test, so failures are theirs, not ours.",
        tone: a.notFound > 0 ? "warn" : "neutral",
      });
  }
  insights.push({
    title: "What the data is worth",
    finding: `Walk-away ${fmtM(walk)}/yr${vendor ? `, counting ${pct(share)} of the build value (the rest is free); ${fmtM(fullBuild)} if we had to build it all` : ""}. Largest driver: ${drivers[0]?.label.toLowerCase()} (±${fmtM(drivers[0]?.swing / 2 || 0)} for a ±25% change).`,
    soWhat: `Replace the top assumptions (${drivers.map((d) => d.label.toLowerCase()).slice(0, 2).join(", ")}) with the desks' own numbers before day 90.`,
    tone: walk > 0 ? "neutral" : "bad",
  });
  insights.push({
    title: "The quote hides its 3-year cost",
    finding: `${fmtM(fee)}/yr quoted becomes ${fmtM(v.baseline)}/yr averaged over 3 years at ${pct(MARKET_RENEWAL)} renewals [S], plus the evaluation fee, AI charges and exit cost.`,
    soWhat: `Negotiate the 3-year number, not the headline. The five terms are worth ${fmtM(v.baseline - v.allLevers)}/yr together (${pct((v.baseline - v.allLevers) / v.baseline)}).`,
    tone: "warn",
  });
  insights.push({
    title: "Who pays",
    finding:
      fund.gap <= 0
        ? `The central budget covers the full ${fmtM(fund.cost)}/yr; no sponsor money is needed at current terms.`
        : `Central budget covers ${fmtM(fund.firm)}/yr; the ${fmtM(fund.gap)}/yr above walk-away needs sponsors, who have pledged ${fmtM(fund.pledged)}/yr${fund.unowned > 0 ? `, leaving ${fmtM(fund.unowned)}/yr unowned` : ""}.`,
    soWhat: fund.unowned > 0 ? "Either the terms close the gap or another desk funds it. No unowned dollars at signing." : "Turn the pledges into written commitments before signing.",
    tone: fund.unowned > 0 ? "bad" : "good",
  });

  // ---- actions ----
  const actions: Action[] = [];
  if (zone === "red") {
    actions.push({ priority: "Now", action: `Decline the paid evaluation at ${fmtM(fee)}/yr; tell the vendor the price that would work${feeAllLevers !== null ? ` (≤ ${fmtM(feeAllLevers)}/yr with all terms)` : ""}.`, owner: "Procurement / vendor management", when: "This week", measure: "Vendor told; door left open at the break-even price" });
    if (proof.length) actions.push({ priority: "Next", action: `Scope an in-house mapping of the ${plural(proof.length, "link")} that need it, on top of OpenFIGI.`, owner: "Data engineering lead", when: "Weeks 1–4", measure: "Effort estimate vs the walk-away build cost" });
  } else {
    if (proof.length)
      actions.push({
        priority: "Now",
        action: `Send the vendor the proof list (section 02: ${plural(proof.length + missingUnderlyings.length, "unresolved link")}) and ask for its mapping, free, in Stage 0.`,
        owner: "Data engineering lead",
        when: "Week 1",
        measure: proofNeeded ? `≥ ${proofNeeded} of ${needLinks} links delivered and correct` : "Mapping file received and checked",
      });
    if (missingUnderlyings.length) actions.push({ priority: "Now", action: `Ask how the vendor identifies the ${plural(missingUnderlyings.length, "underlying")} missing from OpenFIGI.`, owner: "Data engineering lead", when: "Week 1", measure: "Stable identifier per underlying" });
    if (minimalSet && minimalSet.length)
      actions.push({
        priority: "Before signing",
        action: `Open with: ${minimalSet.map((x) => x.name).join(" + ")}. These alone reach ${ZONE_META[minimalSet[minimalSet.length - 1].zone].label}; trade the others.`,
        owner: "Procurement / vendor management",
        when: "Before Stage 1 signature",
        measure: `3-yr average ≤ ${fmtM(v.ceiling)}/yr`,
      });
    if (feeNoLevers !== null) actions.push({ priority: "Before signing", action: `Anchor the price: ${fmtM(feeNoLevers)}/yr is the most we can pay with no terms${feeAllLevers !== null ? `, ${fmtM(feeAllLevers)}/yr with all five` : ""}.`, owner: "Procurement / vendor management", when: "First negotiation round", measure: "Revised written quote" });
    if (fund.gap > 0)
      actions.push({
        priority: "Next",
        action: fund.unowned > 0 ? `Close the ${fmtM(fund.unowned)}/yr unowned gap: more pledges or better terms.` : `Get the ${plural(fund.sponsorsIn, "sponsor")}' pledges (${fmtM(fund.pledged)}/yr) in writing.`,
        owner: "Sponsoring desk heads",
        when: "Before Stage 1",
        measure: "Signed pledges ≥ gap above walk-away",
      });
  }
  if (notFound.length || multiple.length) actions.push({ priority: "Now", action: `Fix ${plural(notFound.length + multiple.length, "identifier")} in our sheet (not found or ambiguous) and re-run the Gap check.`, owner: "Research data analyst", when: "Week 1", measure: "0 rows not found, 0 multiple matches" });
  actions.push({ priority: "Next", action: `Replace the default quote and the top assumptions (${drivers.slice(0, 2).map((d) => d.label.toLowerCase()).join(", ")}) with firm numbers.`, owner: "Research lead + finance partner", when: "Week 2", measure: "No default inputs left in the ledger" });
  if (zone !== "red")
    actions.push({
      priority: "Before signing",
      action: pp.max > 0 ? `Cap the prepaid evaluation fee: firm pays ≤ ${fmtM(pp.max)}${pp.credited ? " and it must be credited to year 1" : ""}${pp.aboveMax > 0 ? `; sponsors fund the ${fmtK(pp.aboveMax)} above` : ""}.` : `No central prepay at current terms: sponsors fund the ${fmtK(pp.evalFee)} evaluation fee${pp.credited ? ", credited to year 1" : ""}.`,
      owner: "Finance partner + sponsoring desk heads",
      when: "Before Stage 1 signature",
      measure: `Fee split agreed in writing; worst case ≤ fee + ${fmtM(pp.staff.full)}`,
    });
  if (zone !== "red")
    actions.push({ priority: "Before signing", action: `Write the test thresholds into the evaluation agreement (day 30: ≤ ${(T.day30.mismatchMax * 100).toFixed(1)}% mismatches, ≥ ${(T.day30.correctMin * 100).toFixed(0)}% of ${T.day30.sample} links; day 45: point-in-time on ${T.day45.pastDates} dates).`, owner: "Data engineering lead + procurement", when: "Before Stage 1 signature", measure: "Thresholds and kill dates in the signed terms" });
  if (zone !== "red") actions.push({ priority: "Day 90", action: "Re-run Gauge with the vendor's mapping results and final quote; decide by the day-90 rule (section 08).", owner: "Steering group", when: "Day 90", measure: "Buy, Buy sponsored, reshape or walk, on the numbers" });

  // ---- blueprint: the path depends on the verdict, the gap and the terms already won ----
  const openLinks = proof.length + missingUnderlyings.length;
  const sponsorsIn = fund.sponsorsIn;
  const termsCost = minimalSet && minimalSet.length ? minimalSet[minimalSet.length - 1].cumulative : v.effective;
  const termsMissing = (Object.keys(LEVER_TEXT) as LeverKey[]).filter((k) => !l[k]).map((k) => LEVER_TEXT[k](l).name);
  const stages: Stage[] = [];
  if (zone === "red") {
    stages.push(
      {
        name: "Stage 0 · Close out",
        window: "Week 1",
        cost: "$0",
        goal: "Decline on the numbers, and leave the door open at a price that works.",
        steps: [
          `Tell the vendor the gap: ${fmtM(v.allLevers)}/yr with every term vs a ${fmtM(v.ceiling)}/yr ceiling.`,
          feeAllLevers !== null ? `Name the break-even: a quote of ${fmtM(feeAllLevers)}/yr or less with all five terms.` : "State that no quote works on the current value; value would have to rise first.",
          "Record the decision and inputs so it can be reopened with new data.",
        ],
        exit: ["Vendor informed in writing."],
        stop: [],
      },
      openLinks || (ready && a.notFound)
        ? {
            name: "Stage 1 · Build in-house",
            window: "Weeks 1–8",
            cost: `up to ${fmtM(lines.hardValue)} / yr of effort`,
            goal: "Close the gap ourselves on top of free OpenFIGI.",
            steps: [
              openLinks ? `Map the ${plural(openLinks, "open link")} in the proof list (section 02) in-house.` : "Scope which cross-asset links we actually need.",
              ready && a.notFound ? `Fix the ${plural(a.notFound, "row")} OpenFIGI can't find.` : "Keep the instrument sheet current and re-run monthly.",
              "Track effort against the walk-away build estimate.",
            ],
            exit: ["Links mapped and checked against our data."],
            stop: ["Build effort exceeds the walk-away value: reopen the vendor talk."],
          }
        : {
            name: "Stage 1 · Stay on free OpenFIGI",
            window: "Ongoing",
            cost: "$0",
            goal: ready ? "Free identifiers already cover this sheet; nothing to build or buy." : "Run the Gap check to see what, if anything, is missing.",
            steps: ["Use OpenFIGI share-class and composite FIGIs as the venue key.", "Re-run the Gap check whenever the instrument universe grows.", "Add underlyings to the sheet for any new derivatives, ADRs or ETFs."],
            exit: ["Every row mapped; every declared link native."],
            stop: ["New rows stop resolving natively: reopen this brief."],
          },
      {
        name: "Stage 2 · Reopen trigger",
        window: "Ongoing",
        cost: "$0",
        goal: "Come back only if the numbers move.",
        steps: [
          feeAllLevers !== null ? `Vendor quotes ≤ ${fmtM(feeAllLevers)}/yr with all five terms.` : "Vendor quote falls far enough to clear the ceiling.",
          `New sponsors pledge ≥ ${fmtM(Math.max(0, v.allLevers - v.ceiling))}/yr more.`,
          "A re-run of the Gap check shows more links the vendor alone can supply.",
        ],
        exit: ["Any trigger hit: re-run Gauge before talking price."],
        stop: [],
      },
    );
  } else {
    stages.push({
      name: "Stage 0 · Free diligence",
      window: "Weeks 0–4",
      cost: "$0",
      goal: ready ? `Prove the vendor closes the ${plural(openLinks, "link")} free OpenFIGI leaves open, before paying anything.` : "Run the Gap check, then prove the vendor closes what it leaves open.",
      steps: [
        ready ? `Share our ${a.total}-row sheet; ask the vendor to map the ${plural(openLinks, "link")} in the proof list.` : "Upload and run our instrument sheet in Gauge first.",
        "Check their mapping against our own data on a sample we choose.",
        "Owners review licence terms, usage rights and exit terms (data, legal and compliance teams sign off in their own process).",
        ...(fund.gap > 0 ? [sponsorsIn ? `The ${plural(sponsorsIn, "sponsoring desk")} confirm use cases and pledges (${fmtM(fund.pledged)}/yr).` : `Find sponsors for the ${fmtM(fund.gap)}/yr above walk-away.`] : []),
      ],
      exit: [proofNeeded ? `≥ ${proofNeeded} of ${needLinks} unresolved links delivered correctly.` : "Vendor mapping received for every unresolved link.", minimalSet && minimalSet.length ? `Written quote with the must-have terms: ${minimalSet.map((x) => x.name).join(", ")}.` : "A written quote."],
      stop: [proofNeeded ? `Fewer than ${proofNeeded} links correct: the deal walks even with every term.` : "No mapping delivered: walk.", "Vendor won't evaluate free: treat as a price signal."],
    });
    stages.push({
      name: "Stage 1 · Paid evaluation",
      window: "Days 0–90",
      cost: `${fmtK(pp.evalFee)} fee${pp.credited ? " (credited)" : ""}: firm ${fmtK(pp.firmPays)}, sponsors ${fmtK(pp.aboveMax)}`,
      goal: "Test value on live research, on the links we lack.",
      steps: [
        `Day 30: ≤ ${(T.day30.mismatchMax * 100).toFixed(1)}% field mismatches and ≥ ${(T.day30.correctMin * 100).toFixed(0)}% of a ${T.day30.sample}-link sample correct.`,
        `Day 45: the same ${T.day30.sample} links on ${T.day45.pastDates} past dates (${T.day45.events.join(", ")}), ≥ ${(T.day45.correctMin * 100).toFixed(0)}% correct per date, no look-ahead, delisted names in.`,
        sponsorsIn ? `Day 60: ${sponsors.filter((x) => x.included).map((x) => x.units).join("; ")} run their use cases on venues we lack; idea-to-backtest time halved.` : "Day 60: research teams run their use cases on venues we lack; idea-to-backtest time halved.",
        "Day 90: re-run Gauge with measured coverage and the final quote.",
      ],
      exit: [zone === "green" || fund.gap <= 0 ? `3-year average ≤ ${fmtM(Math.max(0, walk))}/yr.` : `3-year average ≤ ${fmtM(Math.max(0, walk))}/yr (Buy) or ≤ ${fmtM(v.ceiling)}/yr with pledges (Buy, sponsored).`],
      stop: [`Day 30 or day 45 threshold missed (loss: fee + ${fmtM(pp.staff.killed)}–${fmtM(pp.staff.full)} staff time).`, `3-year average above ${fmtM(v.ceiling)}/yr after terms.`],
    });
    stages.push({
      name: "Stage 2 · Contract",
      window: "From day 90",
      cost: `${fmtM(termsCost)}/yr (3-yr avg, ${minimalSet && minimalSet.length ? "must-have terms" : `${v.leversOn} of 5 terms`})`,
      goal: "Lock the price and the exit before usage grows.",
      steps: [
        `Term up to 3 years [A]; renewal ${l.capOn ? `capped at ${l.cap}%` : `cap requested (market ${pct(MARKET_RENEWAL)}/yr [S])`}.`,
        termsMissing.length ? `Still to win: ${termsMissing.join(", ")}.` : "All five terms in the contract.",
        ready ? `Scope limited to the ${plural(openLinks, "link")} proved in Stages 0–1.` : "Scope limited to the links proved in Stages 0–1.",
      ],
      exit: [fund.gap > 0 ? `Signed pledges cover the ${fmtM(fund.gap)}/yr above walk-away.` : "Central budget approval for the full cost.", "Coverage checked again before each renewal."],
      stop: ["Renewal uplift above the cap, or new AI charges: re-run and renegotiate."],
    });
  }

  // ---- risks: only those the current numbers actually show ----
  const risks: Risk[] = [];
  if (drivers[0] && drivers[0].swing / 2 > Math.abs(walk) * 0.1)
    risks.push({ risk: "Value rests on editable assumptions", signal: `${drivers[0].label} alone moves walk-away by ±${fmtM(drivers[0].swing / 2)}`, response: "Desks replace defaults with their own numbers before day 90." });
  const signing = zone !== "red";
  if (signing && !l.capOn) risks.push({ risk: "Renewal creep", signal: `${pct(MARKET_RENEWAL)}/yr market average [S]; ${fmtM(threeYear(fee, l).years[2])} by year 3 uncapped`, response: "Cap renewals in the contract." });
  if (signing && !l.aiOn) risks.push({ risk: "AI charges added later", signal: `${fmtK(l.aiCharge)}/yr from year 2 if not in today's fee; market range $30K–$1M [S]`, response: "Write AI / model-training use into today's fee." });
  if (signing && !l.historyOn) risks.push({ risk: "Lock-in on exit", signal: `${fmtK(l.exitCost)} to re-buy history; purge-on-exit flagged by the FCA (2024) [S]`, response: "Keep history on exit." });
  if (ready && a.notFound) risks.push({ risk: "Coverage gaps in our sheet", signal: `${plural(a.notFound, "row")} not in OpenFIGI`, response: "Fix identifiers; test the vendor on them." });
  if (ready && a.multiple) risks.push({ risk: "Ambiguous identifiers", signal: `${plural(a.multiple, "row")} match several share classes`, response: "Add exchange codes so each row maps to one instrument." });
  if (missingUnderlyings.length) risks.push({ risk: "Underlyings with no free identifier", signal: `${plural(missingUnderlyings.length, "link")} can't be checked by FIGI`, response: "Vendor supplies a stable ID per underlying." });
  if (signing && fund.unowned > 0) risks.push({ risk: "Unfunded gap", signal: `${fmtM(fund.unowned)}/yr with no owner`, response: "Better terms or another sponsor before signing." });
  if (proofNeeded && needLinks && proofNeeded / needLinks >= 0.8) risks.push({ risk: "Thin margin for vendor misses", signal: `Deal needs ${proofNeeded} of ${needLinks} links right`, response: "Test every link in Stage 0, not a sample." });
  if (!signing) risks.push({ risk: "Walking away too early", signal: feeAllLevers !== null ? `Deal works at ≤ ${fmtM(feeAllLevers)}/yr with all terms` : "No quote works on current value", response: "Keep the reopen triggers in Stage 2 live; re-run when the sheet changes." });
  if (signing) risks.push({ risk: "Paid test fails", signal: `Worst case ${fmtM(pp.worstCase)}: ${fmtK(pp.evalFee)} fee + ≤ ${fmtM(pp.staff.full)} staff; ${fmtM(pp.worstCaseKilled)} if stopped at day 30`, response: pp.max > 0 ? `Firm risks ${fmtK(pp.firmPays)} of the fee${pp.aboveMax > 0 ? `, sponsors ${fmtK(pp.aboveMax)}` : ""}; kill dates at day 30 and 45.` : "Sponsors carry the fee; kill dates at day 30 and 45." });
  if (!ready) risks.push({ risk: "No live gap data", signal: "Gap check not run: value assumes a full build", response: "Run step 1 before relying on this brief." });

  return {
    ready,
    zone,
    headline,
    ask,
    summary,
    insights,
    linkTypes: types,
    proof,
    notFound,
    multiple,
    missingUnderlyings,
    levers: leverRows,
    minimalSet,
    breakEven: { feeNoLevers, feeAllLevers, shareToWalk, proofNeeded, extraPledge },
    drivers,
    actions,
    stages,
    risks,
    fullBuild,
    prepayRec,
    testPlan,
  };
}
