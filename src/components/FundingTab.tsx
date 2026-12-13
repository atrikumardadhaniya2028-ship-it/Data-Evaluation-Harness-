"use client";

import { ChevronDown, Minus, Plus, ShieldCheck } from "lucide-react";
import { CATCH_UP, fmtK, fmtM, type Sponsor } from "@/lib/model";
import { useStore } from "@/lib/store";
import { NextStep, ScreenHeader } from "./screen";
import { Card, CardHead, Kpi, Num, Pill, Slider, Switch, Tag } from "./ui";

/** Quoted fee: shared by Funding and Negotiate. */
export function FeeControl({ compact = false }: { compact?: boolean }) {
  const { fee, setFee } = useStore();
  const bump = (d: number) => setFee(Math.max(0, fee + d));
  return (
    <div className={compact ? "" : "flex flex-col gap-2"}>
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[12px] text-fg-2">
          Quoted annual fee <Tag kind="A" note="Default quote. Replace with the vendor's number. Tip: ⌘K → type 750k." />
        </span>
        <div className="flex items-center rounded-lg border border-line bg-surface-2">
          <button type="button" onClick={() => bump(-10_000)} className="flex h-8 w-7 items-center justify-center text-muted hover:text-fg" aria-label="Decrease fee by $10K">
            <Minus size={13} />
          </button>
          <span className="num text-[13px] text-faint">$</span>
          <input
            type="number"
            min={0}
            step={10_000}
            value={fee}
            onChange={(e) => setFee(Math.max(0, Number(e.target.value) || 0))}
            className="num h-8 w-[84px] bg-transparent px-1 text-right text-[13px] text-fg outline-none"
            aria-label="Quoted annual fee in dollars"
          />
          <button type="button" onClick={() => bump(10_000)} className="flex h-8 w-7 items-center justify-center text-muted hover:text-fg" aria-label="Increase fee by $10K">
            <Plus size={13} />
          </button>
        </div>
      </div>
      <Slider value={Math.min(fee, 1_500_000)} min={0} max={1_500_000} step={10_000} onChange={setFee} label="Quoted annual fee" />
    </div>
  );
}

function FeeBar() {
  const { fund, lines } = useStore();
  const total = Math.max(fund.cost, lines.walkAway, 1);
  const firmPct = (100 * fund.firm) / total;
  const betPct = (100 * fund.gap) / total;
  const ownedPct = fund.gap > 0 ? (betPct * fund.covered) / fund.gap : 0;
  const walkPct = (100 * Math.max(0, lines.walkAway)) / total;
  return (
    <div>
      <div className="relative pt-5">
        <div className="absolute top-0 -translate-x-1/2 text-[10.5px] text-muted transition-all duration-500" style={{ left: `${Math.min(walkPct, 100)}%` }}>
          <span className="num whitespace-nowrap">walk-away {fmtM(lines.walkAway)}</span>
        </div>
        <div className="flex h-11 w-full overflow-hidden rounded-lg border border-dashed border-line-strong">
          <div className="flex h-full items-center bg-buy px-3 transition-all duration-500" style={{ width: `${firmPct}%` }}>
            {firmPct > 18 && <span className="num truncate text-[12px] font-medium text-white">Firm {fmtM(fund.firm)}</span>}
          </div>
          {fund.gap > 0 && (
            <div className="relative h-full border-l-2 border-surface transition-all duration-500" style={{ width: `${betPct}%` }}>
              <div className="hatch absolute inset-y-0 left-0 transition-all duration-500" style={{ width: `${(100 * ownedPct) / betPct}%` }} />
              <div className="hatch-empty absolute inset-y-0 right-0 transition-all duration-500" style={{ width: `${100 - (100 * ownedPct) / betPct}%` }} />
              {betPct > 12 && <span className="num absolute inset-0 flex items-center px-3 text-[12px] font-medium text-white [text-shadow:0_0_4px_rgb(0_0_0/0.6)]">Gap {fmtM(fund.gap)}</span>}
            </div>
          )}
        </div>
        <div className="absolute top-4 h-[52px] w-px bg-fg/60 transition-all duration-500" style={{ left: `${Math.min(walkPct, 100)}%` }} />
      </div>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[11px] text-muted">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-buy" /> Firm tranche · central data budget
        </span>
        <span className="flex items-center gap-1.5">
          <span className="hatch h-2.5 w-2.5 rounded-sm" /> Gap · covered by sponsor pledges
        </span>
        <span className="flex items-center gap-1.5">
          <span className="hatch-empty h-2.5 w-2.5 rounded-sm ring-1 ring-line-strong" /> No owner yet
        </span>
        <span className="flex items-center gap-1.5">
          <ShieldCheck size={12} /> Legal & Compliance gate the whole bar: veto, not owners
        </span>
      </div>
    </div>
  );
}

export function FundingTab() {
  const { sponsors, setSponsors, fund, lines, verdict: v, prepay, go } = useStore();
  const upd = (id: string, p: Partial<Sponsor>) => setSponsors(sponsors.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const rowOf = (id: string) => fund.rows.find((r) => r.id === id);
  const unowned = fund.unowned;
  const owned = fund.gap > 0 ? (100 * fund.covered) / fund.gap : 100;
  const basis = v.leversOn > 0 ? `3-year average cost after ${v.leversOn} lever${v.leversOn > 1 ? "s" : ""}` : "3-year average cost, no levers yet";

  let tone: "buy" | "sponsor" | "amber" | "red" = "sponsor";
  let answer: React.ReactNode;
  if (fund.gap <= 0) {
    tone = "buy";
    answer = (
      <>
        The {basis} (<b className="num font-semibold text-fg">{fmtM(fund.cost)}</b>/yr) is within the walk-away price, so the central data budget owns all of it. No sponsors needed.
      </>
    );
  } else if (fund.sponsorsIn === 0) {
    tone = "red";
    answer = (
      <>
        No owner for the gap: the {basis} is <b className="num font-semibold text-fg">{fmtM(fund.gap)}</b>/yr above walk-away and no sponsor has pledged. Reshape or walk.
      </>
    );
  } else if (!fund.sponsored) {
    tone = "amber";
    answer = (
      <>
        Pledges cover <b className="num font-semibold text-fg">{fmtM(fund.covered)}</b> of the <b className="num font-semibold text-fg">{fmtM(fund.gap)}</b>/yr gap on the {basis}; <b className="num font-semibold text-fg">{fmtM(unowned)}</b> has no owner. Pull levers on Negotiate, add a sponsor, or walk.
      </>
    );
  } else {
    answer = (
      <>
        On the {basis}, the central budget owns <b className="num font-semibold text-fg">{fmtM(fund.firm)}</b>; {fund.sponsorsIn} sponsor{fund.sponsorsIn > 1 ? "s" : ""} cover the{" "}
        <b className="num font-semibold text-fg">{fmtM(fund.gap)}</b> above it. Every dollar has an owner.
      </>
    );
  }

  return (
    <div>
      <ScreenHeader id="funding" tone={tone} answer={answer} />

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,1fr))]">
        <Card>
          <FeeControl />
        </Card>
        <Kpi label="Firm tranche" value={fund.firm} format={(x) => fmtM(x)} tone="buy" foot={<span>central budget, ≤ {fmtM(Math.max(0, lines.walkAway))}</span>} />
        <Kpi label="Gap above walk-away" value={fund.gap} format={(x) => fmtM(x)} tone="sponsor" foot={<span className="num">pledged {fmtM(fund.pledged)} / yr</span>} />
        <Kpi label="Gap covered" value={owned} format={(x) => `${x.toFixed(0)}%`} tone={owned >= 99.9 ? "buy" : owned > 0 ? "amber" : "red"} foot={unowned > 0 ? <span className="num text-red">{fmtM(unowned)} unowned</span> : "fully owned"} />
      </div>

      <Card className="mt-4">
        <CardHead title={`Who pays for which dollar · ${fmtM(fund.cost)} / yr`} hint={`Split of the ${basis}, the same number the verdict uses. Up to walk-away the firm pays; above it, sponsor pledges.`} />
        <FeeBar />
      </Card>

      <Card pad={false} className="mt-4 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div>
            <div className="text-[13px] font-semibold">Sponsors · at most three use cases</div>
            <div className="text-[11px] text-muted">Each sponsor pledges up to a fixed $/yr above walk-away and pays its pro-rata part of the gap. Late joiners pay {CATCH_UP}×.</div>
          </div>
          <Num value={fund.rows.reduce((a, r) => a + r.pay, 0)} format={(x) => `${fmtK(x)} / yr`} className="text-[13px] text-fg" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-line text-[10.5px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 font-medium">Sponsor</th>
                <th className="px-2 py-2 font-medium">Use case</th>
                <th className="px-2 py-2 font-medium">Fit</th>
                <th className="px-2 py-2 text-right font-medium">Pledge / yr</th>
                <th className="px-2 py-2 font-medium">
                  <span className="flex items-center gap-1">
                    Joins late <Tag kind="A" note={`Late joiners pay ${CATCH_UP}×; the surcharge is credited back to on-time sponsors.`} />
                  </span>
                </th>
                <th className="px-4 py-2 text-right font-medium">Pays / yr</th>
              </tr>
            </thead>
            <tbody>
              {sponsors.map((s) => {
                const r = rowOf(s.id);
                return (
                  <tr key={s.id} className={`border-b border-line/70 last:border-0 transition-opacity ${s.included ? "" : "opacity-45"}`}>
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <Switch on={s.included} onChange={(v) => upd(s.id, { included: v })} label={`Sponsor: ${s.units}`} />
                        <span className="font-medium text-fg">{s.units}</span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-fg-2">{s.useCase}</td>
                    <td className="px-2 py-2.5">
                      <Pill tone={s.fit === "High" ? "buy" : "amber"}>{s.fit}</Pill>
                    </td>
                    <td className="px-2 py-2.5 text-right">
                      <span className="inline-flex items-center rounded-md border border-line bg-surface-2 pl-2">
                        <span className="num text-faint">$</span>
                        <input
                          type="number"
                          min={0}
                          step={5_000}
                          value={s.pledge}
                          disabled={!s.included}
                          onChange={(e) => upd(s.id, { pledge: Math.max(0, Number(e.target.value) || 0) })}
                          className="num h-7 w-[78px] bg-transparent px-1 text-right text-[12px] text-fg outline-none"
                          aria-label={`Pledge per year for ${s.units}`}
                        />
                      </span>
                    </td>
                    <td className="px-2 py-2.5">
                      <Switch on={s.late} onChange={(v) => upd(s.id, { late: v })} label={`${s.units} joins late`} />
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {r ? (
                        <div className="flex flex-col items-end">
                          <Num value={r.pay} format={fmtK} className="text-[13px] text-fg" />
                          {s.late && <span className="num text-[10.5px] text-amber">{CATCH_UP}× catch-up</span>}
                          {r.credit > 0 && <span className="num text-[10.5px] text-buy">−{fmtK(r.credit)} credit-back</span>}
                        </div>
                      ) : (
                        <span className="text-faint">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      <details className="group mt-4 rounded-xl border border-line bg-surface">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[13px] font-medium text-fg">
          <ChevronDown size={14} className="text-muted transition-transform group-open:rotate-0 -rotate-90" />
          Governance rules · Want → Pay → Run → Clear
        </summary>
        <div className="grid gap-px border-t border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
          {[
            { k: "Want", t: "Sprawl", f: "Max three sponsored use cases; venue list frozen at Stage 0." },
            { k: "Pay", t: "Free riders", f: "Sponsors get credit-back and set the scope; late joiners pay 1.5×." },
            { k: "Run", t: "Sunk cost", f: "Kill criteria fixed before day 1; a steering group decides at day 90." },
            { k: "Clear", t: "Speed vs rigour", f: "Research-only evaluation: light review now, full review at production." },
          ].map((x) => (
            <div key={x.k} className="bg-surface p-4">
              <div className="eyebrow">{x.k}</div>
              <div className="mt-1 text-[12px] text-red">Tension · {x.t}</div>
              <div className="mt-1 text-[12px] text-fg-2">{x.f}</div>
            </div>
          ))}
        </div>
      </details>

      <Card className="mt-4">
        <CardHead
          title={`Who pays for the evaluation fee · ${fmtK(prepay.evalFee)} up front`}
          hint="The firm funds the prepaid fee up to the max prepaid fee from Value; sponsors fund anything above it, in proportion to their pledges."
          right={<Tag kind="D" note="Derived from the max prepaid fee (Value) and the sponsor pledges on this screen." />}
        />
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-faint">Firm (≤ max prepaid fee)</div>
            <div className="num text-[18px] font-semibold text-fg">{fmtK(prepay.firmPays)}</div>
            <button type="button" onClick={() => go("value")} className="text-[11px] text-primary-text hover:underline">
              Max {fmtM(prepay.max)}
              {prepay.credited ? " (credited)" : ""} →
            </button>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-faint">Sponsors (above it)</div>
            <div className="num text-[18px] font-semibold text-fg">{fmtK(prepay.aboveMax - prepay.unowned)}</div>
            <div className="text-[11px] text-muted">{prepay.sponsorRows.filter((r) => r.pay > 0).map((r) => `${r.units.split(",")[0]} ${fmtK(r.pay)}`).join(" · ") || "none needed"}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-wider text-faint">Unowned</div>
            <div className={`num text-[18px] font-semibold ${prepay.unowned > 0 ? "text-red" : "text-muted"}`}>{fmtK(prepay.unowned)}</div>
            <div className="text-[11px] text-muted">Worst case if the test fails: fee + ≤ {fmtM(prepay.staff.full)} staff time</div>
          </div>
        </div>
      </Card>

      <NextStep from="funding" />
    </div>
  );
}
