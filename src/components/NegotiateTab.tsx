"use client";

import { ChevronDown, Lock } from "lucide-react";
import type { ReactNode } from "react";
import { Bar } from "react-chartjs-2";
import { tooltipStyle, useChartTokens } from "./chart-setup";
import { MARKET_RENEWAL, ZONE_META, dialBands, fmtK, fmtM, fmtUSD, leverImpact, threeYear, zoneChange, type Levers } from "@/lib/model";
import { prepaid } from "@/lib/prepaid";
import { useStore } from "@/lib/store";
import { FeeControl } from "./FundingTab";
import { NextStep, ScreenHeader } from "./screen";
import { ZoneChange } from "./Verdict";
import { Card, CardHead, Dial, Num, Slider, Switch, Tag, ZONE_TONE } from "./ui";

type LeverKey = "scopeOn" | "creditOn" | "capOn" | "aiOn" | "historyOn";

function LeverCard({ k, title, desc, children }: { k: LeverKey; title: string; desc: ReactNode; children?: ReactNode }) {
  const { levers: l, setLevers, fee } = useStore();
  const on = l[k];
  const impact = leverImpact(fee, l, k); // negative = saves
  return (
    <div className={`rounded-xl border px-4 py-3 transition-colors ${on ? "border-primary-text/40 bg-primary/10" : "border-line bg-surface"}`}>
      <div className="flex items-start gap-3">
        <div className="pt-0.5">
          <Switch on={on} onChange={(v) => setLevers({ [k]: v } as Partial<Levers>)} label={title} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <span className="text-[13px] font-medium text-fg">{title}</span>
            <span className={`num shrink-0 text-[12px] ${impact < -1 ? "text-buy" : "text-faint"}`} title={on ? "Saving from this lever" : "Saving if you turn this on"}>
              {impact < -1 ? `−${fmtK(-impact)}/yr` : "±$0"}
            </span>
          </div>
          <div className="mt-0.5 text-[12px] leading-snug text-muted">{desc}</div>
          {children && <div className="mt-2">{children}</div>}
        </div>
      </div>
    </div>
  );
}

function Param({ label, value, children }: { label: ReactNode; value: string; children: ReactNode }) {
  return (
    <div>
      <div className="mb-0.5 flex justify-between text-[11px] text-muted">
        <span>{label}</span>
        <span className="num text-fg-2">{value}</span>
      </div>
      {children}
    </div>
  );
}

/** The credit lever also sets the max prepaid fee (see Value). */
function PrepayImpact() {
  const { levers: l, fee, lines, inputs, sponsors, passProb, prepay, go } = useStore();
  const flipped = prepaid({ p: passProb, walkAway: lines.walkAway, negotiatedCost: threeYear(fee, { ...l, creditOn: !l.creditOn }).effective, inputs, credited: !l.creditOn, evalFee: l.evalFee, sponsors });
  return (
    <button type="button" onClick={() => go("value")} className="mt-2 block w-full rounded-md bg-surface-2 px-2.5 py-1.5 text-left text-[11.5px] text-fg-2 hover:bg-surface-3">
      Max prepaid fee <b className="num text-fg">{fmtM(prepay.max)}</b> now · <span className="num">{fmtM(flipped.max)}</span> if {l.creditOn ? "not credited (the fee also returns to the 3-year cost)" : "credited"}. Firm funds up to it; sponsors fund the rest of{" "}
      <span className="num">{fmtK(l.evalFee)}</span>.
    </button>
  );
}

export function NegotiateTab() {
  const { levers: l, setLevers, three, verdict: v, fee } = useStore();
  const t = useChartTokens();
  const z = ZONE_META[v.zone];
  const tone = ZONE_TONE[v.zone];
  const bands = dialBands(v);
  const change = zoneChange(v);
  const leversOn = [l.scopeOn, l.creditOn, l.capOn, l.aiOn, l.historyOn].filter(Boolean).length;

  const answer =
    v.zone === "green" ? (
      <>Closed. At <b className="num font-semibold text-fg">{fmtM(v.effective)}</b>/yr the deal sits inside the walk-away price: buy.</>
    ) : v.zone === "blue" ? (
      <>Closed with sponsors. <b className="num font-semibold text-fg">{fmtM(v.effective)}</b>/yr is above walk-away, but sponsor pledges cover the gap (ceiling <b className="num font-semibold text-fg">{fmtM(v.ceiling)}</b>): buy.</>
    ) : v.zone === "amber" ? (
      <>
        Not yet: <b className="num font-semibold text-fg">{fmtM(v.effective)}</b>/yr vs a <b className="num font-semibold text-fg">{fmtM(v.ceiling)}</b> ceiling (walk-away + pledges). With every lever on it
        falls to <b className="num font-semibold text-fg">{fmtM(v.allLevers)}</b>, which is {ZONE_META[v.allLeversZone].label}: reshape the deal and lock the price.
      </>
    ) : (
      <>
        No. Even with every lever on it costs <b className="num font-semibold text-fg">{fmtM(v.allLevers)}</b>/yr against a {fmtM(v.ceiling)} ceiling (walk-away + pledges). Walk: build key venues in-house + OpenFIGI.
      </>
    );

  return (
    <div>
      <ScreenHeader id="negotiate" tone={v.zone === "green" ? "buy" : v.zone === "blue" ? "sponsor" : v.zone} answer={answer} />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        {/* Levers */}
        <div className="flex flex-col gap-2.5">
          <Card>
            <FeeControl />
          </Card>
          <div className="flex items-center justify-between px-1 pt-1">
            <span className="eyebrow">Levers · {leversOn}/5 on</span>
            <span className="text-[11px] text-muted">saving per year, 3-yr average</span>
          </div>
          <LeverCard k="scopeOn" title="Scope cut" desc="Sponsors' venues and history only, all entities.">
            <Param label="Fee reduction" value={`−${l.scopeCut}%`}>
              <Slider value={l.scopeCut} min={0} max={40} step={1} onChange={(x) => setLevers({ scopeCut: x })} label="Scope cut fee reduction" disabled={!l.scopeOn} />
            </Param>
          </LeverCard>
          <LeverCard k="creditOn" title="Eval fee credited to year 1" desc="The prepaid evaluation fee counts towards year 1 on conversion.">
            <Param label={<span className="flex items-center gap-1">Prepaid evaluation fee <Tag kind="A" note="Your assumption; set your own." /></span>} value={fmtK(l.evalFee)}>
              <Slider value={l.evalFee} min={0} max={500_000} step={10_000} onChange={(x) => setLevers({ evalFee: x })} label="Prepaid evaluation fee" />
            </Param>
            <PrepayImpact />
          </LeverCard>
          <LeverCard
            k="capOn"
            title="Renewal cap"
            desc={
              <span className="inline-flex flex-wrap items-center gap-1">
                Otherwise renewals rise at the {Math.round(MARKET_RENEWAL * 100)}% market average
                <Tag kind="S" note="Renewal increases for major vendors: 14% (2022), 18% (2023), 15% (2024), 10% (2025). Substantive Research & BCG Expand." />
              </span>
            }
          >
            <Param label="Cap per year" value={`${l.cap}%`}>
              <Slider value={l.cap} min={0} max={10} step={0.5} onChange={(x) => setLevers({ cap: x })} label="Renewal cap per year" disabled={!l.capOn} />
            </Param>
          </LeverCard>
          <LeverCard
            k="aiOn"
            title="AI rights in today's fee"
            desc={
              <span className="inline-flex flex-wrap items-center gap-1">
                Internal ML use included. Avoids AI charges of $30K–$1M
                <Tag kind="S" note="AI charges in 2026 vendor proposals: $30K–$1M; costs up to +50%. Substantive Research, BCG Expand, TRG Screen, via The TRADE (14 Oct 2026)." />
              </span>
            }
          >
            <Param label={<span className="flex items-center gap-1">AI charge avoided, years 2–3 <Tag kind="A" note="Chosen inside the sourced $30K–$1M range." /></span>} value={fmtK(l.aiCharge)}>
              <Slider value={l.aiCharge} min={30_000} max={1_000_000} step={10_000} onChange={(x) => setLevers({ aiCharge: x })} label="AI charge avoided" />
            </Param>
          </LeverCard>
          <LeverCard
            k="historyOn"
            title="History on exit"
            desc={
              <span className="inline-flex flex-wrap items-center gap-1">
                Keep paid-term data if we leave. Purge-on-exit clauses flagged
                <Tag kind="S" note="~70% of respondents said switching is challenging; purge-on-exit clauses flagged. FCA Wholesale Data Market Study (Feb 2024)." />
              </span>
            }
          >
            <Param label={<span className="flex items-center gap-1">Cost to re-buy history at exit <Tag kind="A" note="Your assumption; set your own." /></span>} value={fmtK(l.exitCost)}>
              <Slider value={l.exitCost} min={0} max={500_000} step={10_000} onChange={(x) => setLevers({ exitCost: x })} label="Cost to re-buy history at exit" />
            </Param>
          </LeverCard>
        </div>

        {/* Result */}
        <div className="flex min-w-0 flex-col gap-4 lg:sticky lg:top-[120px] lg:h-fit">
          <Card className="overflow-hidden">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="eyebrow">3-year effective cost</div>
                <div className="mt-1 flex items-baseline gap-1">
                  <Num value={v.effective} format={(x) => fmtM(x)} className="text-[34px] font-semibold leading-none text-fg" />
                  <span className="text-sm text-muted">/ yr</span>
                </div>
                <Num value={three.total} format={(x) => `${fmtM(x)} over three years`} className="mt-1 block text-[11px] text-muted" />
              </div>
              <span className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-semibold uppercase tracking-wide ring-1 ring-inset ${tone.bg} ${tone.text}`}>
                <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
                {z.label}
              </span>
            </div>
            {change && <ZoneChange text={change} className="mt-2 inline-flex" />}
            <div className="mx-auto mt-2 max-w-[360px]">
              <Dial value={v.effective} bands={bands} size={320} />
            </div>
            <div className="mt-1 grid grid-cols-3 divide-x divide-line rounded-lg border border-line text-center">
              {[
                { k: "Walk-away", v: v.walkAway, c: "text-buy" },
                { k: "Walk-away + pledges", v: v.ceiling, c: "text-sponsor" },
                { k: "All levers on", v: v.allLevers, c: "text-fg" },
              ].map((x) => (
                <div key={x.k} className="px-2 py-2">
                  <div className="text-[10px] uppercase tracking-wider text-faint">{x.k}</div>
                  <Num value={x.v} format={(n) => fmtM(n)} className={`text-[14px] font-medium ${x.c}`} />
                </div>
              ))}
            </div>
            <p className="mt-3 text-[12px] text-fg-2">{z.call}</p>
          </Card>

          <Card>
            <CardHead title="Three-year cost build-up" hint={`Quote ${fmtM(fee)}/yr${l.scopeOn ? `, −${l.scopeCut}% scope` : ""}; renewals ${l.capOn ? `capped at ${l.cap}%` : `at the ${MARKET_RENEWAL * 100}% market average`}.`} />
            <div className="h-48">
              <Bar
                key={t.text}
                data={{
                  labels: ["Year 1", "Year 2", "Year 3"],
                  datasets: [
                    { label: "Licence fee", data: three.years, backgroundColor: t.primary, stack: "s", borderRadius: 2 },
                    { label: "Eval fee (not credited)", data: [three.evalFee, 0, 0], backgroundColor: t.teal, stack: "s", borderRadius: 2 },
                    { label: "AI charges", data: [0, three.aiCharges / 2, three.aiCharges / 2], backgroundColor: t.amber, stack: "s", borderRadius: 2 },
                    { label: "History re-buy at exit", data: [0, 0, three.exitCost], backgroundColor: t.red, stack: "s", borderRadius: 2 },
                  ],
                }}
                options={{
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { position: "bottom", labels: { boxWidth: 8, boxHeight: 8, color: t.muted, font: { size: 11 } } },
                    tooltip: { ...tooltipStyle(t), callbacks: { label: (c) => ` ${c.dataset.label}: ${fmtUSD(Number(c.raw))}` } },
                  },
                  scales: {
                    x: { stacked: true, border: { display: false }, grid: { display: false } },
                    y: { stacked: true, border: { display: false }, ticks: { callback: (x) => fmtM(Number(x), 1), font: { family: t.mono, size: 10 } }, grid: { color: t.grid } },
                  },
                }}
              />
            </div>
          </Card>

          <details className="group rounded-xl border border-line bg-surface">
            <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-[13px] font-medium text-fg">
              <Lock size={14} className="text-muted" />
              Lock the conversion price
              <ChevronDown size={14} className="ml-auto -rotate-90 text-muted transition-transform group-open:rotate-0" />
            </summary>
            <div className="grid gap-4 border-t border-line px-4 py-3 text-[12px] sm:grid-cols-2">
              <div>
                <div className="eyebrow mb-1">They get</div>
                <ul className="space-y-0.5 text-fg-2">
                  <li>· A clear path to a sale</li>
                  <li>· A fixed decision date (day 90)</li>
                  <li>· Data-quality feedback</li>
                </ul>
              </div>
              <div>
                <div className="eyebrow mb-1">We get</div>
                <ul className="space-y-0.5 text-fg-2">
                  <li>· Today&apos;s price locked</li>
                  <li>· Eval fee credited to year 1</li>
                  <li>· Renewal increases capped; term up to 3 years</li>
                </ul>
              </div>
              <p className="text-muted sm:col-span-2">Conditional on day-90 criteria passing and the fee fitting the walk-away rule.</p>
            </div>
          </details>
        </div>
      </div>

      <NextStep from="negotiate" />
    </div>
  );
}
