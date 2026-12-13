"use client";

import "./chart-setup";
import { useEffect, useState } from "react";
import { StoreProvider } from "@/lib/store";
import { FundingTab } from "./FundingTab";
import { GapTab } from "./GapTab";
import { MemoTab } from "./MemoTab";
import { NegotiateTab } from "./NegotiateTab";
import { SourcesDrawer } from "./SourcesDrawer";
import { ValueTab } from "./ValueTab";
import { VerdictBar } from "./Verdict";

const STEPS = [
  { id: "gap", n: "1", label: "Gap check" },
  { id: "value", n: "2", label: "Value" },
  { id: "funding", n: "3", label: "Funding" },
  { id: "negotiate", n: "4", label: "Negotiate" },
  { id: "memo", n: "✓", label: "Memo" },
] as const;
type StepId = (typeof STEPS)[number]["id"];

export function Harness() {
  const [tab, setTabState] = useState<StepId>("gap");
  const setTab = (t: StepId) => {
    setTabState(t);
    history.replaceState(null, "", `#${t}`);
    window.scrollTo({ top: 0 });
  };
  // Deep links: /#value, /#memo, …
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      if (STEPS.some((s) => s.id === h)) setTabState(h as StepId);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const [drawer, setDrawer] = useState(false);
  const idx = STEPS.findIndex((s) => s.id === tab);

  return (
    <StoreProvider>
      <VerdictBar />
      <header className="no-print mx-auto w-full max-w-6xl px-4 pt-6">
        <div className="flex items-start justify-between gap-3">
          <div className="label">Data evaluation harness</div>
          <button type="button" onClick={() => setDrawer(true)} className="shrink-0 rounded-md border border-slate-300 px-3 py-1 text-xs font-semibold text-navy hover:bg-panel">
            Sources & assumptions
          </button>
        </div>
        <h1 className="mt-1 text-2xl font-bold leading-tight text-navy sm:text-3xl">Pay only for the gap. Fund the bet. Lock the price early.</h1>
        <p className="mt-1 text-sm text-slate-500">Prototype by Atrikumar Dadhaniya · illustrative inputs</p>

        <nav className="no-scrollbar mt-5 flex items-center gap-1 overflow-x-auto border-b border-slate-200 pb-0" aria-label="Steps">
          {STEPS.map((s, i) => {
            const active = s.id === tab;
            const done = i < idx;
            return (
              <div key={s.id} className="flex shrink-0 items-center">
                <button
                  type="button"
                  onClick={() => setTab(s.id)}
                  aria-current={active ? "step" : undefined}
                  className={`-mb-px flex items-center gap-2 border-b-2 px-2 py-2 text-sm sm:px-3 ${active ? "border-navy font-bold text-navy" : "border-transparent text-slate-500 hover:text-navy"}`}
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold ${active ? "bg-navy text-white" : done ? "bg-green text-white" : "bg-slate-200 text-slate-600"}`}
                  >
                    {s.n}
                  </span>
                  {s.label}
                </button>
                {i < STEPS.length - 1 && <span className="px-0.5 text-slate-300">→</span>}
              </div>
            );
          })}
        </nav>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 print:p-0">
        {tab === "gap" && <GapTab />}
        {tab === "value" && <ValueTab />}
        {tab === "funding" && <FundingTab />}
        {tab === "negotiate" && <NegotiateTab />}
        {tab === "memo" && <MemoTab />}

        {tab !== "memo" && (
          <div className="no-print mt-8 flex justify-between border-t border-slate-200 pt-4">
            <button type="button" disabled={idx === 0} onClick={() => setTab(STEPS[idx - 1].id)} className="text-sm text-navy disabled:invisible">
              ← {idx > 0 && STEPS[idx - 1].label}
            </button>
            <button type="button" onClick={() => setTab(STEPS[idx + 1].id)} className="rounded-md bg-navy px-4 py-2 text-sm font-bold text-white">
              Next: {STEPS[idx + 1].label} →
            </button>
          </div>
        )}
      </main>

      <footer className="no-print border-t border-slate-200 px-4 py-4 text-center text-[11px] text-slate-500">
        Illustrative prototype. Not investment, legal or compliance advice. Data: OpenFIGI API + public sources.
      </footer>
      <SourcesDrawer open={drawer} onClose={() => setDrawer(false)} />
    </StoreProvider>
  );
}
