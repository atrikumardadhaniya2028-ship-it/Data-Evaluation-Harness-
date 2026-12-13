"use client";

import { BookOpen, Check, Command as CmdIcon, FileText, Layers, Moon, Scale, Search, SlidersHorizontal, Sun, Users } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "sonner";
import { ZONE_META, fmtM } from "@/lib/model";
import { SCREENS, StoreProvider, useStore, type ScreenId } from "@/lib/store";
import { CommandPalette } from "./CommandPalette";
import { FundingTab } from "./FundingTab";
import { GapTab } from "./GapTab";
import { MemoTab } from "./MemoTab";
import { NegotiateTab } from "./NegotiateTab";
import { SourcesDrawer } from "./SourcesDrawer";
import { ValueTab } from "./ValueTab";
import { VerdictStrip } from "./Verdict";
import { Kbd, LogoMark, Pill } from "./ui";

const ICON = { gap: Layers, value: Scale, funding: Users, negotiate: SlidersHorizontal, memo: FileText } as const;

export function Harness() {
  return (
    <StoreProvider>
      <Shell />
    </StoreProvider>
  );
}

/** Live one-line result per step, shown under each nav item. */
function useStepMeta(): Record<ScreenId, { sub: string; done: boolean }> {
  const { gap, rows, lines, fund, levers, verdict: v } = useStore();
  const leversOn = [levers.scopeOn, levers.creditOn, levers.capOn, levers.aiOn, levers.historyOn].filter(Boolean).length;
  return {
    gap: {
      sub: rows.length === 0 ? "Upload instruments" : !gap.hasResults ? `${rows.length} row${rows.length === 1 ? "" : "s"} · not run` : gap.declared > 0 ? `${gap.native}/${gap.declared} links native · ${gap.pctVenue.toFixed(0)}% venue` : `${gap.mapped} mapped · ${gap.pctVenue.toFixed(0)}% venue-linked`,
      done: gap.hasResults,
    },
    value: { sub: `${fmtM(lines.walkAway)} walk-away`, done: true },
    funding: { sub: fund.gap <= 0 ? "No gap to fund" : `${Math.round((100 * fund.covered) / fund.gap)}% of gap covered`, done: fund.sponsored },
    negotiate: { sub: `${leversOn}/5 levers · ${fmtM(v.effective)}`, done: leversOn > 0 },
    memo: { sub: ZONE_META[v.zone].label, done: false },
  };
}

function useShortcuts() {
  const { go, setPaletteOpen, paletteOpen } = useStore();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen(!paletteOpen);
        return;
      }
      const el = e.target as HTMLElement | null;
      const typing = el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable);
      if (typing || paletteOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      const sc = SCREENS.find((s) => String(s.n) === e.key);
      if (sc) {
        e.preventDefault();
        go(sc.id);
      } else if (e.key === "/") {
        e.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, setPaletteOpen, paletteOpen]);
}

function Shell() {
  const s = useStore();
  useShortcuts();
  const meta = useStepMeta();
  const cur = SCREENS.find((x) => x.id === s.screen)!;

  return (
    <div className="min-h-screen">
      {/* Sidebar */}
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-[248px] flex-col border-r border-line bg-surface lg:flex">
        <div className="flex items-center gap-2.5 px-5 pt-5 pb-4">
          <LogoMark size={28} />
          <div>
            <div className="text-[15px] font-semibold tracking-tight text-fg">Gauge</div>
            <div className="text-[11px] leading-tight text-muted">Evaluate a data deal before you pay for it</div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => s.setPaletteOpen(true)}
          className="mx-3 mb-4 flex h-8 items-center gap-2 rounded-lg border border-line bg-surface-2 px-2.5 text-xs text-muted hover:border-line-strong hover:text-fg"
        >
          <Search size={13} />
          <span className="flex-1 text-left">Search or command</span>
          <Kbd>⌘K</Kbd>
        </button>

        <div className="eyebrow px-5 pb-1.5">Evaluation</div>
        <nav className="flex flex-col gap-0.5 px-2" aria-label="Screens">
          {SCREENS.map((sc, i) => {
            const Icon = ICON[sc.id];
            const active = s.screen === sc.id;
            const m = meta[sc.id];
            return (
              <div key={sc.id} className="relative">
                {i < SCREENS.length - 1 && <span className="absolute left-[23px] top-[34px] h-[18px] w-px bg-line" aria-hidden />}
                <button
                  type="button"
                  onClick={() => s.go(sc.id)}
                  aria-current={active ? "page" : undefined}
                  className={`group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${active ? "bg-surface-2" : "hover:bg-surface-2/60"}`}
                >
                  <span
                    className={`flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full text-[11px] ring-1 ring-inset transition-colors ${
                      active ? "bg-primary text-primary-fg ring-primary" : m.done ? "bg-buy/12 text-buy ring-buy/30" : "bg-surface text-muted ring-line-strong"
                    }`}
                  >
                    {m.done && !active ? <Check size={13} strokeWidth={2.5} /> : <Icon size={13} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[13px] ${active ? "font-semibold text-fg" : "text-fg-2"}`}>{sc.label}</span>
                    <span className="num block truncate text-[11px] text-muted">{m.sub}</span>
                  </span>
                  <span className="opacity-0 transition-opacity group-hover:opacity-100">
                    <Kbd>{sc.n}</Kbd>
                  </span>
                </button>
              </div>
            );
          })}
        </nav>

        <div className="mt-auto flex flex-col gap-1 border-t border-line p-3">
          <ApiStatus />
          <SideButton onClick={() => s.setSourcesOpen(true)} icon={<BookOpen size={14} />}>
            Sources & assumptions
          </SideButton>
          <SideButton onClick={s.toggleTheme} icon={s.theme === "dark" ? <Sun size={14} /> : <Moon size={14} />}>
            {s.theme === "dark" ? "Light mode" : "Dark mode"}
          </SideButton>
          <p className="px-2.5 pt-2 text-[10.5px] leading-snug text-faint">
            Prototype by Atrikumar Dadhaniya.
            <br />
            Live OpenFIGI data; value inputs are editable assumptions. Not investment, legal or compliance advice.
          </p>
        </div>
      </aside>

      <div className="flex min-h-screen flex-col lg:pl-[248px]">
        {/* Top bar + verdict */}
        <header className="no-print sticky top-0 z-40">
          <div className="border-b border-line bg-bg/85 backdrop-blur-md">
            <div className="mx-auto flex h-12 max-w-[1240px] items-center gap-3 px-4 lg:px-8">
              <div className="flex items-center gap-2 lg:hidden">
                <LogoMark size={22} />
                <span className="text-sm font-semibold">Gauge</span>
              </div>
              <div className="hidden items-center gap-2 text-[13px] lg:flex">
                <span className="text-muted">Evaluation</span>
                <span className="text-faint">/</span>
                <span className="font-medium text-fg">{cur.label}</span>
                <span className="num ml-1 text-[11px] text-faint">step {cur.n} of 5</span>
              </div>
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => s.setPaletteOpen(true)}
                  className="flex h-8 items-center gap-2 rounded-lg px-2 text-xs text-muted hover:bg-surface-2 hover:text-fg lg:hidden"
                  aria-label="Open command menu"
                >
                  <CmdIcon size={15} />
                </button>
                <button type="button" onClick={s.toggleTheme} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg lg:hidden" aria-label="Toggle theme">
                  {s.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />}
                </button>
                <button type="button" onClick={() => s.setSourcesOpen(true)} className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg lg:hidden" aria-label="Sources and assumptions">
                  <BookOpen size={15} />
                </button>
              </div>
            </div>
          </div>
          <VerdictStrip />
        </header>

        <main className="print-root mx-auto w-full max-w-[1240px] flex-1 px-4 pt-6 pb-24 lg:px-8 lg:pb-10">
          <div key={s.screen} className="screen-enter">
            {s.screen === "gap" && <GapTab />}
            {s.screen === "value" && <ValueTab />}
            {s.screen === "funding" && <FundingTab />}
            {s.screen === "negotiate" && <NegotiateTab />}
            {s.screen === "memo" && <MemoTab />}
          </div>
        </main>

        <footer className="no-print border-t border-line px-4 py-4 pb-20 text-center text-[11px] text-faint lg:px-8 lg:pb-4">
          Gauge · prototype by Atrikumar Dadhaniya · Not investment, legal or compliance advice. Data: OpenFIGI API + public sources.
        </footer>
      </div>

      {/* Mobile tab bar */}
      <nav className="no-print fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden" aria-label="Screens">
        {SCREENS.map((sc) => {
          const Icon = ICON[sc.id];
          const active = s.screen === sc.id;
          return (
            <button key={sc.id} type="button" onClick={() => s.go(sc.id)} className={`flex flex-col items-center gap-0.5 py-2 text-[10px] ${active ? "text-primary-text" : "text-muted"}`} aria-current={active ? "page" : undefined}>
              <Icon size={18} strokeWidth={active ? 2.2 : 1.8} />
              {sc.label}
            </button>
          );
        })}
      </nav>

      <CommandPalette />
      <SourcesDrawer open={s.sourcesOpen} onClose={() => s.setSourcesOpen(false)} />
      <Toaster theme={s.theme} position="bottom-right" closeButton toastOptions={{ className: "!font-sans !text-[13px]" }} offset={16} mobileOffset={{ bottom: 72 }} />
    </div>
  );
}

function SideButton({ onClick, icon, children }: { onClick: () => void; icon: ReactNode; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-fg-2 hover:bg-surface-2 hover:text-fg">
      <span className="text-muted">{icon}</span>
      {children}
    </button>
  );
}

function ApiStatus() {
  const { run } = useStore();
  let pill: ReactNode;
  if (run.running) pill = <Pill tone="sponsor" pulse>{run.waitUntil ? "Rate limited…" : `Mapping ${run.done}/${run.total}`}</Pill>;
  else if (run.error) pill = <Pill tone="red">Error</Pill>;
  else if (!run.source) pill = <Pill tone="muted">Idle</Pill>;
  else if (run.source === "live") pill = <Pill tone="buy">Live{run.keyUsed ? " · key" : ""}</Pill>;
  else pill = <Pill tone="amber">Snapshot {run.snapshotDate}</Pill>;
  return (
    <div className="flex h-8 items-center justify-between px-2.5 text-[13px] text-fg-2">
      <span>OpenFIGI</span>
      {pill}
    </div>
  );
}
