"use client";

import { ArrowRight } from "lucide-react";
import { ZONE_META, dialBands, fmtM, type Verdict as V } from "@/lib/model";
import { useStore } from "@/lib/store";
import { MiniDial, Num, ZONE_TONE } from "./ui";

export function oneLineCall(v: V, sponsored: boolean, gapPct: number | null): string {
  const gap = gapPct === null ? "" : gapPct < 50 ? " Gap confirmed by the FIGI check." : " Free FIGI already covers most links: the gap is thin.";
  switch (v.zone) {
    case "green":
      return `Buy: ${fmtM(v.effective)}/yr effective sits inside the ${fmtM(v.walkAway)} walk-away.${gap}`;
    case "blue":
      return `Buy: the ${fmtM(v.effective - v.walkAway)} above walk-away has named sponsors.${gap}`;
    case "amber":
      return `Reshape: ${sponsored ? "uncapped terms push cost past what sponsors own" : "no owner for the gap"}. Pull levers before signing.${gap}`;
    case "red":
      return `Walk: even with every lever, ${fmtM(v.bestCase)}/yr beats the ${fmtM(v.ceiling)} ceiling. Build key venues + OpenFIGI.${gap}`;
  }
}

function Fig({ k, v }: { k: string; v: number }) {
  return (
    <div className="flex flex-col leading-tight">
      <span className="text-[10px] uppercase tracking-wider text-faint">{k}</span>
      <Num value={v} format={(x) => fmtM(x)} className="text-[13px] font-medium text-fg" />
    </div>
  );
}

/** Always-visible hero: the deal's state right now, from every screen. */
export function VerdictStrip() {
  const { verdict: v, fee, fund, gap, figi, go, screen } = useStore();
  const z = ZONE_META[v.zone];
  const tone = ZONE_TONE[v.zone];
  const call = oneLineCall(v, fund.sponsored, figi ? gap.pctCross : null);
  return (
    <div className="border-b border-line bg-surface/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 py-2 lg:gap-5 lg:px-8">
        <MiniDial value={v.effective} bands={dialBands(v)} />
        <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset ${tone.bg} ${tone.text}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
          {z.label}
        </span>
        <div className="hidden items-center gap-5 md:flex">
          <Fig k="Walk-away" v={v.walkAway} />
          <Fig k="Quoted fee" v={fee} />
          <Fig k="3-yr effective" v={v.effective} />
          {figi && (
            <div className="flex flex-col leading-tight">
              <span className="text-[10px] uppercase tracking-wider text-faint">Gap linked</span>
              <Num value={gap.pctCross} format={(x) => `${x.toFixed(0)}%`} className="text-[13px] font-medium text-fg" />
            </div>
          )}
        </div>
        <div className="flex min-w-0 flex-1 flex-col md:hidden">
          <Num value={v.effective} format={(x) => `${fmtM(x)}/yr`} className="text-[13px] font-medium" />
        </div>
        <p className="hidden min-w-0 flex-1 truncate text-xs text-fg-2 xl:block" title={call}>
          {call}
        </p>
        {screen !== "memo" && (
          <button type="button" onClick={() => go("memo")} className="ml-auto hidden shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary-text hover:bg-surface-2 sm:inline-flex">
            Memo <ArrowRight size={13} />
          </button>
        )}
      </div>
    </div>
  );
}
