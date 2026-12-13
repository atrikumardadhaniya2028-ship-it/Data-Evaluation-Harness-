"use client";

import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { SCREENS, useStore, type ScreenId } from "@/lib/store";
import { Kbd } from "./ui";

type Tone = "buy" | "sponsor" | "amber" | "red" | "muted";
const DOT: Record<Tone, string> = { buy: "bg-buy", sponsor: "bg-sponsor", amber: "bg-amber", red: "bg-red", muted: "bg-faint" };

/** Every screen opens with its one question and the live answer. */
export function ScreenHeader({ id, answer, tone = "muted", actions }: { id: ScreenId; answer: ReactNode; tone?: Tone; actions?: ReactNode }) {
  const sc = SCREENS.find((s) => s.id === id)!;
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 max-w-3xl">
        <div className="eyebrow">
          Step {sc.n} · {sc.label}
        </div>
        <h1 className="mt-1.5 text-[22px] font-semibold tracking-tight text-fg sm:text-[26px]">{sc.question}</h1>
        <p className="mt-2 flex items-start gap-2.5 text-[14px] leading-relaxed text-fg-2">
          <span className={`mt-[7px] h-2 w-2 shrink-0 rounded-full ${DOT[tone]}`} />
          <span>{answer}</span>
        </p>
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function NextStep({ from }: { from: ScreenId }) {
  const { go } = useStore();
  const i = SCREENS.findIndex((s) => s.id === from);
  const next = SCREENS[i + 1];
  if (!next) return null;
  return (
    <button
      type="button"
      onClick={() => go(next.id)}
      className="no-print group mt-8 flex w-full items-center justify-between gap-4 rounded-xl border border-line bg-surface px-5 py-4 text-left transition-colors hover:border-line-strong hover:bg-surface-2"
    >
      <div>
        <div className="eyebrow">Next · step {next.n}</div>
        <div className="mt-0.5 text-[15px] font-medium text-fg">
          {next.label} <span className="text-muted">· {next.question}</span>
        </div>
      </div>
      <span className="flex items-center gap-2 text-muted">
        <span className="hidden sm:inline-flex">
          <Kbd>{next.n}</Kbd>
        </span>
        <ArrowRight size={18} className="transition-transform group-hover:translate-x-0.5" />
      </span>
    </button>
  );
}
