// The prepaid-fee decision: the most the firm should pay up front for a paid evaluation.
//
//   3-yr surplus S = (walk-away + sponsor pledges − negotiated 3-yr average cost) × 3
//                    [D, live from Value, Funding and Negotiate]. Pledges count because sponsors pay
//                    for the part above walk-away: the deal is worth walk-away + pledges to the firm.
//   p              = chance the data passes the test                     [A]
//   staff          = staff time if the test runs to the end              [D]
//
//   fee credited to year 1:   max fee = p × S / (1 − p) − staff
//   not credited:             max fee = p × S − (1 − p) × staff
//
// Worst case (test fails): the fee + staff time (less if killed at day 30).
// The firm funds the evaluation fee up to the max; sponsors fund anything above it.

import type { Sponsor, ValueInputs } from "./model.ts";

/** Staff time spent on the test [A]: integration effort and the researchers who run it. */
export const TEST_STAFF = {
  integrationYears: 0.25, // eng-years to wire the trial feed in
  researchers: 2,
  researchDays: 20, // days each researcher spends testing
};

export const DEFAULT_PASS_PROB = 0.5; // [A]
export const MAX_PASS_PROB = 0.95; // keeps p / (1 − p) finite

/** Data-test thresholds for the paid evaluation [A]. */
export const TEST_THRESHOLDS = {
  day30: { mismatchMax: 0.005, sample: 500, correctMin: 0.99 },
  day45: { pastDates: 20, correctMin: 0.99, events: ["splits", "ticker changes", "futures rolls", "mergers"] }, // same 500 links, per date
  day60: { backtestSpeedup: 0.5 }, // idea-to-backtest time halved
};

export interface StaffTime {
  full: number; // test runs to day 90
  killed: number; // stopped at day 30: integration already spent, research not started
  integration: number;
  research: number;
}

export function staffTime(v: Pick<ValueInputs, "engCost" | "researcherDay">): StaffTime {
  const integration = TEST_STAFF.integrationYears * v.engCost;
  const research = TEST_STAFF.researchers * TEST_STAFF.researchDays * v.researcherDay;
  return { full: integration + research, killed: integration, integration, research };
}

const clampP = (p: number) => Math.min(MAX_PASS_PROB, Math.max(0, p));

/** Max prepaid fee with the fee credited to year 1 on conversion. */
export const maxFeeCredited = (p: number, surplus: number, staff: number) => {
  const q = clampP(p);
  return (q * surplus) / (1 - q) - staff;
};

/** Max prepaid fee when the fee is not credited back. */
export const maxFeeUncredited = (p: number, surplus: number, staff: number) => {
  const q = clampP(p);
  return q * surplus - (1 - q) * staff;
};

export interface Prepaid {
  p: number;
  surplus: number; // 3-yr, can be negative
  pledged: number; // sponsor pledges counted in the surplus, $/yr
  staff: StaffTime;
  credited: boolean; // the fee-credit lever on Negotiate
  withCredit: number; // raw formula, can be negative
  withoutCredit: number;
  max: number; // the one that applies now, floored at 0
  evalFee: number; // what the vendor asks up front
  firmPays: number; // min(evalFee, max)
  aboveMax: number; // evalFee − firmPays: sponsors fund it
  sponsorRows: { id: string; units: string; pay: number }[];
  unowned: number; // above max and no sponsor to take it
  worstCase: number; // evalFee + full staff time
  worstCaseKilled: number; // evalFee + staff if stopped at day 30
}

export function prepaid(args: {
  p: number;
  walkAway: number;
  negotiatedCost: number; // 3-yr average cost with the terms currently on Negotiate
  inputs: Pick<ValueInputs, "engCost" | "researcherDay">;
  credited: boolean;
  evalFee: number;
  sponsors: Sponsor[];
}): Prepaid {
  const p = clampP(args.p);
  const active = args.sponsors.filter((s) => s.included && s.pledge > 0);
  const pledged = active.reduce((a, s) => a + s.pledge, 0);
  const surplus = (Math.max(0, args.walkAway) + pledged - args.negotiatedCost) * 3;
  const staff = staffTime(args.inputs);
  const withCredit = maxFeeCredited(p, surplus, staff.full);
  const withoutCredit = maxFeeUncredited(p, surplus, staff.full);
  const max = Math.max(0, args.credited ? withCredit : withoutCredit);
  const firmPays = Math.min(args.evalFee, max);
  const aboveMax = Math.max(0, args.evalFee - firmPays);
  const sponsorRows = active.map((s) => ({ id: s.id, units: s.units, pay: pledged > 0 ? (aboveMax * s.pledge) / pledged : 0 }));
  return {
    p,
    surplus,
    pledged,
    staff,
    credited: args.credited,
    withCredit,
    withoutCredit,
    max,
    evalFee: args.evalFee,
    firmPays,
    aboveMax,
    sponsorRows,
    unowned: active.length ? 0 : aboveMax,
    worstCase: args.evalFee + staff.full,
    worstCaseKilled: args.evalFee + staff.killed,
  };
}
