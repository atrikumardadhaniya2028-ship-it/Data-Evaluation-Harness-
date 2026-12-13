"use client";

import { Bar } from "react-chartjs-2";
import { C } from "./chart-setup";
import { MARKET_RENEWAL, ZONE_META, fmtK, fmtM, fmtUSD } from "@/lib/model";
import { useStore } from "@/lib/store";
import { FeeInput } from "./FundingTab";
import { Gauge } from "./Verdict";
import { Card, SectionHead, Tag, Toggle } from "./ui";

function Range({ label, value, min, max, step, fmt, onChange, disabled }: { label: string; value: number; min: number; max: number; step: number; fmt: (v: number) => string; onChange: (v: number) => void; disabled?: boolean }) {
  return (
    <div className={`ml-12 mt-1 ${disabled ? "opacity-40" : ""}`}>
      <div className="flex justify-between text-xs text-slate-600">
        <span>{label}</span>
        <b className="tabular text-navy">{fmt(value)}</b>
      </div>
      <input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={(e) => onChange(Number(e.target.value))} aria-label={label} />
    </div>
  );
}

export function NegotiateTab() {
  const { levers: l, setLevers, three, verdict: v } = useStore();
  const z = ZONE_META[v.zone];

  return (
    <div>
      <SectionHead label="Step 4 · Negotiate" title="Which levers close the gap?">
        When the price won&apos;t move, reshape the deal and lock the price early. Each lever changes the three-year effective cost, and the gauge moves with it.
      </SectionHead>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card>
          <div className="mb-3">
            <FeeInput />
          </div>
          <div className="flex flex-col gap-4">
            <div>
              <Toggle on={l.scopeOn} onChange={(x) => setLevers({ scopeOn: x })} label="Scope cut">
                Sponsors&apos; venues and history only, all entities.
              </Toggle>
              <Range label="Fee reduction" value={l.scopeCut} min={0} max={40} step={1} fmt={(x) => `−${x}%`} onChange={(x) => setLevers({ scopeCut: x })} disabled={!l.scopeOn} />
            </div>
            <div>
              <Toggle on={l.creditOn} onChange={(x) => setLevers({ creditOn: x })} label="Eval fee credited to year 1">
                The prepaid evaluation fee counts towards year 1 on conversion.
              </Toggle>
              <Range label={`Prepaid evaluation fee [A]`} value={l.evalFee} min={0} max={500_000} step={10_000} fmt={fmtK} onChange={(x) => setLevers({ evalFee: x })} />
            </div>
            <div>
              <Toggle on={l.capOn} onChange={(x) => setLevers({ capOn: x })} label="Renewal cap">
                Otherwise renewals rise at the {Math.round(MARKET_RENEWAL * 100)}% market average{" "}
                <Tag kind="S" note="Renewal increases for major vendors: 14% (2022), 18% (2023), 15% (2024), 10% (2025). Substantive Research & BCG Expand." />
              </Toggle>
              <Range label="Cap per year" value={l.cap} min={0} max={10} step={0.5} fmt={(x) => `${x}%`} onChange={(x) => setLevers({ cap: x })} disabled={!l.capOn} />
            </div>
            <div>
              <Toggle on={l.aiOn} onChange={(x) => setLevers({ aiOn: x })} label="AI rights in today's fee">
                Internal ML use included. Avoids AI charges of $30K–$1M{" "}
                <Tag kind="S" note="AI charges in 2026 vendor proposals: $30K–$1M; costs up to +50%. Substantive Research, BCG Expand, TRG Screen, via The TRADE (14 Oct 2026)." />
              </Toggle>
              <Range label="AI charge avoided, yrs 2–3 [A]" value={l.aiCharge} min={30_000} max={1_000_000} step={10_000} fmt={fmtK} onChange={(x) => setLevers({ aiCharge: x })} />
            </div>
            <div>
              <Toggle on={l.historyOn} onChange={(x) => setLevers({ historyOn: x })} label="History on exit">
                Keep paid-term data if we leave. Purge-on-exit clauses flagged{" "}
                <Tag kind="S" note="~70% of respondents said switching is challenging; purge-on-exit clauses flagged. FCA Wholesale Data Market Study (Feb 2024)." />
              </Toggle>
              <Range label="Cost to re-buy history at exit [A]" value={l.exitCost} min={0} max={500_000} step={10_000} fmt={fmtK} onChange={(x) => setLevers({ exitCost: x })} />
            </div>
          </div>
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <div className="label">3-year effective cost</div>
                <div className="tabular text-4xl font-bold text-navy">
                  {fmtM(v.effective)}
                  <span className="text-lg font-normal text-slate-500"> / yr</span>
                </div>
                <div className="tabular text-xs text-slate-600">{fmtM(three.total)} over three years</div>
              </div>
              <div className="text-right">
                <span className="inline-block rounded-full px-3 py-1 text-sm font-bold text-white" style={{ background: z.color }}>
                  {v.zone.toUpperCase()} · {z.label}
                </span>
                <div className="mt-1 max-w-xs text-xs text-slate-600">{z.call}</div>
              </div>
            </div>
            <div className="mt-5">
              <Gauge v={v} />
            </div>
            <div className="tabular mt-3 grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded bg-mint/60 p-2">
                <div className="text-slate-600">Walk-away</div>
                <b className="text-green">{fmtM(v.walkAway)}</b>
              </div>
              <div className="rounded bg-panel p-2">
                <div className="text-slate-600">Sponsor ceiling</div>
                <b className="text-sponsor">{fmtM(v.ceiling)}</b>
              </div>
              <div className="rounded bg-slate-100 p-2">
                <div className="text-slate-600">Best case, all levers</div>
                <b className="text-navy">{fmtM(v.bestCase)}</b>
              </div>
            </div>
          </Card>

          <Card>
            <div className="mb-2 text-sm font-bold text-navy">Three-year cost build-up</div>
            <div className="h-56">
              <Bar
                data={{
                  labels: ["Year 1", "Year 2", "Year 3"],
                  datasets: [
                    { label: "Licence fee", data: three.years, backgroundColor: C.navy, stack: "s" },
                    { label: "Eval fee (not credited)", data: [three.evalFee, 0, 0], backgroundColor: C.teal, stack: "s" },
                    { label: "AI charges", data: [0, three.aiCharges / 2, three.aiCharges / 2], backgroundColor: C.amber, stack: "s" },
                    { label: "History re-buy at exit", data: [0, 0, three.exitCost], backgroundColor: C.red, stack: "s" },
                  ],
                }}
                options={{
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { position: "bottom", labels: { boxWidth: 10 } },
                    tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${fmtUSD(Number(c.raw))}` } },
                  },
                  scales: {
                    x: { stacked: true, grid: { display: false } },
                    y: { stacked: true, ticks: { callback: (x) => fmtM(Number(x), 1) }, grid: { color: C.grid } },
                  },
                }}
              />
            </div>
          </Card>

          <Card className="bg-panel text-sm">
            <div className="label">Lock the conversion price</div>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <div>
                <b className="text-navy">They get</b>
                <ul className="mt-1 list-disc pl-4 text-xs text-slate-700">
                  <li>A clear path to a sale</li>
                  <li>A fixed decision date (day 90)</li>
                  <li>Data-quality feedback</li>
                </ul>
              </div>
              <div>
                <b className="text-navy">We get</b>
                <ul className="mt-1 list-disc pl-4 text-xs text-slate-700">
                  <li>Today&apos;s price locked</li>
                  <li>Eval fee credited to year 1</li>
                  <li>Renewal increases capped; term up to 3 years [A]</li>
                </ul>
              </div>
            </div>
            <p className="mt-2 text-xs text-slate-600">Conditional on day-90 criteria passing and the fee fitting the walk-away rule.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
