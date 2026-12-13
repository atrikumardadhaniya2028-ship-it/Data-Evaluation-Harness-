"use client";

import { useEffect } from "react";
import { VALUE_INPUTS, fmtUSD } from "@/lib/model";
import { FIXED_ASSUMPTIONS, SOURCES } from "@/lib/sources";
import { useStore } from "@/lib/store";
import { Tag } from "./ui";

export function AssumptionsLedger({ compact = false }: { compact?: boolean }) {
  const { inputs, fee, levers } = useStore();
  const rows = [
    ...VALUE_INPUTS.map((d) => ({ item: d.label, value: d.unit.startsWith("$") ? fmtUSD(inputs[d.key]) : `${inputs[d.key]} ${d.unit}`, tag: d.tag, basis: d.note })),
    { item: "Quoted annual fee", value: fmtUSD(fee), tag: "A" as const, basis: "Illustrative quote; replace with the vendor's number." },
    { item: "Prepaid evaluation fee", value: fmtUSD(levers.evalFee), tag: "A" as const, basis: "Illustrative." },
    { item: "AI charge if not in today's fee", value: `${fmtUSD(levers.aiCharge)} / yr (yrs 2–3)`, tag: "A" as const, basis: "Chosen inside the $30K–$1M range [S]." },
    { item: "Cost to re-buy history on exit", value: fmtUSD(levers.exitCost), tag: "A" as const, basis: "Illustrative; purge-on-exit flagged by the FCA (2024)." },
    ...FIXED_ASSUMPTIONS,
  ];
  return (
    <table className="w-full text-left text-xs">
      <thead>
        <tr className="bg-navy text-white">
          <th className="p-1.5">Input</th>
          <th className="p-1.5">Value</th>
          <th className="p-1.5">Tag</th>
          {!compact && <th className="p-1.5">Basis</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.item} className="border-b border-slate-100 align-top">
            <td className="p-1.5">{r.item}</td>
            <td className="tabular whitespace-nowrap p-1.5">{r.value}</td>
            <td className="p-1.5">{compact ? `[${r.tag}]` : <Tag kind={r.tag} note={r.basis} />}</td>
            {!compact && <td className="p-1.5 text-slate-600">{r.basis}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SourcesTable({ compact = false }: { compact?: boolean }) {
  return (
    <table className="w-full text-left text-xs">
      <thead>
        <tr className="bg-navy text-white">
          <th className="p-1.5">Claim</th>
          <th className="p-1.5">Source</th>
        </tr>
      </thead>
      <tbody>
        {SOURCES.map((s) => (
          <tr key={s.claim} className="border-b border-slate-100 align-top">
            <td className="p-1.5">{s.claim}</td>
            <td className={`p-1.5 ${compact ? "" : "text-slate-600"}`}>
              {s.url ? (
                <a className="underline" href={s.url} target="_blank" rel="noreferrer">
                  {s.source}
                </a>
              ) : (
                s.source
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SourcesDrawer({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-50 flex justify-end bg-black/30" onClick={onClose}>
      <aside
        role="dialog"
        aria-label="Sources and assumptions"
        className="h-full w-full max-w-xl overflow-y-auto bg-white p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <div className="label">Sources & assumptions</div>
            <h2 className="mt-1 text-lg font-bold text-navy">Every number is tagged</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded px-2 text-2xl leading-none text-slate-500 hover:bg-panel" aria-label="Close">
            ×
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-600">
          <Tag kind="S" note="Taken from a cited public source." /> sourced · <Tag kind="D" note="Computed from sourced figures." /> derived from sourced data ·{" "}
          <Tag kind="A" note="Illustrative; to be replaced with the firm's own numbers at Stage 0." /> assumption
        </p>
        <h3 className="mt-5 mb-2 text-sm font-bold text-navy">Sources</h3>
        <SourcesTable />
        <h3 className="mt-5 mb-2 text-sm font-bold text-navy">Assumptions ledger (live values)</h3>
        <AssumptionsLedger />
        <p className="mt-4 text-[11px] text-slate-500">Identifier data: OpenFIGI API (public). No scraping, no internal data.</p>
      </aside>
    </div>
  );
}
