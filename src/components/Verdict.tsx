"use client";

import { ArrowRight } from "lucide-react";
import { ZONE_META, dialBands, fmtM, zoneChange, type Verdict as V } from "@/lib/model";
import { gapSentence, type Analysis } from "@/lib/linkage";
import { useStore } from "@/lib/store";
import { MiniDial, Num, ZONE_TONE } from "./ui";

export function oneLineCall(v: V, a: Analysis | null): string {
  const gap = gapSentence(a);
  switch (v.zone) {
    case "green":
      return `Buy: ${fmtM(v.effective)}/yr over 3 years is inside the ${fmtM(v.walkAway)} walk-away.${gap}`;
    case "blue":
      return `Buy, sponsored: pledges cover the ${fmtM(v.effective - v.walkAway)}/yr above walk-away.${gap}`;
    case "amber":
      return `Reshape: ${fmtM(v.effective)}/yr is above walk-away + pledges (${fmtM(v.ceiling)}); with every lever it falls to ${fmtM(v.allLevers)} → ${ZONE_META[v.allLeversZone].label}.${gap}`;
    case "red":
      return `Walk: even with every lever, ${fmtM(v.allLevers)}/yr is above walk-away + pledges (${fmtM(v.ceiling)}). Build key venues + OpenFIGI.${gap}`;
  }
}

/** "Reshape → Buy after levers": how the levers move the zone. */
export function ZoneChange({ text, className = "" }: { text: string; className?: string }) {
  return (
    <span className={`num items-center whitespace-nowrap rounded-md border border-dashed border-line-strong px-2 py-0.5 text-[11px] text-fg-2 ${className}`} title="Zone change from the levers">
      {text}
    </span>
  );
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
  const { verdict: v, fee, gap, go, screen, prepay } = useStore();
  const z = ZONE_META[v.zone];
  const tone = ZONE_TONE[v.zone];
  const call = oneLineCall(v, gap);
  const change = zoneChange(v);
  return (
    <div className="border-b border-line bg-surface/80 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1240px] items-center gap-3 px-4 py-2 lg:gap-5 lg:px-8">
        <MiniDial value={v.effective} bands={dialBands(v)} />
        <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] font-semibold uppercase tracking-wide ring-1 ring-inset ${tone.bg} ${tone.text}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${tone.dot}`} />
          {z.label}
        </span>
        {change && <ZoneChange text={change} className="hidden lg:inline-flex" />}
        <button
          type="button"
          onClick={() => go("value")}
          title={prepay.max > 0 ? `Max prepaid fee for the evaluation${prepay.credited ? " (credited to year 1)" : ""}; sponsors fund above it` : "No surplus at current terms: don't prepay; sponsors fund the evaluation fee"}
          className="num hidden shrink-0 items-center whitespace-nowrap rounded-md border border-line-strong px-2 py-0.5 text-[11px] font-medium text-fg-2 hover:bg-surface-2 sm:inline-flex"
        >
          Prepay ≤ {fmtM(prepay.max)}
        </button>
        <div className="hidden items-center gap-5 md:flex">
          <Fig k="Walk-away" v={v.walkAway} />
          <Fig k="Quoted fee" v={fee} />
          <Fig k="3-yr effective" v={v.effective} />
          {gap.hasResults && (
            <div className="flex flex-col leading-tight" title="From your instrument sheet, mapped live by OpenFIGI">
              <span className="text-[10px] uppercase tracking-wider text-faint">{gap.declared ? "Links native" : "Venue-linked"}</span>
              <span className="num text-[13px] font-medium text-fg">{gap.declared ? `${gap.native} of ${gap.declared}` : `${gap.pctVenue.toFixed(0)}%`}</span>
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
