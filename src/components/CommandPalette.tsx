"use client";

import { Command } from "cmdk";
import { CircleDollarSign, FileText, Gauge as GaugeIcon, Layers, Moon, Play, Plus, Printer, Scale, Search, SlidersHorizontal, Sun, ToggleLeft, Users } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { fmtM, type Levers } from "@/lib/model";
import { SCREENS, parseMoney, useStore } from "@/lib/store";
import { Kbd } from "./ui";

const SCREEN_ICON = { gap: Layers, value: Scale, funding: Users, negotiate: SlidersHorizontal, memo: FileText } as const;

type LeverKey = keyof Pick<Levers, "scopeOn" | "creditOn" | "capOn" | "aiOn" | "historyOn">;
const LEVERS: { key: LeverKey; label: string }[] = [
  { key: "scopeOn", label: "Scope cut" },
  { key: "creditOn", label: "Eval fee credited to year 1" },
  { key: "capOn", label: "Renewal cap" },
  { key: "aiOn", label: "AI rights in today's fee" },
  { key: "historyOn", label: "History on exit" },
];

interface Entry {
  id: string;
  search: string; // words matched against the query
  icon: ReactNode;
  label: ReactNode;
  hint?: ReactNode;
  run: () => void;
  always?: boolean; // dynamic entries built from the query itself
}

const matches = (query: string, e: Entry) => {
  if (e.always) return true;
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = e.search.toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
};

export function CommandPalette() {
  const s = useStore();
  const [q, setQ] = useState("");
  const close = () => {
    s.setPaletteOpen(false);
    setQ("");
  };

  const money = parseMoney(q);
  const trimmed = q.trim();
  const looksLikeId = trimmed.length >= 2 && /^[A-Za-z0-9 ./]{2,40}$/.test(trimmed) && !money && /\d|^[A-Z]{2,5}( [A-Z]{2})?$/i.test(trimmed);

  const groups: { heading: string; items: Entry[] }[] = [
    {
      heading: "Fee",
      items: money
        ? [
            {
              id: "fee",
              always: true,
              search: "",
              icon: <CircleDollarSign size={15} />,
              label: (
                <>
                  Set quoted fee to <span className="num text-fg">{fmtM(money)}</span> / yr
                </>
              ),
              run: () => {
                s.setFee(money);
                toast(`Quoted fee set to ${fmtM(money)}/yr`);
              },
            },
          ]
        : [],
    },
    {
      heading: "Basket",
      items: looksLikeId
        ? [
            {
              id: "ticker",
              always: true,
              search: "",
              icon: <Plus size={15} />,
              label: (
                <>
                  Add <span className="num text-fg">{trimmed.toUpperCase()}</span> to the basket and map it
                </>
              ),
              run: () => {
                s.go("gap");
                void s.addTicker(trimmed);
              },
            },
          ]
        : [],
    },
    {
      heading: "Go to",
      items: SCREENS.map((sc) => {
        const Icon = SCREEN_ICON[sc.id];
        return {
          id: `go-${sc.id}`,
          search: `go ${sc.label} ${sc.question} ${sc.n}`,
          icon: <Icon size={15} />,
          label: (
            <>
              {sc.label} <span className="text-muted">· {sc.question}</span>
            </>
          ),
          hint: <Kbd>{sc.n}</Kbd>,
          run: () => s.go(sc.id),
        };
      }),
    },
    {
      heading: "Actions",
      items: [
        {
          id: "run",
          search: "run openfigi check map basket api",
          icon: <Play size={15} />,
          label: "Run OpenFIGI check",
          run: () => {
            s.go("gap");
            void s.runMapping();
          },
        },
        {
          id: "pdf",
          search: "download memo pdf print export",
          icon: <Printer size={15} />,
          label: "Download memo as PDF",
          run: () => {
            s.go("memo");
            setTimeout(() => window.print(), 500);
          },
        },
        {
          id: "theme",
          search: "toggle theme dark light mode appearance",
          icon: s.theme === "dark" ? <Sun size={15} /> : <Moon size={15} />,
          label: `Switch to ${s.theme === "dark" ? "light" : "dark"} mode`,
          run: s.toggleTheme,
        },
        { id: "sources", search: "sources assumptions ledger tags citations", icon: <FileText size={15} />, label: "Open sources & assumptions", run: () => s.setSourcesOpen(true) },
      ],
    },
    {
      heading: "Value preset",
      items: (["cautious", "base", "optimistic"] as const).map((p) => ({
        id: `preset-${p}`,
        search: `preset ${p} value inputs`,
        icon: <GaugeIcon size={15} />,
        label: `Use ${p} inputs`,
        hint: s.preset === p ? <span className="text-[11px] text-buy">active</span> : undefined,
        run: () => {
          s.applyPreset(p);
          toast(`Value preset: ${p}`);
        },
      })),
    },
    {
      heading: "Levers",
      items: LEVERS.map((l) => ({
        id: `lever-${l.key}`,
        search: `lever toggle negotiate ${l.label}`,
        icon: <ToggleLeft size={15} />,
        label: `${s.levers[l.key] ? "Turn off" : "Turn on"}: ${l.label}`,
        hint: <span className={`text-[11px] ${s.levers[l.key] ? "text-buy" : "text-faint"}`}>{s.levers[l.key] ? "on" : "off"}</span>,
        run: () => s.setLevers({ [l.key]: !s.levers[l.key] }),
      })),
    },
  ]
    .map((g) => ({ ...g, items: g.items.filter((e) => matches(q, e)) }))
    .filter((g) => g.items.length > 0);

  return (
    <Command.Dialog
      open={s.paletteOpen}
      onOpenChange={(o) => (o ? s.setPaletteOpen(true) : close())}
      label="Command menu"
      shouldFilter={false}
      loop
      overlayClassName="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[2px]"
      contentClassName="fixed left-1/2 top-[12vh] z-[61] w-[min(620px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-xl border border-line-strong bg-surface shadow-2xl"
    >
      <div className="flex items-center gap-2 border-b border-line px-3">
        <Search size={15} className="text-muted" />
        <Command.Input
          value={q}
          onValueChange={setQ}
          placeholder="Jump to a screen, set a fee (750k), add a ticker (AAPL US)…"
          className="h-12 flex-1 bg-transparent text-sm text-fg outline-none placeholder:text-faint focus-visible:outline-none"
        />
        <Kbd>esc</Kbd>
      </div>
      <Command.List className="max-h-[min(420px,60vh)] overflow-y-auto p-1.5">
        {groups.length === 0 && <div className="px-3 py-6 text-center text-sm text-muted">No matches. Try a screen name, a fee like 750k, or a ticker like AAPL US.</div>}
        {groups.map((g) => (
          <Command.Group key={g.heading} heading={g.heading}>
            {g.items.map((e) => (
              <Command.Item
                key={e.id}
                value={e.id}
                onSelect={() => {
                  e.run();
                  close();
                }}
                className="flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-fg-2"
              >
                <span className="text-muted">{e.icon}</span>
                <span className="flex-1">{e.label}</span>
                {e.hint}
              </Command.Item>
            ))}
          </Command.Group>
        ))}
      </Command.List>
      <div className="flex items-center gap-3 border-t border-line px-3 py-2 text-[11px] text-faint">
        <span className="flex items-center gap-1">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> move
        </span>
        <span className="flex items-center gap-1">
          <Kbd>↵</Kbd> run
        </span>
        <span className="ml-auto flex items-center gap-1">
          <Kbd>1</Kbd>–<Kbd>5</Kbd> screens
        </span>
      </div>
    </Command.Dialog>
  );
}
