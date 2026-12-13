"use client";

import { ExternalLink, X } from "lucide-react";
import { useEffect } from "react";
import { VALUE_INPUTS, fmtUSD } from "@/lib/model";
import { FIXED_ASSUMPTIONS, SOURCES } from "@/lib/sources";
import { useStore } from "@/lib/store";
import { Tag } from "./ui";

export function AssumptionsLedger({ compact = false }: { compact?: boolean }) {
  const { inputs, fee, levers, vendor, prepay } = useStore();
  const rows = [
    {
      item: "Share of links the vendor must supply",
      value: vendor ? `${(vendor.share * 100).toFixed(0)}% (${vendor.need}/${vendor.of})` : "100% (not run)",
      tag: "D" as const,
      basis: vendor ? `Live OpenFIGI Gap check: ${vendor.basis} Scales cost avoided, research time and fewer errors.` : "Gap check not run: the full in-house build is counted.",
    },
    ...VALUE_INPUTS.map((d) => ({ item: d.label, value: d.unit.startsWith("$") ? fmtUSD(inputs[d.key]) : `${inputs[d.key]} ${d.unit === "#" ? "" : d.unit}`, tag: d.tag, basis: d.note })),
    { item: "Quoted annual fee", value: fmtUSD(fee), tag: "A" as const, basis: "Default quote; replace with the vendor's number." },
    { item: "Prepaid evaluation fee", value: fmtUSD(levers.evalFee), tag: "A" as const, basis: "Your assumption; set your own." },
    { item: "AI charge if not in today's fee", value: `${fmtUSD(levers.aiCharge)}/yr, yrs 2–3`, tag: "A" as const, basis: "Chosen inside the sourced $30K–$1M range." },
    { item: "Cost to re-buy history on exit", value: fmtUSD(levers.exitCost), tag: "A" as const, basis: "Your assumption; purge-on-exit flagged by the FCA (2024)." },
    { item: "Chance the paid test passes", value: `${Math.round(prepay.p * 100)}%`, tag: "A" as const, basis: "Your assumption; default 50%. Sets the max prepaid fee." },
    { item: "Staff time if the test runs", value: fmtUSD(prepay.staff.full), tag: "D" as const, basis: "0.25 eng-yr integration × loaded engineer cost + 2 researchers × 20 days × researcher day rate." },
    { item: "Staff time if killed at day 30", value: fmtUSD(prepay.staff.killed), tag: "D" as const, basis: "Integration already spent; research not started." },
    { item: "Max prepaid fee", value: `${fmtUSD(prepay.max)}${prepay.credited ? " (credited)" : ""}`, tag: "D" as const, basis: "Credited: p × S ÷ (1 − p) − staff. Not credited: p × S − (1 − p) × staff. S = (walk-away + sponsor pledges − negotiated 3-yr cost) × 3." },
    ...FIXED_ASSUMPTIONS,
  ];
  return (
    <table className="w-full text-left text-[11.5px]">
      <thead>
        <tr className="border-b border-line-strong text-[10px] uppercase tracking-wider text-faint">
          <th className="py-1 pr-2 font-medium">Input</th>
          <th className="py-1 pr-2 text-right font-medium">Value</th>
          <th className="py-1 font-medium">Tag</th>
          {!compact && <th className="py-1 pl-2 font-medium">Basis</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.item} className="border-b border-line align-top">
            <td className="py-1 pr-2 text-fg-2">{r.item}</td>
            <td className="num whitespace-nowrap py-1 pr-2 text-right text-fg">{r.value}</td>
            <td className="py-1">{compact ? <span className="num text-muted">[{r.tag}]</span> : <Tag kind={r.tag} note={r.basis} />}</td>
            {!compact && <td className="py-1 pl-2 text-muted">{r.basis}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SourcesTable({ compact = false }: { compact?: boolean }) {
  return (
    <table className="w-full text-left text-[11.5px]">
      <thead>
        <tr className="border-b border-line-strong text-[10px] uppercase tracking-wider text-faint">
          <th className="py-1 pr-2 font-medium">Claim</th>
          <th className="py-1 font-medium">Source</th>
        </tr>
      </thead>
      <tbody>
        {SOURCES.map((s) => (
          <tr key={s.claim} className="border-b border-line align-top">
            <td className="py-1 pr-2 text-fg-2">{s.claim}</td>
            <td className="py-1 text-muted">
              {s.url && !compact ? (
                <a className="inline-flex items-center gap-1 text-primary-text hover:underline" href={s.url} target="_blank" rel="noreferrer">
                  {s.source} <ExternalLink size={11} />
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
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  return (
    <div className={`no-print fixed inset-0 z-50 transition-opacity duration-200 ${open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0"}`} aria-hidden={!open}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <aside
        role="dialog"
        aria-label="Sources and assumptions"
        className={`absolute inset-y-0 right-0 flex w-full max-w-[560px] flex-col border-l border-line bg-surface shadow-2xl transition-transform duration-300 ease-out ${open ? "translate-x-0" : "translate-x-full"}`}
      >
        <div className="flex items-start justify-between border-b border-line px-5 py-4">
          <div>
            <div className="eyebrow">Sources & assumptions</div>
            <h2 className="mt-1 text-[17px] font-semibold text-fg">Every number is tagged</h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
              <span className="flex items-center gap-1"><Tag kind="S" note="Taken from a cited public source." /> sourced</span>
              <span className="flex items-center gap-1"><Tag kind="D" note="Computed from sourced figures." /> derived</span>
              <span className="flex items-center gap-1"><Tag kind="A" note="Editable; replace with the firm's own numbers at Stage 0." /> assumption</span>
            </p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Close">
            <X size={16} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">
          <h3 className="mb-2 text-[13px] font-semibold text-fg">Sources</h3>
          <SourcesTable />
          <h3 className="mb-2 mt-6 text-[13px] font-semibold text-fg">Assumptions ledger · live values</h3>
          <AssumptionsLedger />
          <p className="mt-4 text-[11px] text-faint">Identifier data: OpenFIGI API (public). No scraping, no internal data.</p>
        </div>
      </aside>
    </div>
  );
}
