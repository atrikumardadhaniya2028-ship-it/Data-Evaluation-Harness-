"use client";

import { useState, type ReactNode } from "react";
import type { TagKind } from "@/lib/model";

const TAG_STYLE: Record<TagKind, { bg: string; fg: string; name: string }> = {
  S: { bg: "#D7ECE3", fg: "#2A785E", name: "Sourced" },
  D: { bg: "#E3EDF2", fg: "#23667F", name: "Derived from sourced data" },
  A: { bg: "#F4EADB", fg: "#8A5F1F", name: "Assumption (illustrative)" },
};

export function Tag({ kind, note }: { kind: TagKind; note?: string }) {
  const s = TAG_STYLE[kind];
  return (
    <span tabIndex={0} className="tag-tip inline-block align-middle outline-none">
      <span
        className="inline-block cursor-help rounded px-1 text-[10px] font-bold leading-4"
        style={{ background: s.bg, color: s.fg }}
        aria-label={`${s.name}${note ? `: ${note}` : ""}`}
      >
        [{kind}]
      </span>
      <span className="tip absolute left-0 top-5 z-30 w-64 rounded border border-slate-200 bg-white p-2 text-[11px] font-normal normal-case tracking-normal text-slate-700 shadow-lg">
        <b style={{ color: s.fg }}>{s.name}.</b> {note}
      </span>
    </span>
  );
}

export function SectionHead({ label, title, children }: { label: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-5">
      <div className="label">{label}</div>
      <h2 className="mt-1 text-xl font-bold leading-snug text-navy sm:text-2xl">{title}</h2>
      {children && <p className="mt-2 max-w-3xl text-sm text-slate-600">{children}</p>}
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-lg border border-slate-200 bg-white p-4 ${className}`}>{children}</div>;
}

export function Kpi({ label, value, sub, color = "#1B365D" }: { label: string; value: string; sub?: ReactNode; color?: string }) {
  return (
    <Card>
      <div className="label" style={{ color: "#5b6b7f" }}>{label}</div>
      <div className="tabular mt-1 text-3xl font-bold" style={{ color }}>{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-600">{sub}</div>}
    </Card>
  );
}

export function Toggle({ on, onChange, label, children }: { on: boolean; onChange: (v: boolean) => void; label: string; children?: ReactNode }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => onChange(!on)}
        className={`relative mt-0.5 h-5 w-9 shrink-0 rounded-full transition-colors ${on ? "bg-navy" : "bg-slate-300"}`}
      >
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </button>
      <span className="text-sm">
        <span className="font-semibold text-navy">{label}</span>
        {children && <span className="block text-xs text-slate-600">{children}</span>}
      </span>
    </label>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T | string; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-md border border-slate-300 p-0.5 text-sm">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded px-3 py-1 ${value === o.value ? "bg-navy text-white" : "text-navy hover:bg-panel"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="rounded-md border border-slate-200">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-3 py-2 text-left text-sm font-semibold text-navy">
        {title}
        <span className="text-slate-500">{open ? "−" : "+"}</span>
      </button>
      {open && <div className="border-t border-slate-200 p-3 text-sm">{children}</div>}
    </div>
  );
}
