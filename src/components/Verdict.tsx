"use client";

import { ZONE_META, fmtM, type Verdict as V } from "@/lib/model";
import { useStore } from "@/lib/store";

export function oneLineCall(v: V, sponsored: boolean, gapPct: number | null): string {
  const gapNote = gapPct === null ? "" : gapPct < 50 ? " Gap confirmed by the FIGI check." : " Free FIGI already covers most links: the gap is thin.";
  switch (v.zone) {
    case "green":
      return `Buy: ${fmtM(v.effective)}/yr effective is inside the ${fmtM(v.walkAway)} walk-away.${gapNote}`;
    case "blue":
      return `Buy: the ${fmtM(v.effective - v.walkAway)} above walk-away is owned by sponsors.${gapNote}`;
    case "amber":
      return `Reshape: ${sponsored ? "uncapped terms push cost past what sponsors own" : "no owner for the gap"}; pull levers before signing.${gapNote}`;
    case "red":
      return `Walk: even with every lever, ${fmtM(v.bestCase)}/yr beats the ${fmtM(v.ceiling)} ceiling. Build key venues + OpenFIGI.${gapNote}`;
  }
}

export function VerdictBar() {
  const { verdict: v, fee, fund, gap, figi } = useStore();
  const z = ZONE_META[v.zone];
  const gapPct = figi ? gap.pctCross : null;
  return (
    <div className="no-print sticky top-0 z-40 border-b border-slate-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 text-sm">
        <span className="label hidden sm:inline">Live verdict</span>
        <Stat k="Walk-away" v={`${fmtM(v.walkAway)}/yr`} />
        <Stat k="Quoted fee" v={`${fmtM(fee)}/yr`} />
        <Stat k="3-yr effective" v={`${fmtM(v.effective)}/yr`} />
        {figi && <Stat k="Cross-asset linked (free)" v={`${gap.pctCross.toFixed(0)}%`} />}
        <span className="inline-flex items-center gap-2 rounded-full px-3 py-0.5 text-xs font-bold text-white" style={{ background: z.color }}>
          <span className="h-2 w-2 rounded-full bg-white/80" />
          {v.zone.toUpperCase()} · {z.label}
        </span>
        <span className="basis-full text-xs text-slate-700 lg:basis-auto lg:flex-1">{oneLineCall(v, fund.sponsored, gapPct)}</span>
      </div>
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <span className="whitespace-nowrap">
      <span className="text-xs text-slate-500">{k} </span>
      <b className="tabular text-navy">{v}</b>
    </span>
  );
}

/** Horizontal colour gauge: green to walk-away, blue to sponsor ceiling, amber while levers can still close it, red beyond. */
export function Gauge({ v }: { v: V }) {
  const W = Math.max(0, v.walkAway);
  const C = Math.max(W, v.ceiling);
  const ratio = v.effective > 0 ? v.bestCase / v.effective : 1;
  const A = Math.max(C, ratio > 0 ? C / ratio : C); // effective cost at which even full levers stop reaching C
  const max = Math.max(A * 1.25, v.effective * 1.1, C * 1.4, 1);
  const pct = (x: number) => `${Math.min(100, (100 * x) / max)}%`;
  const segs = [
    { from: 0, to: W, color: "#2A785E", label: "Buy" },
    { from: W, to: C, color: "#203650", label: "Sponsored" },
    { from: C, to: A, color: "#B27D2F", label: "Reshape" },
    { from: A, to: max, color: "#AB594C", label: "Walk" },
  ].filter((s) => s.to > s.from);
  return (
    <div>
      <div className="relative">
        <div className="relative h-8 w-full overflow-hidden rounded">
          {segs.map((s) => (
            <div key={s.label} className="absolute top-0 h-full overflow-hidden" style={{ left: pct(s.from), width: `calc(${pct(s.to)} - ${pct(s.from)})`, background: s.color }}>
              <span className="absolute left-1 top-2 whitespace-nowrap text-[10px] font-bold uppercase tracking-wider text-white/90">{s.label}</span>
            </div>
          ))}
        </div>
        <div className="pointer-events-none absolute -top-1.5 flex flex-col items-center transition-all duration-300" style={{ left: pct(v.effective), transform: "translateX(-50%)" }}>
          <div className="h-11 w-1 rounded bg-black ring-2 ring-white" />
          <div className="tabular mt-0.5 whitespace-nowrap rounded bg-black px-1.5 text-[11px] font-bold text-white">{fmtM(v.effective)}</div>
        </div>
      </div>
      <div className="tabular mt-7 flex justify-between text-[11px] text-slate-500">
        <span>$0</span>
        <span>walk-away {fmtM(W)} · ceiling {fmtM(C)}</span>
        <span>{fmtM(max)}</span>
      </div>
    </div>
  );
}
