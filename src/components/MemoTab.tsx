"use client";

import { useEffect } from "react";
import { MARKET_RENEWAL, ZONE_META, fmtK, fmtM } from "@/lib/model";
import { useStore } from "@/lib/store";
import { gapConclusion } from "./GapTab";
import { AssumptionsLedger, SourcesTable } from "./SourcesDrawer";
import { oneLineCall } from "./Verdict";

function Row({ k, v }: { k: string; v: string }) {
  return (
    <div className="flex justify-between gap-2 border-b border-slate-100 py-0.5">
      <span className="text-slate-600">{k}</span>
      <b className="tabular text-right text-navy">{v}</b>
    </div>
  );
}

export function MemoTab() {
  const { verdict: v, lines, fee, fund, sponsors, levers: l, three, gap, figi, figiLoading, runFigi, preset } = useStore();
  // The memo always reports a gap check: run it once if the user skipped tab 1.
  useEffect(() => {
    if (!figi && !figiLoading) runFigi();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const z = ZONE_META[v.zone];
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
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-600">One page, built from the live state of every tab. Use your browser&apos;s &quot;Save as PDF&quot; destination.</p>
        <button type="button" onClick={() => window.print()} className="rounded-md bg-navy px-4 py-2 text-sm font-bold text-white hover:bg-[#152b4a]">
          Download as PDF
        </button>
      </div>

      <article className="memo mx-auto max-w-4xl rounded-lg border border-slate-200 bg-white p-6 text-xs leading-snug print:max-w-none print:border-0 print:p-0">
        <header className="mb-3 flex items-start justify-between gap-4 border-b-2 border-navy pb-2">
          <div>
            <div className="label">Data evaluation harness · decision memo</div>
            <h1 className="mt-1 text-lg font-bold text-navy">Pay only for the gap. Fund the bet. Lock the price early.</h1>
            <div className="text-[11px] text-slate-500">Prototype by Atrikumar Dadhaniya · illustrative inputs · {today}</div>
          </div>
          <div className="shrink-0 rounded px-3 py-2 text-center text-white" style={{ background: z.color }}>
            <div className="text-[10px] font-bold uppercase tracking-widest">{v.zone}</div>
            <div className="text-sm font-bold">{z.label}</div>
          </div>
        </header>

        <section className="mb-3 rounded bg-panel p-2">
          <b className="text-navy">Verdict: </b>
          {oneLineCall(v, fund.sponsored, figi ? gap.pctCross : null)} Recommendation: start Stage 0 now; it costs nothing.
        </section>

        <div className="grid grid-cols-2 gap-x-5 gap-y-3">
          <section className="keep">
            <div className="label mb-1">1 · Gap check</div>
            {figi ? (
              <>
                <Row k="Linked across venues (free)" v={`${gap.pctVenue.toFixed(0)}% (${gap.venueLinked}/${gap.mapped})`} />
                <Row k="Linked across asset classes" v={`${gap.pctCross.toFixed(0)}% (${gap.crossLinked}/${gap.needsLink})`} />
                <Row k="Data" v={figi.source === "live" ? "OpenFIGI live" : `Snapshot pulled on ${figi.snapshotDate}`} />
                <p className="mt-1 text-slate-700">{gapConclusion(gap)}</p>
              </>
            ) : (
              <p className="text-slate-500">{figiLoading ? "Running the OpenFIGI check…" : "Not run. Run the OpenFIGI check on tab 1."}</p>
            )}
          </section>

          <section className="keep">
            <div className="label mb-1">2 · Value ({preset})</div>
            <Row k="Cost avoided" v={`+${fmtM(lines.costAvoided)}`} />
            <Row k="Research time" v={`+${fmtM(lines.researchTime)}`} />
            <Row k="Fewer data errors" v={`+${fmtM(lines.fewerErrors)}`} />
            <Row k="New exchange fees" v={fmtM(lines.exchangeFees)} />
            <Row k="Integration, support" v={fmtM(lines.integration)} />
            <Row k="Walk-away price" v={`${fmtM(lines.walkAway)} / yr`} />
          </section>

          <section className="keep">
            <div className="label mb-1">3 · Funding</div>
            <Row k="Quoted fee" v={`${fmtM(fee)} / yr`} />
            <Row k="Firm tranche (central budget)" v={fmtM(fund.firm)} />
            <Row k="Bet tranche (sponsors)" v={fmtM(fund.bet)} />
            {sponsors
              .filter((s) => s.included)
              .map((s) => {
                const r = fund.rows.find((x) => x.id === s.id);
                return <Row key={s.id} k={`${s.units}${s.late ? " (late, 1.5×)" : ""}`} v={r ? fmtK(r.pay) : "–"} />;
              })}
            <p className="mt-1 text-slate-700">
              {fund.bet <= 0 ? "No bet tranche: central budget covers the fee." : fund.sponsorsIn === 0 ? "No owner for the gap: reshape or walk." : fund.sponsored ? "Every dollar has a named owner." : `${fmtM(fund.bet - fund.covered)} of the bet has no owner.`}
            </p>
          </section>

          <section className="keep">
            <div className="label mb-1">4 · Negotiate</div>
            <Row k="Levers pulled" v={leversOn.length ? `${leversOn.length} of 5` : "none"} />
            {leversOn.length > 0 && <p className="text-slate-700">{leversOn.join(" · ")}</p>}
            <Row k="Renewal path" v={l.capOn ? `capped at ${l.cap}%` : `${MARKET_RENEWAL * 100}% market average [S]`} />
            <Row k="3-year total" v={fmtM(three.total)} />
            <Row k="Effective cost" v={`${fmtM(v.effective)} / yr`} />
            <Row k="Sponsor ceiling" v={`${fmtM(v.ceiling)} / yr`} />
            <Row k="Best case, all levers" v={`${fmtM(v.bestCase)} / yr`} />
          </section>
        </div>

        <section className="mt-3">
          <div className="label mb-1">Decision path</div>
          <p className="text-slate-700">
            <b>Stage 0</b> free diligence (coverage, samples, licences, compliance) → <b>Stage 1</b> pay only if the expected payoff of testing &gt; 0 at full fee →{" "}
            <b>Day 30</b> compare with our data → <b>Day 60</b> run use cases on venues we lack → <b>Day 90</b> recompute: buy if fee ≤ walk-away or the gap is
            sponsored; else walk.
          </p>
        </section>

        <div className="mt-3 grid grid-cols-2 gap-5">
          <section className="keep">
            <div className="label mb-1">Assumptions ledger</div>
            <AssumptionsLedger compact />
          </section>
          <section className="keep">
            <div className="label mb-1">Sources</div>
            <SourcesTable compact />
          </section>
        </div>

        <footer className="mt-3 border-t border-slate-200 pt-1 text-[10px] text-slate-500">
          Illustrative prototype. Not investment, legal or compliance advice. Data: OpenFIGI API + public sources. [S] sourced · [D] derived · [A] assumption.
        </footer>
      </article>
    </div>
  );
}
