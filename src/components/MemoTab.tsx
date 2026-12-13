"use client";

import { Link2, Printer } from "lucide-react";
import { toast } from "sonner";
import { MARKET_RENEWAL, ZONE_META, fmtK, fmtM, zoneChange } from "@/lib/model";
import { useStore } from "@/lib/store";
import { ScreenHeader } from "./screen";
import { AssumptionsLedger, SourcesTable } from "./SourcesDrawer";
import { Button, LogoMark } from "./ui";
import { oneLineCall } from "./Verdict";

function Row({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <div className="flex justify-between gap-2 border-b border-line py-[3px]">
      <span className="text-muted">{k}</span>
      <span className={`num text-right ${strong ? "font-semibold text-fg" : "text-fg"}`}>{v}</span>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="keep">
      <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-buy">{title}</div>
      {children}
    </section>
  );
}

export function MemoTab() {
  const { verdict: v, lines, fee, fund, sponsors, levers: l, three, gap, run, preset, rows, vendor } = useStore();
  const z = ZONE_META[v.zone];
  const zoneColor = { green: "var(--buy)", blue: "var(--sponsor)", amber: "var(--amber)", red: "var(--red)" }[v.zone];
  const leversOn = [
    l.scopeOn && `scope cut −${l.scopeCut}%`,
    l.creditOn && "eval fee credited to year 1",
    l.capOn && `renewal cap ${l.cap}%`,
    l.aiOn && "AI rights in today's fee",
    l.historyOn && "history kept on exit",
  ].filter(Boolean) as string[];
  const today = new Date().toISOString().slice(0, 10);


  return (
    <div>
      <div className="no-print">
        <ScreenHeader
          id="memo"
          tone={v.zone === "green" ? "buy" : v.zone === "blue" ? "sponsor" : v.zone}
          answer={<>Built live from every step. Print it or save it as PDF for the day-90 steering group.</>}
          actions={
            <>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`${location.origin}${location.pathname}#memo`);
                    toast.success("Link copied");
                  } catch {
                    toast.error("Couldn't copy the link");
                  }
                }}
              >
                <Link2 size={14} /> Copy link
              </Button>
              <Button onClick={() => window.print()}>
                <Printer size={14} /> Download as PDF
              </Button>
            </>
          }
        />
      </div>

      <article className="paper memo mx-auto max-w-[860px] rounded-xl bg-surface p-8 text-[11.5px] leading-snug text-fg shadow-[0_10px_40px_-12px_rgb(0_0_0/0.5)] ring-1 ring-line">
        <header className="mb-3 flex items-start justify-between gap-4 border-b-2 border-[var(--primary)] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <LogoMark size={18} />
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted">Gauge · decision memo</span>
            </div>
            <h1 className="mt-1.5 text-[17px] font-semibold tracking-tight text-[var(--primary)]">Pay only for the gap. Fund the bet. Lock the price early.</h1>
            <div className="num mt-0.5 text-[10px] text-muted">Prototype by Atrikumar Dadhaniya · live OpenFIGI data · {today}</div>
          </div>
          <div className="shrink-0 rounded-md px-3 py-2 text-center text-white" style={{ background: zoneColor }}>
            <div className="text-[9px] font-semibold uppercase tracking-widest opacity-90">{v.zone}</div>
            <div className="text-[13px] font-semibold">{z.label}</div>
          </div>
        </header>

        <section className="keep mb-3 rounded-md bg-surface-2 px-3 py-2">
          <b>Verdict · </b>
          {oneLineCall(v, gap)}{zoneChange(v) ? ` (${zoneChange(v)}.)` : ""} Recommendation: start Stage 0 now; it costs nothing.
        </section>

        <div className="grid grid-cols-2 gap-x-6 gap-y-3">
          <Section title="1 · Gap check">
            {gap.hasResults ? (
              <>
                <Row k="Rows mapped" v={`${gap.mapped} of ${gap.total}`} />
                <Row k="Venue-linked for free" v={`${gap.pctVenue.toFixed(0)}%  ${gap.venueLinked}/${gap.mapped}`} />
                <Row k="Declared links native" v={gap.declared ? `${gap.native} of ${gap.declared}` : "none declared"} />
                <Row k="Coverage gap" v={`${gap.notFound} not found`} />
                <Row k="Data" v={run.source === "snapshot" ? `Snapshot ${run.snapshotDate ?? ""}` : "OpenFIGI live"} />
                <p className="mt-1 text-fg-2">{gap.conclusion}</p>
              </>
            ) : (
              <p className="text-muted">{run.running ? "Running the OpenFIGI check…" : rows.length === 0 ? "No instruments yet: upload a sheet on the Gap check screen." : "Not run yet: run the sheet on the Gap check screen."}</p>
            )}
          </Section>

          <Section title={`2 · Value (${preset})`}>
            <Row k="Counted share (live gap)" v={vendor ? `${(vendor.share * 100).toFixed(0)}%  ${vendor.need}/${vendor.of} links` : "100% (not run)"} />
            <Row k="Cost avoided" v={`+${fmtM(lines.costAvoided)}`} />
            <Row k="Research time" v={`+${fmtM(lines.researchTime)}`} />
            <Row k="Fewer data errors" v={`+${fmtM(lines.fewerErrors)}`} />
            <Row k="New exchange fees" v={fmtM(lines.exchangeFees)} />
            <Row k="Integration, support" v={fmtM(lines.integration)} />
            <Row k="Walk-away price" v={`${fmtM(lines.walkAway)} / yr`} strong />
          </Section>

          <Section title="3 · Funding (3-yr avg cost)">
            <Row k="Cost to split (after levers)" v={`${fmtM(fund.cost)} / yr`} />
            <Row k="Firm tranche (central budget)" v={fmtM(fund.firm)} />
            <Row k="Gap above walk-away" v={fmtM(fund.gap)} />
            <Row k="Sponsor pledges" v={fmtM(fund.pledged)} />
            {sponsors
              .filter((s) => s.included)
              .map((s) => {
                const r = fund.rows.find((x) => x.id === s.id);
                return <Row key={s.id} k={`${s.units}${s.late ? " (late, 1.5×)" : ""}`} v={r ? fmtK(r.pay) : "—"} />;
              })}
            <p className="mt-1 text-fg-2">
              {fund.gap <= 0 ? "No gap: the central budget covers the 3-year cost." : fund.sponsorsIn === 0 ? "No owner for the gap: reshape or walk." : fund.sponsored ? "Every dollar of the gap has a named owner." : `${fmtM(fund.unowned)} of the gap has no owner.`}
            </p>
          </Section>

          <Section title="4 · Negotiate">
            <Row k="Quoted fee" v={`${fmtM(fee)} / yr`} />
            <Row k="Levers pulled" v={leversOn.length ? `${leversOn.length} of 5` : "none"} />
            {leversOn.length > 0 && <p className="py-0.5 text-fg-2">{leversOn.join(" · ")}</p>}
            <Row k="Renewal path" v={l.capOn ? `capped at ${l.cap}%` : `${MARKET_RENEWAL * 100}% market avg [S]`} />
            <Row k="3-year total" v={fmtM(three.total)} />
            <Row k="3-yr avg cost (zone basis)" v={`${fmtM(v.effective)} / yr`} strong />
            <Row k="Walk-away + pledges" v={`${fmtM(v.ceiling)} / yr`} />
            <Row k="All levers on" v={`${fmtM(v.allLevers)} / yr → ${ZONE_META[v.allLeversZone].label}`} />
          </Section>
        </div>

        <section className="keep mt-3">
          <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-buy">Decision path</div>
          <p className="text-fg-2">
            <b className="text-fg">Stage 0</b> free diligence (coverage, samples, licences, compliance) → <b className="text-fg">Stage 1</b> pay only if the expected payoff of testing &gt; 0 at full fee →{" "}
            <b className="text-fg">Day 30</b> compare with our data → <b className="text-fg">Day 60</b> run use cases on venues we lack → <b className="text-fg">Day 90</b> recompute: buy if the 3-year cost ≤
            walk-away or pledges cover the gap; else reshape or walk.
          </p>
        </section>

        <div className="mt-3 grid grid-cols-2 gap-6">
          <Section title="Assumptions ledger">
            <AssumptionsLedger compact />
          </Section>
          <Section title="Sources">
            <SourcesTable compact />
          </Section>
        </div>

        <footer className="mt-3 border-t border-line pt-1.5 text-[9.5px] text-muted">
          Gauge · prototype. Not investment, legal or compliance advice. Data: OpenFIGI API + public sources. [S] sourced · [D] derived · [A] assumption.
        </footer>
      </article>
    </div>
  );
}
