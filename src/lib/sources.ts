export interface SourceRow {
  claim: string;
  source: string;
  url?: string;
}

export const SOURCES: SourceRow[] = [
  { claim: "Renewal increases for major vendors: 14% (2022), 18% (2023), 15% (2024), 10% (2025)", source: "Substantive Research & BCG Expand (Feb 2025; Mar 2026), via Markets Media / The TRADE / Mondo Visione" },
  { claim: "AI charges in 2026 vendor proposals: $30K–$1M; costs up to +50%", source: "Substantive Research, BCG Expand, TRG Screen, via The TRADE (14 Oct 2026)" },
  { claim: "~70% of respondents said switching is challenging; purge-on-exit clauses flagged", source: "FCA Wholesale Data Market Study (Feb 2024)" },
  { claim: "90-day trials often too short; step-up pricing easier to approve; panellists estimate ~10% of onboardings end over compliance", source: "A-Team Insight panel (2 Apr 2026)" },
  { claim: "Global market data spend $49.2bn in 2025, +6.5%", source: "Burton-Taylor via Mondo Visione (Mar 2026)" },
  { claim: "SEC criticised ad hoc vendor diligence; re-diligence expected", source: "SEC Division of Examinations risk alert (Apr 2022)" },
  { claim: "FIGI: free, open identifier standard", source: "openfigi.com", url: "https://www.openfigi.com" },
  { claim: "Engineer / researcher pay", source: "Levels.fyi (2024); Ellis H-1B data from DOL filings (2025)" },
];

export interface AssumptionRow {
  item: string;
  value: string;
  tag: "S" | "D" | "A";
  basis: string;
}

/** Fixed (non-slider) assumptions used across tabs. Slider inputs are listed from the model. */
export const FIXED_ASSUMPTIONS: AssumptionRow[] = [
  { item: "Instrument basket", value: "Entered by the user", tag: "A", basis: "Public identifiers only; mapped live via OpenFIGI" },
  { item: "Sponsor pledges above walk-away", value: "$85K + $60K + $25K / yr", tag: "A", basis: "Your assumption; each sponsor's cap" },
  { item: "Late-joiner catch-up", value: "1.5×", tag: "A", basis: "Case response, page 2" },
  { item: "Market renewal increase (uncapped)", value: "10% / yr", tag: "S", basis: "Substantive Research & BCG Expand, 2025" },
  { item: "AI charge range", value: "$30K–$1M", tag: "S", basis: "The TRADE, 14 Oct 2026" },
  { item: "Contract term", value: "Up to 3 years", tag: "A", basis: "Case response, page 3" },
  { item: "Steering group decides at day 90", value: "Yes", tag: "A", basis: "Case response, page 2" },
  { item: "Day-30 data test", value: "≤ 0.5% mismatches; ≥ 99% of 500 links", tag: "A", basis: "Reviewer threshold: field-level match and a 500-link sample" },
  { item: "Day-45 point-in-time test", value: "500 links × 20 dates; ≥ 99% per date", tag: "A", basis: "Weighted to splits, ticker changes, rolls, mergers; no look-ahead; delisted names included" },
  { item: "Day-60 use-case test", value: "Idea-to-backtest time halved", tag: "A", basis: "Sponsors run their use cases on venues we lack" },
];
