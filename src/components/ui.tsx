"use client";

import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { TagKind, Zone } from "@/lib/model";

/* ---------- Animated number ---------- */

export function useTween(target: number, ms = 450) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  const raf = useRef(0);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const start = from.current;
    if (reduce || start === target) {
      from.current = target;
      setV(target);
      return;
    }
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      const e = 1 - Math.pow(1 - p, 3);
      const cur = start + (target - start) * e;
      from.current = cur;
      setV(cur);
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [target, ms]);
  return v;
}

export function Num({ value, format, className = "" }: { value: number; format: (n: number) => string; className?: string }) {
  const v = useTween(value);
  return <span className={`num ${className}`}>{format(v)}</span>;
}

/* ---------- Tags [S]/[D]/[A] ---------- */

const TAG: Record<TagKind, { cls: string; name: string }> = {
  S: { cls: "text-buy bg-buy/12 ring-buy/25", name: "Sourced" },
  D: { cls: "text-teal bg-teal/12 ring-teal/25", name: "Derived from sourced data" },
  A: { cls: "text-amber bg-amber/12 ring-amber/25", name: "Assumption (illustrative)" },
};

export function Tag({ kind, note }: { kind: TagKind; note?: string }) {
  const s = TAG[kind];
  return (
    <span tabIndex={0} className="tip-host inline-flex align-middle outline-none">
      <span className={`num cursor-help rounded px-1 text-[9.5px] font-semibold leading-[15px] ring-1 ring-inset ${s.cls}`} aria-label={`${s.name}${note ? `: ${note}` : ""}`}>
        {kind}
      </span>
      <span className="tip absolute left-0 top-5 z-50 w-64 rounded-md border border-line bg-surface p-2.5 text-[11px] font-normal normal-case leading-snug tracking-normal text-fg-2 shadow-xl">
        <b className="text-fg">{s.name}.</b> {note}
      </span>
    </span>
  );
}

/* ---------- Surfaces ---------- */

export function Card({ children, className = "", pad = true }: { children: ReactNode; className?: string; pad?: boolean }) {
  return <div className={`rounded-xl border border-line bg-surface ${pad ? "p-4" : ""} ${className}`}>{children}</div>;
}

export function CardHead({ title, hint, right }: { title: string; hint?: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-start justify-between gap-3">
      <div>
        <div className="text-[13px] font-semibold text-fg">{title}</div>
        {hint && <div className="mt-0.5 text-xs text-muted">{hint}</div>}
      </div>
      {right}
    </div>
  );
}

/* ---------- KPI tile ---------- */

export function Delta({ value, format, goodWhen = "down", suffix }: { value: number; format: (n: number) => string; goodWhen?: "up" | "down" | "none"; suffix?: string }) {
  if (Math.abs(value) < 1e-9) return <span className="num text-[11px] text-muted">± 0{suffix ? ` ${suffix}` : ""}</span>;
  const up = value > 0;
  const good = goodWhen === "none" ? null : goodWhen === "up" ? up : !up;
  const cls = good === null ? "text-muted" : good ? "text-buy" : "text-red";
  return (
    <span className={`num text-[11px] ${cls}`}>
      {up ? "▲" : "▼"} {format(Math.abs(value))}
      {suffix ? <span className="text-muted"> {suffix}</span> : null}
    </span>
  );
}

export function Kpi({
  label,
  value,
  format,
  tone = "fg",
  delta,
  spark,
  foot,
  tag,
}: {
  label: ReactNode;
  value: number;
  format: (n: number) => string;
  tone?: "fg" | "buy" | "sponsor" | "amber" | "red" | "primary";
  delta?: ReactNode;
  spark?: { data: number[]; tone?: string };
  foot?: ReactNode;
  tag?: ReactNode;
}) {
  const toneCls = { fg: "text-fg", buy: "text-buy", sponsor: "text-sponsor", amber: "text-amber", red: "text-red", primary: "text-primary-text" }[tone];
  return (
    <Card className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="eyebrow">{label}</span>
        {tag}
      </div>
      <div className="flex items-end justify-between gap-3">
        <Num value={value} format={format} className={`text-[26px] font-semibold leading-none ${toneCls}`} />
        {spark && <Sparkline data={spark.data} color={spark.tone ?? "var(--primary-text)"} />}
      </div>
      <div className="flex min-h-4 flex-wrap items-center gap-x-2 text-[11px] text-muted">
        {delta}
        {foot}
      </div>
    </Card>
  );
}

export function Sparkline({ data, color, w = 72, h = 26 }: { data: number[]; color: string; w?: number; h?: number }) {
  if (data.length < 2) return null;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const r = max - min || 1;
  const pts = data.map((d, i) => [(i / (data.length - 1)) * (w - 4) + 2, h - 3 - ((d - min) / r) * (h - 6)]);
  const line = pts.map((p) => p.join(",")).join(" ");
  const area = `2,${h} ${line} ${w - 2},${h}`;
  const last = pts[pts.length - 1];
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="shrink-0 overflow-visible" aria-hidden>
      <polygon points={area} fill={color} opacity={0.12} />
      <polyline points={line} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={last[0]} cy={last[1]} r={2.2} fill={color} />
    </svg>
  );
}

/* ---------- Controls ---------- */

export function Button({ variant = "primary", size = "md", className = "", ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "outline"; size?: "sm" | "md" }) {
  const v = {
    primary: "bg-primary text-primary-fg hover:bg-primary-hover shadow-sm",
    outline: "border border-line-strong text-fg hover:bg-surface-2",
    ghost: "text-fg-2 hover:bg-surface-2 hover:text-fg",
  }[variant];
  const s = size === "sm" ? "h-7 px-2.5 text-xs" : "h-9 px-3.5 text-[13px]";
  return <button type="button" {...p} className={`inline-flex items-center justify-center gap-1.5 rounded-lg font-medium transition-colors disabled:opacity-50 ${v} ${s} ${className}`} />;
}

export function Switch({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => onChange(!on)}
      className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors duration-200 ${on ? "bg-primary-text" : "bg-surface-3 ring-1 ring-inset ring-line-strong"}`}
    >
      <span className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-all duration-200 ${on ? "left-[16px]" : "left-[2px]"}`} />
    </button>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = "md" }: { value: T | string; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; size?: "sm" | "md" }) {
  return (
    <div className="inline-flex rounded-lg border border-line bg-surface-2 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={`rounded-md font-medium transition-all ${size === "sm" ? "px-2 py-0.5 text-[11px]" : "px-3 py-1 text-xs"} ${value === o.value ? "bg-surface text-fg shadow-sm ring-1 ring-line" : "text-muted hover:text-fg"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Slider({ value, min, max, step, onChange, label, disabled }: { value: number; min: number; max: number; step: number; onChange: (v: number) => void; label: string; disabled?: boolean }) {
  const fill = `${((value - min) / (max - min || 1)) * 100}%`;
  return (
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      aria-label={label}
      onChange={(e) => onChange(Number(e.target.value))}
      style={{ ["--fill" as string]: fill }}
    />
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="num inline-flex h-[18px] min-w-[18px] items-center justify-center rounded border border-line-strong bg-surface-2 px-1 text-[10px] text-muted">{children}</kbd>;
}

/* ---------- Status ---------- */

export const ZONE_TONE: Record<Zone, { text: string; bg: string; dot: string; var: string }> = {
  green: { text: "text-buy", bg: "bg-buy/12 ring-buy/30", dot: "bg-buy", var: "var(--buy)" },
  blue: { text: "text-sponsor", bg: "bg-sponsor/14 ring-sponsor/35", dot: "bg-sponsor", var: "var(--sponsor)" },
  amber: { text: "text-amber", bg: "bg-amber/12 ring-amber/30", dot: "bg-amber", var: "var(--amber)" },
  red: { text: "text-red", bg: "bg-red/12 ring-red/30", dot: "bg-red", var: "var(--red)" },
};

export function Pill({ tone, children, pulse }: { tone: "buy" | "sponsor" | "amber" | "red" | "muted"; children: ReactNode; pulse?: boolean }) {
  const t = {
    buy: "text-buy bg-buy/12 ring-buy/30",
    sponsor: "text-sponsor bg-sponsor/14 ring-sponsor/35",
    amber: "text-amber bg-amber/12 ring-amber/30",
    red: "text-red bg-red/12 ring-red/30",
    muted: "text-muted bg-surface-2 ring-line",
  }[tone];
  const dot = { buy: "bg-buy", sponsor: "bg-sponsor", amber: "bg-amber", red: "bg-red", muted: "bg-faint" }[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${t}`}>
      <span className={`relative h-1.5 w-1.5 rounded-full ${dot}`}>{pulse && <span className={`absolute inset-0 animate-ping rounded-full ${dot} opacity-60`} />}</span>
      {children}
    </span>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={`skeleton block ${className}`} />;
}

/* ---------- Brand ---------- */

export function LogoMark({ size = 24 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden>
      <g fill="none" strokeWidth={4}>
        <path d="M6 22 A10 10 0 0 1 8.93 14.93" stroke="var(--buy)" />
        <path d="M9.64 14.29 A10 10 0 0 1 15.5 12.01" stroke="var(--sponsor)" />
        <path d="M16.5 12.01 A10 10 0 0 1 22.36 14.29" stroke="var(--amber)" />
        <path d="M23.07 14.93 A10 10 0 0 1 26 22" stroke="var(--red)" />
      </g>
      <path d="M16 22 L21 15.5" stroke="var(--text)" strokeWidth={2} strokeLinecap="round" />
      <circle cx={16} cy={22} r={2} fill="var(--text)" />
    </svg>
  );
}

/* ---------- Gauge dial (semicircle, 4 zones, swinging needle) ---------- */

export interface DialBands {
  walkAway: number;
  ceiling: number;
  amberTo: number;
  max: number;
}

export function Dial({ value, bands, size = 260, label }: { value: number; bands: DialBands; size?: number; label?: ReactNode }) {
  const W = size;
  const H = size * 0.58;
  const cx = W / 2;
  const cy = H - 8;
  const r = W / 2 - 14;
  const ang = (x: number) => Math.PI * (1 - Math.max(0, Math.min(1, x / bands.max)));
  const pt = (a: number, rad = r) => [cx + rad * Math.cos(a), cy - rad * Math.sin(a)];
  const arc = (from: number, to: number) => {
    if (to <= from) return null;
    const [x1, y1] = pt(ang(from));
    const [x2, y2] = pt(ang(to));
    return `M ${x1} ${y1} A ${r} ${r} 0 0 1 ${x2} ${y2}`;
  };
  const segs = [
    { d: arc(0, bands.walkAway), c: "var(--buy)" },
    { d: arc(bands.walkAway, bands.ceiling), c: "var(--sponsor)" },
    { d: arc(bands.ceiling, bands.amberTo), c: "var(--amber)" },
    { d: arc(bands.amberTo, bands.max), c: "var(--red)" },
  ];
  const deg = -90 + 180 * Math.max(0, Math.min(1.02, value / bands.max));
  const ticks = [bands.walkAway, bands.ceiling].filter((t) => t > 0 && t < bands.max);
  return (
    <svg width="100%" viewBox={`0 0 ${W} ${H}`} className="block" role="img" aria-label="Deal gauge">
      <path d={arc(0, bands.max)!} stroke="var(--surface-3)" strokeWidth={14} fill="none" />
      {segs.map((s, i) => s.d && <path key={i} d={s.d} stroke={s.c} strokeWidth={14} fill="none" opacity={0.95} />)}
      {ticks.map((t, i) => {
        const [x1, y1] = pt(ang(t), r + 9);
        const [x2, y2] = pt(ang(t), r - 9);
        return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--surface)" strokeWidth={2.5} />;
      })}
      <g className="needle" style={{ transform: `rotate(${deg}deg)`, transformOrigin: `${cx}px ${cy}px` }}>
        <path d={`M ${cx - 3.5} ${cy} L ${cx} ${cy - r + 4} L ${cx + 3.5} ${cy} Z`} fill="var(--text)" />
      </g>
      <circle cx={cx} cy={cy} r={7} fill="var(--text)" />
      <circle cx={cx} cy={cy} r={3} fill="var(--surface)" />
      {label}
    </svg>
  );
}

export function MiniDial({ value, bands }: { value: number; bands: DialBands }) {
  return (
    <div className="w-12">
      <Dial value={value} bands={bands} size={120} />
    </div>
  );
}
