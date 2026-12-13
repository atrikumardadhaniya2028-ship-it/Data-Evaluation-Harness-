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
  { key: "engYears", label: "Engineer-years of build avoided", unit: "yrs", tag: "A", note: "Illustrative assumption: effort to source, normalise and map the missing venues in-house.", min: 0, max: 10, step: 0.5 },
  { key: "engCost", label: "Loaded engineer cost", unit: "$/yr", tag: "D", note: "$57.4K median India software-engineer comp at the firm (Levels.fyi, 2024) × 1.3 overhead ≈ $75K.", min: 40_000, max: 150_000, step: 1_000 },
  { key: "daysSaved", label: "Research days saved per study", unit: "days", tag: "A", note: "Illustrative assumption: days saved per study by not cleaning and linking data by hand.", min: 0, max: 60, step: 1 },
  { key: "studies", label: "Studies per year", unit: "#", tag: "A", note: "Illustrative assumption.", min: 0, max: 20, step: 1 },
  { key: "researchers", label: "Researchers per study", unit: "#", tag: "A", note: "Illustrative assumption.", min: 1, max: 6, step: 1 },
  { key: "researcherDay", label: "Researcher day rate", unit: "$/day", tag: "D", note: "$200K median H-1B quantitative-analyst salary at the firm (Ellis, from US DOL filings, 2025) × 1.3 / 250 days ≈ $1,040. Base salary only, so conservative.", min: 500, max: 3_000, step: 10 },
  { key: "incidents", label: "Data incidents avoided per year", unit: "#", tag: "A", note: "Illustrative assumption.", min: 0, max: 40, step: 1 },
  { key: "incidentDays", label: "Person-days per incident", unit: "days", tag: "A", note: "Illustrative assumption.", min: 0, max: 15, step: 0.5 },
  { key: "blendedDay", label: "Blended day rate", unit: "$/day", tag: "D", note: "Blend of the engineer ($75K / 250 ≈ $300/day) and researcher ($1,040/day) rates ≈ $670/day.", min: 200, max: 2_000, step: 10 },
  { key: "exchangeFees", label: "New exchange fees", unit: "$/yr", tag: "A", note: "Illustrative assumption: venue licence fees triggered by using data we don't hold today.", min: 0, max: 400_000, step: 5_000 },
  { key: "integrationYears", label: "Integration and support", unit: "eng-yrs", tag: "A", note: "Illustrative assumption: engineer-years per year to integrate and support the feed, at the loaded engineer cost.", min: 0, max: 3, step: 0.1 },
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

export function valueLines(v: ValueInputs): ValueLines {
  const costAvoided = v.engYears * v.engCost;
  const researchTime = v.daysSaved * v.studies * v.researchers * v.researcherDay;
  const fewerErrors = v.incidents * v.incidentDays * v.blendedDay;
  const exchangeFees = -v.exchangeFees;
  const integration = -v.integrationYears * v.engCost;
  const hardValue = costAvoided + researchTime + fewerErrors;
  return { costAvoided, researchTime, fewerErrors, exchangeFees, integration, hardValue, walkAway: hardValue + exchangeFees + integration };
}

/** ±25% on each input, effect on walk-away, sorted by swing (largest first). */
export function tornado(v: ValueInputs, pct = 0.25) {
  const base = valueLines(v).walkAway;
  return VALUE_INPUTS.map((d) => {
    const lo = valueLines({ ...v, [d.key]: v[d.key] * (1 - pct) }).walkAway - base;
    const hi = valueLines({ ...v, [d.key]: v[d.key] * (1 + pct) }).walkAway - base;
    return { label: d.label, low: Math.min(lo, hi), high: Math.max(lo, hi), swing: Math.abs(hi - lo) };
  }).sort((a, b) => b.swing - a.swing);
}

// ---------- Funding ----------

export interface Sponsor {
  id: string;
  useCase: string;
  units: string;
  fit: "High" | "Medium";
  included: boolean;
  share: number; // % of the bet tranche
  late: boolean;
}

export const DEFAULT_SPONSORS: Sponsor[] = [
  { id: "fo", useCase: "Long-tail futures & options history", units: "Systematic Futures, Options", fit: "High", included: true, share: 50, late: false },
  { id: "eq", useCase: "Cross-listing & ADR links", units: "Systematic Equities, Equity Arbitrage", fit: "High", included: true, share: 35, late: false },
  { id: "cv", useCase: "Convertible hedge leg (stock + listed options)", units: "Convertibles", fit: "Medium", included: true, share: 15, late: false },
];

export const CATCH_UP = 1.5; // [A] late joiners pay 1.5×

export interface FundingResult {
  firm: number;
  bet: number;
  sponsorsIn: number;
  shareTotal: number;
  rows: { id: string; pay: number; base: number; credit: number }[];
  covered: number; // $ of the bet tranche with a named owner
  sponsored: boolean;
}

export function funding(fee: number, walkAway: number, sponsors: Sponsor[]): FundingResult {
  const firm = Math.max(0, Math.min(fee, walkAway));
  const bet = Math.max(0, fee - Math.max(0, walkAway));
  const active = sponsors.filter((s) => s.included && s.share > 0);
  const shareTotal = active.reduce((a, s) => a + s.share, 0);
  const capped = Math.min(shareTotal, 100);
  // Normalise only if over-subscribed; under-subscription leaves part of the bet unowned.
  const scale = shareTotal > 100 ? 100 / shareTotal : 1;
  const base = active.map((s) => ({ id: s.id, late: s.late, base: (bet * s.share * scale) / 100 }));
  const surcharge = base.filter((b) => b.late).reduce((a, b) => a + b.base * (CATCH_UP - 1), 0);
  const onTimeBase = base.filter((b) => !b.late).reduce((a, b) => a + b.base, 0);
  const rows = base.map((b) => {
    if (b.late) return { id: b.id, base: b.base, pay: b.base * CATCH_UP, credit: 0 };
    const credit = onTimeBase > 0 ? (surcharge * b.base) / onTimeBase : 0;
    return { id: b.id, base: b.base, pay: b.base - credit, credit };
  });
  const covered = (bet * capped) / 100;
  return { firm, bet, sponsorsIn: active.length, shareTotal, rows, covered, sponsored: bet <= 0 || capped >= 99.999 };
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
  creditOn: false,
  capOn: false,
  cap: 3,
  aiOn: false,
  aiCharge: 100_000,
  historyOn: false,
  exitCost: 100_000,
  evalFee: 150_000,
};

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
  green: { label: "Buy", color: "#2A785E", call: "Within the walk-away price: the firm tranche covers it." },
  blue: { label: "Buy, sponsored", color: "#203650", call: "Above walk-away, but every dollar of the gap has a named sponsor." },
  amber: { label: "Reshape", color: "#B27D2F", call: "Above what is owned: narrow the scope and lock the price before committing." },
  red: { label: "Walk", color: "#AB594C", call: "Still above with every lever pulled: build key venues in-house + OpenFIGI." },
};

export interface Verdict {
  zone: Zone;
  walkAway: number;
  fee: number;
  effective: number;
  ceiling: number;
  bestCase: number;
}

/** Sponsor ceiling = walk-away + the part of the bet tranche that has a named owner. */
export function verdict(walkAway: number, fee: number, fund: FundingResult, l: Levers): Verdict {
  const ceiling = Math.max(0, walkAway) + fund.covered;
  const effective = threeYear(fee, l).effective;
  const bestCase = threeYear(fee, {
    ...l,
    scopeOn: true,
    scopeCut: MAX_SCOPE_CUT,
    creditOn: true,
    capOn: true,
    cap: Math.min(l.cap, 3),
    aiOn: true,
    historyOn: true,
  }).effective;
  let zone: Zone;
  if (effective <= walkAway) zone = "green";
  else if (effective <= ceiling && fund.sponsored) zone = "blue";
  else if (bestCase <= ceiling) zone = "amber";
  else zone = "red";
  return { zone, walkAway, fee, effective, ceiling, bestCase };
}

// ---------- Formatting ----------

export const fmtM = (x: number, dp = 2) => `${x < 0 ? "−" : ""}$${(Math.abs(x) / 1e6).toFixed(dp)}M`;
export const fmtK = (x: number) => `${x < 0 ? "−" : ""}$${Math.round(Math.abs(x) / 1000).toLocaleString("en-US")}K`;
export const fmtUSD = (x: number) => `${x < 0 ? "−" : ""}$${Math.round(Math.abs(x)).toLocaleString("en-US")}`;

/** Gauge bands: green to walk-away, blue to sponsor ceiling, amber while full levers can still reach it, red beyond. */
export function dialBands(v: Verdict) {
  const walkAway = Math.max(0, v.walkAway);
  const ceiling = Math.max(walkAway, v.ceiling);
  const ratio = v.effective > 0 ? v.bestCase / v.effective : 1;
  const amberTo = Math.max(ceiling, ratio > 0 ? ceiling / ratio : ceiling);
  // Scale anchored to the walk-away price so the needle visibly swings as fee and levers change.
  const max = Math.max(walkAway * 2.4, v.effective * 1.08, ceiling * 1.2, Math.min(amberTo, walkAway * 4) * 1.1, 1);
  return { walkAway, ceiling, amberTo, max };
}

/** Effective cost if one lever were flipped: the lever's marginal impact. */
export function leverImpact(fee: number, l: Levers, key: "scopeOn" | "creditOn" | "capOn" | "aiOn" | "historyOn") {
  const now = threeYear(fee, l).effective;
  const flipped = threeYear(fee, { ...l, [key]: !l[key] }).effective;
  return l[key] ? now - flipped : flipped - now; // ≤ 0 means the lever saves money
}
