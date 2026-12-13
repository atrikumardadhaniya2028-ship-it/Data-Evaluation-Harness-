// The case model: value → walk-away price → funding → negotiation → zone.
// Every input carries a tag: S = sourced, D = derived from sourced data, A = assumption.

export type TagKind = "S" | "D" | "A";

export interface InputDef {
  key: keyof ValueInputs;
  label: string;
  unit: string;
  tag: TagKind;
  note: string;
  min: number;
  max: number;
  step: number;
}

export interface ValueInputs {
  engYears: number;
  engCost: number;
  daysSaved: number;
  studies: number;
  researchers: number;
  researcherDay: number;
  incidents: number;
  incidentDays: number;
  blendedDay: number;
  exchangeFees: number;
  integrationYears: number;
}

export const VALUE_INPUTS: InputDef[] = [
  { key: "engYears", label: "Engineer-years of build avoided", unit: "yrs", tag: "A", note: "Your assumption: effort to source, normalise and map the missing venues in-house.", min: 0, max: 10, step: 0.5 },
  { key: "engCost", label: "Loaded engineer cost", unit: "$/yr", tag: "D", note: "$57.4K median India software-engineer comp at the firm (Levels.fyi, 2024) × 1.3 overhead ≈ $75K.", min: 40_000, max: 150_000, step: 1_000 },
  { key: "daysSaved", label: "Research days saved per study", unit: "days", tag: "A", note: "Your assumption: days saved per study by not cleaning and linking data by hand.", min: 0, max: 60, step: 1 },
  { key: "studies", label: "Studies per year", unit: "#", tag: "A", note: "Your assumption; set your own.", min: 0, max: 20, step: 1 },
  { key: "researchers", label: "Researchers per study", unit: "#", tag: "A", note: "Your assumption; set your own.", min: 1, max: 6, step: 1 },
  { key: "researcherDay", label: "Researcher day rate", unit: "$/day", tag: "D", note: "$200K median H-1B quantitative-analyst salary at the firm (Ellis, from US DOL filings, 2025) × 1.3 / 250 days ≈ $1,040. Base salary only, so conservative.", min: 500, max: 3_000, step: 10 },
  { key: "incidents", label: "Data incidents avoided per year", unit: "#", tag: "A", note: "Your assumption; set your own.", min: 0, max: 40, step: 1 },
  { key: "incidentDays", label: "Person-days per incident", unit: "days", tag: "A", note: "Your assumption; set your own.", min: 0, max: 15, step: 0.5 },
  { key: "blendedDay", label: "Blended day rate", unit: "$/day", tag: "D", note: "Blend of the engineer ($75K / 250 ≈ $300/day) and researcher ($1,040/day) rates ≈ $670/day.", min: 200, max: 2_000, step: 10 },
  { key: "exchangeFees", label: "New exchange fees", unit: "$/yr", tag: "A", note: "Your assumption: venue licence fees triggered by using data we don't hold today.", min: 0, max: 400_000, step: 5_000 },
  { key: "integrationYears", label: "Integration and support", unit: "eng-yrs", tag: "A", note: "Your assumption: engineer-years per year to integrate and support the feed, at the loaded engineer cost.", min: 0, max: 3, step: 0.1 },
];

export type PresetName = "cautious" | "base" | "optimistic";

export const PRESETS: Record<PresetName, ValueInputs> = {
  // Cautious = the numbers in the case response. The walk-away price is set on these.
  cautious: { engYears: 4, engCost: 75_000, daysSaved: 20, studies: 6, researchers: 2, researcherDay: 1_040, incidents: 12, incidentDays: 4, blendedDay: 670, exchangeFees: 100_000, integrationYears: 0.7 },
  base: { engYears: 5, engCost: 75_000, daysSaved: 25, studies: 8, researchers: 2, researcherDay: 1_040, incidents: 15, incidentDays: 4, blendedDay: 670, exchangeFees: 100_000, integrationYears: 0.7 },
  optimistic: { engYears: 6, engCost: 75_000, daysSaved: 30, studies: 10, researchers: 3, researcherDay: 1_040, incidents: 20, incidentDays: 5, blendedDay: 670, exchangeFees: 80_000, integrationYears: 0.5 },
};

export interface ValueLines {
  costAvoided: number;
  researchTime: number;
  fewerErrors: number;
  exchangeFees: number; // negative
  integration: number; // negative
  hardValue: number;
  walkAway: number;
}

/**
 * share = fraction of the work the vendor actually saves us, from the live Gap check
 * (links OpenFIGI can't give for free ÷ links checked). 1 = no check run: full build assumed.
 * The inputs describe building everything in-house; only the unlinked part is value.
 */
export function valueLines(v: ValueInputs, share = 1): ValueLines {
  const s = Math.min(1, Math.max(0, share));
  const costAvoided = v.engYears * v.engCost * s;
  const researchTime = v.daysSaved * v.studies * v.researchers * v.researcherDay * s;
  const fewerErrors = v.incidents * v.incidentDays * v.blendedDay * s;
  const exchangeFees = -v.exchangeFees;
  const integration = -v.integrationYears * v.engCost;
  const hardValue = costAvoided + researchTime + fewerErrors;
  return { costAvoided, researchTime, fewerErrors, exchangeFees, integration, hardValue, walkAway: hardValue + exchangeFees + integration };
}

/** ±25% on each input, effect on walk-away, sorted by swing (largest first). */
export function tornado(v: ValueInputs, pct = 0.25, share = 1) {
  const base = valueLines(v, share).walkAway;
  return VALUE_INPUTS.map((d) => {
    const lo = valueLines({ ...v, [d.key]: v[d.key] * (1 - pct) }, share).walkAway - base;
    const hi = valueLines({ ...v, [d.key]: v[d.key] * (1 + pct) }, share).walkAway - base;
    return { label: d.label, low: Math.min(lo, hi), high: Math.max(lo, hi), swing: Math.abs(hi - lo) };
  }).sort((a, b) => b.swing - a.swing);
}

// ---------- Funding ----------
// Basis: everything below splits the 3-year average effective cost AFTER active levers,
// the same number the zone and the Negotiate screen use. Sponsors pledge dollars per year.

export interface Sponsor {
  id: string;
  useCase: string;
  units: string;
  fit: "High" | "Medium";
  included: boolean;
  pledge: number; // $/yr the sponsor will fund above walk-away (its cap)
  late: boolean;
}

export const DEFAULT_SPONSORS: Sponsor[] = [
  { id: "fo", useCase: "Long-tail futures & options history", units: "Systematic Futures, Options", fit: "High", included: true, pledge: 85_000, late: false },
  { id: "eq", useCase: "Cross-listing & ADR links", units: "Systematic Equities, Equity Arbitrage", fit: "High", included: true, pledge: 60_000, late: false },
  { id: "cv", useCase: "Convertible hedge leg (stock + listed options)", units: "Convertibles", fit: "Medium", included: true, pledge: 25_000, late: false },
];

export const CATCH_UP = 1.5; // [A] late joiners pay 1.5×

export interface FundingResult {
  cost: number; // the 3-year average effective cost being split
  firm: number; // central budget: min(cost, walk-away)
  gap: number; // cost above walk-away (the bet)
  pledged: number; // total sponsor pledges
  covered: number; // part of the gap that pledges cover
  unowned: number; // part of the gap nobody owns
  sponsorsIn: number;
  rows: { id: string; pay: number; base: number; credit: number }[];
  sponsored: boolean; // every dollar of the gap has an owner
}

export function funding(cost: number, walkAway: number, sponsors: Sponsor[]): FundingResult {
  const w = Math.max(0, walkAway);
  const firm = Math.max(0, Math.min(cost, w));
  const gap = Math.max(0, cost - w);
  const active = sponsors.filter((s) => s.included && s.pledge > 0);
  const pledged = active.reduce((a, s) => a + s.pledge, 0);
  const covered = Math.min(gap, pledged);
  // Each sponsor funds its pro-rata part of the covered gap; late joiners pay 1.5×, credited back to on-time sponsors.
  const base = active.map((s) => ({ id: s.id, late: s.late, base: pledged > 0 ? (covered * s.pledge) / pledged : 0 }));
  const surcharge = base.filter((b) => b.late).reduce((a, b) => a + b.base * (CATCH_UP - 1), 0);
  const onTimeBase = base.filter((b) => !b.late).reduce((a, b) => a + b.base, 0);
  const rows = base.map((b) => {
    if (b.late) return { id: b.id, base: b.base, pay: b.base * CATCH_UP, credit: 0 };
    const credit = onTimeBase > 0 ? (surcharge * b.base) / onTimeBase : 0;
    return { id: b.id, base: b.base, pay: b.base - credit, credit };
  });
  return { cost, firm, gap, pledged, covered, unowned: gap - covered, sponsorsIn: active.length, rows, sponsored: gap <= pledged };
}

// ---------- Negotiation ----------

export const MARKET_RENEWAL = 0.10; // [S] 2025 average renewal increase, major vendors

export interface Levers {
  scopeOn: boolean;
  scopeCut: number; // %
  creditOn: boolean;
  capOn: boolean;
  cap: number; // %
  aiOn: boolean;
  aiCharge: number; // $/yr avoided from year 2
  historyOn: boolean;
  exitCost: number; // $ one-off at exit if history must be purged and re-bought
  evalFee: number; // prepaid evaluation fee
}

export const DEFAULT_LEVERS: Levers = {
  scopeOn: false,
  scopeCut: 20,
  creditOn: true, // [A] reviewer: fee credited to year 1 by default; drives the max prepaid fee
  capOn: true, // [A] price locked: renewal increases capped (case response, page 3)
  cap: 3,
  aiOn: false,
  aiCharge: 100_000,
  historyOn: false,
  exitCost: 100_000,
  evalFee: 150_000,
};

/** [A] Default quoted annual fee (editable). With the default terms (fee credited, renewals capped) it reproduces the
 * case response: 3-yr cost ≈ $0.54M, surplus ≈ $0.18M, max prepay ≈ $0.12M credited / $0.06M not. */
export const DEFAULT_FEE = 425_000;

export const MAX_SCOPE_CUT = 40;

export interface ThreeYear {
  years: number[];
  evalFee: number;
  aiCharges: number;
  exitCost: number;
  total: number;
  effective: number; // per year
}

export function threeYear(fee: number, l: Levers): ThreeYear {
  const f1 = fee * (1 - (l.scopeOn ? l.scopeCut / 100 : 0));
  const g = l.capOn ? l.cap / 100 : MARKET_RENEWAL;
  const years = [f1, f1 * (1 + g), f1 * (1 + g) ** 2];
  const evalFee = l.creditOn ? 0 : l.evalFee; // credited to year 1 → no extra cost
  const aiCharges = l.aiOn ? 0 : l.aiCharge * 2; // charged in years 2 and 3
  const exitCost = l.historyOn ? 0 : l.exitCost;
  const total = years.reduce((a, b) => a + b, 0) + evalFee + aiCharges + exitCost;
  return { years, evalFee, aiCharges, exitCost, total, effective: total / 3 };
}

export type Zone = "green" | "blue" | "amber" | "red";

export const ZONE_META: Record<Zone, { label: string; color: string; call: string }> = {
  green: { label: "Buy", color: "#2A785E", call: "3-year cost is within the walk-away price: the central budget covers it." },
  blue: { label: "Buy, sponsored", color: "#203650", call: "Above walk-away, but sponsor pledges cover every dollar of the gap." },
  amber: { label: "Reshape", color: "#B27D2F", call: "Too expensive as quoted, but the levers bring it to Buy: negotiate them before committing." },
  red: { label: "Walk", color: "#AB594C", call: "Even with every lever on, cost stays above walk-away + sponsor pledges: build key venues in-house + OpenFIGI." },
};

export type LeverKey = "scopeOn" | "creditOn" | "capOn" | "aiOn" | "historyOn";
export const LEVER_KEYS: LeverKey[] = ["scopeOn", "creditOn", "capOn", "aiOn", "historyOn"];

/** Every lever switched on, at the settings shown on its slider. */
export const allLeversOn = (l: Levers): Levers => ({ ...l, scopeOn: true, creditOn: true, capOn: true, aiOn: true, historyOn: true });
export const noLevers = (l: Levers): Levers => ({ ...l, scopeOn: false, creditOn: false, capOn: false, aiOn: false, historyOn: false });

/**
 * THE zone rule. One function, used by the verdict bar, the gauge, every screen and the memo.
 *   cost        = 3-year average effective cost after active levers
 *   green  Buy             cost ≤ walk-away
 *   blue   Buy, sponsored  cost > walk-away and sponsor pledges cover the whole gap
 *   amber  Reshape         neither, but with every lever on it would be green or blue
 *   red    Walk            even with every lever on, cost > walk-away + pledges
 */
export function classify(cost: number, walkAway: number, pledged: number, allLeversCost: number): Zone {
  const w = Math.max(0, walkAway);
  const ceiling = w + pledged;
  if (cost <= w) return "green";
  if (cost <= ceiling) return "blue";
  if (allLeversCost <= ceiling) return "amber";
  return "red";
}

export interface Verdict {
  zone: Zone;
  walkAway: number;
  fee: number;
  effective: number; // 3-yr avg cost after active levers
  ceiling: number; // walk-away + sponsor pledges
  pledged: number;
  allLevers: number; // 3-yr avg cost with every lever on
  allLeversZone: Zone; // where every lever lands (never amber)
  baseline: number; // 3-yr avg cost with no levers
  baselineZone: Zone;
  leversOn: number;
}

export function verdict(walkAway: number, fee: number, sponsors: Sponsor[], l: Levers): { verdict: Verdict; fund: FundingResult; three: ThreeYear } {
  const three = threeYear(fee, l);
  const fund = funding(three.effective, walkAway, sponsors);
  const pledged = fund.pledged;
  const allLevers = threeYear(fee, allLeversOn(l)).effective;
  const baseline = threeYear(fee, noLevers(l)).effective;
  const v: Verdict = {
    zone: classify(three.effective, walkAway, pledged, allLevers),
    walkAway,
    fee,
    effective: three.effective,
    ceiling: Math.max(0, walkAway) + pledged,
    pledged,
    allLevers,
    allLeversZone: classify(allLevers, walkAway, pledged, allLevers),
    baseline,
    baselineZone: classify(baseline, walkAway, pledged, allLevers),
    leversOn: LEVER_KEYS.filter((k) => l[k]).length,
  };
  return { verdict: v, fund, three };
}

/** "Reshape → Buy after levers" when levers changed the zone; "Reshape → Buy with all levers" while still amber. */
export function zoneChange(v: Verdict): string | null {
  const L = (z: Zone) => ZONE_META[z].label;
  if (v.leversOn > 0 && v.baselineZone !== v.zone) return `${L(v.baselineZone)} → ${L(v.zone)} after levers`;
  if (v.zone === "amber") return `Reshape → ${L(v.allLeversZone)} with all levers`;
  return null;
}

// ---------- Formatting ----------

export const fmtM = (x: number, dp = 2) => `${x < 0 ? "−" : ""}$${(Math.abs(x) / 1e6).toFixed(dp)}M`;
export const fmtK = (x: number) => `${x < 0 ? "−" : ""}$${Math.round(Math.abs(x) / 1000).toLocaleString("en-US")}K`;
export const fmtUSD = (x: number) => `${x < 0 ? "−" : ""}$${Math.round(Math.abs(x)).toLocaleString("en-US")}`;

/** Gauge bands: green to walk-away, blue to sponsor ceiling, amber while full levers can still reach it, red beyond. */
export function dialBands(v: Verdict) {
  const walkAway = Math.max(0, v.walkAway);
  const ceiling = Math.max(walkAway, v.ceiling);
  const ratio = v.effective > 0 ? v.allLevers / v.effective : 1;
  const amberTo = Math.max(ceiling, ratio > 0 ? ceiling / ratio : ceiling);
  // Scale anchored to the walk-away price so the needle visibly swings as fee and levers change.
  const max = Math.max(walkAway * 2.4, v.effective * 1.08, ceiling * 1.2, Math.min(amberTo, walkAway * 4) * 1.1, 1);
  return { walkAway, ceiling, amberTo, max };
}

/** Effective cost if one lever were flipped: the lever's marginal impact. */
export function leverImpact(fee: number, l: Levers, key: LeverKey) {
  const now = threeYear(fee, l).effective;
  const flipped = threeYear(fee, { ...l, [key]: !l[key] }).effective;
  return l[key] ? now - flipped : flipped - now; // ≤ 0 means the lever saves money
}
