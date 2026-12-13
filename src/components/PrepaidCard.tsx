"use client";

import { fmtK, fmtM } from "@/lib/model";
import { TEST_STAFF } from "@/lib/prepaid";
import { useStore } from "@/lib/store";
import { Card, CardHead, Slider, Switch, Tag } from "./ui";

/** How the credit changes the answer, in words. */
export function creditEffect(withCredit: number, withoutCredit: number): string {
  if (withCredit <= 0 && withoutCredit <= 0) return "Neither version is positive at current terms.";
  if (withoutCredit <= 0) return "Only the credit makes a prepaid test worth it.";
  const r = withCredit / withoutCredit;
  if (Math.abs(r - 2) < 0.05) return "The credit doubles it.";
  return r > 1 ? `The credit raises it ${r.toFixed(1)}×.` : "The credit doesn't raise it here.";
}

function Fig({ k, v, tone, sub }: { k: string; v: string; tone?: string; sub?: string }) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-[10px] uppercase tracking-wider text-faint">{k}</span>
      <span className={`num text-[20px] font-semibold ${tone ?? "text-fg"}`}>{v}</span>
      {sub && <span className="text-[11px] text-muted">{sub}</span>}
    </div>
  );
}

export function PrepaidCard() {
  const { prepay: x, passProb, setPassProb, levers, setLevers, verdict: v, lines, go } = useStore();
  const none = x.withCredit <= 0 && x.withoutCredit <= 0;
  return (
    <Card className="mb-5">
      <CardHead
        title="Max prepaid fee"
        hint="The most worth paying up front for a paid evaluation, given the chance the data passes. Surplus counts walk-away plus sponsor pledges, live from Value, Funding and Negotiate."
        right={<Tag kind="D" note="Derived: surplus from walk-away + sponsor pledges − the negotiated 3-year cost; staff time from the loaded engineer cost and researcher day rate." />}
      />
      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)]">
        <div className="space-y-3 text-[12px]">
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-fg-2">
                Chance the test passes <Tag kind="A" note="Your assumption; default 50%." />
              </span>
              <span className="num text-fg">{Math.round(passProb * 100)}%</span>
            </div>
            <Slider value={Math.round(passProb * 100)} min={5} max={95} step={5} onChange={(p) => setPassProb(p / 100)} label="Chance the test passes" />
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-fg-2">
              Staff time if the test runs{" "}
              <Tag kind="D" note={`${TEST_STAFF.integrationYears} eng-yr integration × loaded engineer cost (${fmtK(x.staff.integration)}) + ${TEST_STAFF.researchers} researchers × ${TEST_STAFF.researchDays} days × day rate (${fmtK(x.staff.research)}).`} />
            </span>
            <span className="num text-fg">{fmtM(x.staff.full)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-fg-2">
              Staff time if killed at day 30 <Tag kind="D" note="Integration already spent; the research work hasn't started." />
            </span>
            <span className="num text-fg">{fmtM(x.staff.killed)}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-fg-2">Fee credited to year 1</span>
            <Switch on={levers.creditOn} onChange={(on) => setLevers({ creditOn: on })} label="Fee credited to year 1" />
          </div>
          <p className="text-[11px] text-muted">
            Same switch as the credit lever on{" "}
            <button type="button" className="font-medium text-primary-text hover:underline" onClick={() => go("negotiate")}>
              Negotiate
            </button>
            .
          </p>
        </div>

        <div className="min-w-0">
          <div className="grid gap-4 sm:grid-cols-3">
            <Fig k="3-yr surplus" v={fmtM(x.surplus)} tone={x.surplus > 0 ? "text-buy" : "text-red"} sub={`(${fmtM(Math.max(0, lines.walkAway))} + ${fmtM(x.pledged)} pledges − ${fmtM(v.effective)}) × 3`} />
            <Fig k="With credit" v={fmtM(Math.max(0, x.withCredit))} tone={levers.creditOn ? "text-primary-text" : "text-muted"} sub="p × S ÷ (1 − p) − staff" />
            <Fig k="Without credit" v={fmtM(Math.max(0, x.withoutCredit))} tone={!levers.creditOn ? "text-primary-text" : "text-muted"} sub="p × S − (1 − p) × staff" />
          </div>
          <div className="mt-3 rounded-md bg-surface-2 px-3 py-2 text-[12.5px] text-fg">
            {none ? (
              <>
                <b>Don&apos;t prepay at current terms.</b> The negotiated 3-year cost ({fmtM(v.effective)}/yr) is above walk-away + sponsor pledges ({fmtM(v.ceiling)}/yr), so there is no surplus to risk. Sponsors fund
                the whole {fmtK(x.evalFee)} evaluation fee, or the terms on Negotiate must bring the cost below {fmtM(v.ceiling)}/yr.
              </>
            ) : (
              <>
                <b>
                  Prepay up to {fmtM(x.max)}
                  {levers.creditOn ? " (credited)" : " (not credited)"}.
                </b>{" "}
                {creditEffect(x.withCredit, x.withoutCredit)} The vendor asks {fmtK(x.evalFee)}: the firm funds {fmtK(x.firmPays)}
                {x.aboveMax > 0 ? `, sponsors fund the ${fmtK(x.aboveMax)} above it` : ""}.
              </>
            )}
          </div>
          <p className="mt-2 text-[12px] text-fg-2">
            <b className="text-fg">Worst case, if the test fails:</b> the {fmtK(x.evalFee)} fee + ≤ {fmtM(x.staff.full)} staff time ({fmtM(x.worstCase)} in all; {fmtM(x.worstCaseKilled)} if we stop at day
            30).
          </p>
        </div>
      </div>
    </Card>
  );
}
