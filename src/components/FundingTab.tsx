"use client";

import { CATCH_UP, fmtK, fmtM, type Sponsor } from "@/lib/model";
import { useStore } from "@/lib/store";
import { Card, SectionHead, Tag } from "./ui";

export function FeeInput() {
  const { fee, setFee } = useStore();
  return (
    <label className="flex flex-wrap items-center gap-3 text-sm">
      <span className="font-semibold text-navy">
        Quoted annual fee <Tag kind="A" note="Illustrative quote. Replace with the vendor's number." />
      </span>
      <span className="flex items-center rounded-md border border-slate-300 px-2">
        $
        <input
          type="number"
          min={0}
          step={10_000}
          value={fee}
          onChange={(e) => setFee(Math.max(0, Number(e.target.value) || 0))}
          className="tabular w-28 px-1 py-1.5 outline-none"
          aria-label="Quoted annual fee in dollars"
        />
      </span>
      <input type="range" min={0} max={1_500_000} step={10_000} value={Math.min(fee, 1_500_000)} onChange={(e) => setFee(Number(e.target.value))} className="max-w-xs flex-1" aria-label="Quoted annual fee slider" />
    </label>
  );
}

export function FeeBar() {
  const { fee, fund, lines } = useStore();
  const total = Math.max(fee, lines.walkAway, 1);
  const firmPct = (100 * fund.firm) / total;
  const betPct = (100 * fund.bet) / total;
  const ownedPct = fund.bet > 0 ? (betPct * fund.covered) / fund.bet : 0;
  return (
    <div>
      <div className="relative flex h-14 w-full overflow-hidden rounded-md border-2 border-dashed border-slate-400" title="Legal & Compliance gate the whole bar">
        <div className="flex h-full items-center bg-green px-2 text-xs font-bold text-white transition-all" style={{ width: `${firmPct}%` }}>
          {firmPct > 12 && `Firm tranche ${fmtM(fund.firm)}`}
        </div>
        {fund.bet > 0 && (
          <div className="relative h-full transition-all" style={{ width: `${betPct}%` }}>
            <div className="hatch absolute inset-y-0 left-0" style={{ width: `${(100 * ownedPct) / betPct}%` }} />
            <div className="absolute inset-0 border-l-2 border-white bg-[repeating-linear-gradient(45deg,#cbd5e1_0_6px,#f1f5f9_6px_12px)]" style={{ left: `${(100 * ownedPct) / betPct}%` }} />
            <span className="absolute inset-0 flex items-center px-2 text-xs font-bold text-white mix-blend-normal [text-shadow:0_0_3px_#203650]">
              {betPct > 12 && `Bet tranche ${fmtM(fund.bet)}`}
            </span>
          </div>
        )}
      </div>
      <div className="mt-1 flex flex-wrap justify-between gap-2 text-[11px] text-slate-600">
        <span>
          <span className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-green align-middle" />
          Firm tranche: central data budget, up to the walk-away price ({fmtM(Math.max(0, lines.walkAway))})
        </span>
        <span>
          <span className="hatch mr-1 inline-block h-2.5 w-2.5 rounded-sm align-middle" />
          Bet tranche: funded by sponsoring units · grey = no owner yet
        </span>
        <span>Dashed border: Legal & Compliance gate the whole bar (veto, not owners)</span>
      </div>
    </div>
  );
}

export function FundingTab() {
  const { sponsors, setSponsors, fund } = useStore();
  const upd = (id: string, p: Partial<Sponsor>) => setSponsors(sponsors.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const rowOf = (id: string) => fund.rows.find((r) => r.id === id);
  const unowned = fund.bet - fund.covered;

  return (
    <div>
      <SectionHead label="Step 3 · Funding" title="Who owns each dollar?">
        The central data budget carries the fee up to the walk-away price, justified by hard value. Every dollar above it needs a named sponsor: at most three
        use cases.
      </SectionHead>

      <Card className="mb-5">
        <FeeInput />
        <div className="mt-4">
          <FeeBar />
        </div>
      </Card>

      {fund.bet <= 0 ? (
        <div className="mb-5 border-l-4 border-green bg-mint/50 p-3 text-sm text-navy">
          <b>No bet tranche.</b> The fee is within the walk-away price, so the central budget covers it. Sponsors are optional.
        </div>
      ) : fund.sponsorsIn === 0 ? (
        <div className="mb-5 border-l-4 border-red bg-[#f6e6e3] p-3 text-sm font-bold text-red">No owner for the gap: reshape or walk.</div>
      ) : !fund.sponsored ? (
        <div className="mb-5 border-l-4 border-amber bg-[#f7efe2] p-3 text-sm text-[#7a5520]">
          <b>{fmtM(unowned)} of the bet tranche has no owner</b> (shares add to {fund.shareTotal.toFixed(0)}%). Find another sponsor, narrow the scope, or walk.
        </div>
      ) : (
        <div className="mb-5 border-l-4 border-sponsor bg-panel p-3 text-sm text-navy">
          <b>Every dollar has an owner.</b> {fund.sponsorsIn} sponsor{fund.sponsorsIn > 1 ? "s" : ""} fund the {fmtM(fund.bet)} bet tranche
          {fund.shareTotal > 100 ? ` (shares add to ${fund.shareTotal.toFixed(0)}%, scaled to 100%)` : ""}.
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead>
            <tr className="bg-navy text-xs text-white">
              <th className="p-2">Sponsor?</th>
              <th className="p-2">Use case</th>
              <th className="p-2">Units</th>
              <th className="p-2">Fit</th>
              <th className="p-2">Share of bet</th>
              <th className="p-2">
                Joins late <Tag kind="A" note={`Late joiners pay a ${CATCH_UP}× catch-up; the surcharge is credited back to on-time sponsors.`} />
              </th>
              <th className="p-2 text-right">Pays / yr</th>
            </tr>
          </thead>
          <tbody>
            {sponsors.map((s) => {
              const r = rowOf(s.id);
              return (
                <tr key={s.id} className={`border-b border-slate-100 ${s.included ? "" : "text-slate-400"}`}>
                  <td className="p-2">
                    <input type="checkbox" checked={s.included} onChange={(e) => upd(s.id, { included: e.target.checked })} className="h-4 w-4 accent-navy" aria-label={`Sponsor ${s.useCase}`} />
                  </td>
                  <td className="p-2 font-semibold">{s.useCase}</td>
                  <td className="p-2 text-xs">{s.units}</td>
                  <td className="p-2 text-xs">
                    <span className={`rounded px-1.5 py-0.5 ${s.fit === "High" ? "bg-mint text-green" : "bg-[#f4eadb] text-[#8a5f1f]"}`}>{s.fit}</span>
                  </td>
                  <td className="p-2">
                    <span className="flex items-center gap-1">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={s.share}
                        disabled={!s.included}
                        onChange={(e) => upd(s.id, { share: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                        className="tabular w-16 rounded border border-slate-300 px-1.5 py-1 disabled:bg-slate-50"
                        aria-label={`Share for ${s.useCase}`}
                      />
                      %
                    </span>
                  </td>
                  <td className="p-2">
                    <input type="checkbox" checked={s.late} disabled={!s.included} onChange={(e) => upd(s.id, { late: e.target.checked })} className="h-4 w-4 accent-navy" aria-label={`${s.useCase} joins late`} />
                  </td>
                  <td className="tabular p-2 text-right">
                    {r ? (
                      <>
                        <b className="text-navy">{fmtK(r.pay)}</b>
                        {s.late && <div className="text-[10px] text-amber">{CATCH_UP}× catch-up</div>}
                        {r.credit > 0 && <div className="text-[10px] text-green">−{fmtK(r.credit)} credit-back</div>}
                      </>
                    ) : (
                      "–"
                    )}
                  </td>
                </tr>
              );
            })}
            <tr className="bg-panel text-sm font-bold text-navy">
              <td className="p-2" colSpan={4}>
                Bet tranche owned
              </td>
              <td className="tabular p-2">{Math.min(100, fund.shareTotal).toFixed(0)}%</td>
              <td />
              <td className="tabular p-2 text-right">{fmtK(fund.rows.reduce((a, r) => a + r.pay, 0))}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="mt-5 grid gap-3 text-sm md:grid-cols-4">
        {[
          { k: "Want", t: "Sprawl", f: "Max three sponsored use cases; venue list frozen at Stage 0." },
          { k: "Pay", t: "Free riders", f: "Sponsors get credit-back and set the scope; late joiners pay 1.5× [A]." },
          { k: "Run", t: "Sunk cost", f: "Kill criteria fixed before day 1; steering group [A] decides at day 90." },
          { k: "Clear", t: "Speed vs rigour", f: "Research-only evaluation: light review now, full review at production." },
        ].map((x) => (
          <Card key={x.k}>
            <div className="label">{x.k}</div>
            <div className="mt-1 text-xs text-red">Tension: {x.t}</div>
            <div className="mt-1 text-xs text-slate-700">{x.f}</div>
          </Card>
        ))}
      </div>
    </div>
  );
}
