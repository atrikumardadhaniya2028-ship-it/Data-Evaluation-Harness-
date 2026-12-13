"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { DEFAULT_BASKET, parseUserIdentifier } from "./basket";
import type { BasketItem, FigiResponse } from "./figi-types";
import { analyse, type GapSummary } from "./linkage";
import {
  DEFAULT_LEVERS,
  DEFAULT_SPONSORS,
  PRESETS,
  fmtM,
  valueLines,
  verdict,
  type FundingResult,
  type Levers,
  type PresetName,
  type Sponsor,
  type ThreeYear,
  type ValueInputs,
  type ValueLines,
  type Verdict,
} from "./model";

export const DEFAULT_FEE = 600_000; // [A] illustrative quoted annual fee

export const SCREENS = [
  { id: "gap", n: 1, label: "Gap check", question: "Is there a gap worth paying for?" },
  { id: "value", n: 2, label: "Value", question: "What would we pay, at most?" },
  { id: "funding", n: 3, label: "Funding", question: "Who owns each dollar?" },
  { id: "negotiate", n: 4, label: "Negotiate", question: "Which levers close the gap?" },
  { id: "memo", n: 5, label: "Memo", question: "One page for the steering group" },
] as const;
export type ScreenId = (typeof SCREENS)[number]["id"];

export type Theme = "dark" | "light";

interface Store {
  screen: ScreenId;
  go: (s: ScreenId) => void;
  paletteOpen: boolean;
  setPaletteOpen: (v: boolean) => void;
  sourcesOpen: boolean;
  setSourcesOpen: (v: boolean) => void;
  theme: Theme;
  toggleTheme: () => void;

  basket: BasketItem[];
  addTicker: (raw: string) => Promise<boolean>;
  removeTicker: (id: string) => void;
  figi: FigiResponse | null;
  figiLoading: boolean;
  figiError: string | null;
  runFigi: (basket?: BasketItem[]) => Promise<void>;
  gap: GapSummary;

  preset: PresetName | "custom";
  applyPreset: (p: PresetName) => void;
  inputs: ValueInputs;
  setInput: (k: keyof ValueInputs, v: number) => void;
  lines: ValueLines;

  fee: number;
  setFee: (f: number) => void;
  sponsors: Sponsor[];
  setSponsors: (s: Sponsor[]) => void;
  fund: FundingResult;

  levers: Levers;
  setLevers: (l: Partial<Levers>) => void;
  three: ThreeYear;

  verdict: Verdict;
}

const Ctx = createContext<Store | null>(null);

const readTheme = (): Theme => (document.documentElement.classList.contains("dark") ? "dark" : "light");
function subscribeTheme(cb: () => void) {
  const mo = new MutationObserver(cb);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => mo.disconnect();
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [screen, setScreen] = useState<ScreenId>("gap");
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [sourcesOpen, setSourcesOpen] = useState(false);

  const [basket, setBasket] = useState<BasketItem[]>(DEFAULT_BASKET);
  const [figi, setFigi] = useState<FigiResponse | null>(null);
  const [figiLoading, setLoading] = useState(false);
  const [figiError, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState<PresetName | "custom">("cautious");
  const [inputs, setInputs] = useState<ValueInputs>(PRESETS.cautious);
  const [fee, setFee] = useState(DEFAULT_FEE);
  const [sponsors, setSponsors] = useState<Sponsor[]>(DEFAULT_SPONSORS);
  const [levers, setLeverState] = useState<Levers>(DEFAULT_LEVERS);
  const basketRef = useRef(basket);
  useEffect(() => {
    basketRef.current = basket;
  }, [basket]);

  // Theme lives on <html class="dark">, set before paint; React just reads and toggles it.
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "dark" as Theme);
  const toggleTheme = useCallback(() => {
    const next = readTheme() === "dark" ? "light" : "dark";
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("gauge-theme", next);
    } catch {}
  }, []);

  // Screen ↔ URL hash (deep links: /#value, /#memo …)
  const go = useCallback((s: ScreenId) => {
    setScreen(s);
    history.replaceState(null, "", `#${s}`);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      if (SCREENS.some((s) => s.id === h)) setScreen(h as ScreenId);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  const runFigi = useCallback(async (b?: BasketItem[]) => {
    const list = b ?? basketRef.current;
    setLoading(true);
    setError(null);
    const id = toast.loading(`Mapping ${list.length} instruments via OpenFIGI…`);
    try {
      const res = await fetch("/api/figi", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobs: list.map(({ idType, idValue, exchCode, marketSecDes, primaryExch }) => ({ idType, idValue, exchCode, marketSecDes, primaryExch })),
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? `HTTP ${res.status}`);
      const r = json as FigiResponse;
      setFigi(r);
      const ok = r.results.filter((x) => x.status === "ok").length;
      if (r.source === "live") {
        toast.success(`OpenFIGI live · ${ok}/${r.results.length} mapped`, {
          id,
          description: `${r.batches} batch${r.batches === 1 ? "" : "es"} · ${r.retries} retr${r.retries === 1 ? "y" : "ies"} · ${(r.elapsedMs / 1000).toFixed(1)}s${r.keyUsed ? " · API key" : ""}`,
        });
      } else {
        toast.warning(`OpenFIGI unavailable: showing snapshot`, { id, description: `Snapshot pulled on ${r.snapshotDate}` });
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Request failed";
      setError(msg);
      toast.error("OpenFIGI check failed", { id, description: msg });
    } finally {
      setLoading(false);
    }
  }, []);

  const addTicker = useCallback(
    async (raw: string) => {
      const item = parseUserIdentifier(raw);
      if (!item) return false;
      if (basketRef.current.length >= 60) {
        toast.error("Basket is capped at 60 instruments");
        return false;
      }
      const next = [...basketRef.current, item];
      setBasket(next);
      toast(`Added ${item.label.toUpperCase()}`, { description: `${item.idType}${item.exchCode ? ` · ${item.exchCode}` : ""}${item.marketSecDes ? ` · ${item.marketSecDes}` : ""}` });
      await runFigi(next);
      return true;
    },
    [runFigi],
  );

  const value = useMemo<Store>(() => {
    const lines = valueLines(inputs);
    // One evaluation feeds every screen: funding, zone, gauge and memo all share this 3-year basis.
    const ev = verdict(lines.walkAway, fee, sponsors, levers);
    return {
      screen,
      go,
      paletteOpen,
      setPaletteOpen,
      sourcesOpen,
      setSourcesOpen,
      theme,
      toggleTheme,
      basket,
      addTicker,
      removeTicker: (id) => setBasket((b) => b.filter((x) => x.id !== id)),
      figi,
      figiLoading,
      figiError,
      runFigi,
      gap: analyse(basket, figi),
      preset,
      applyPreset: (p) => {
        setPreset(p);
        setInputs(PRESETS[p]);
      },
      inputs,
      setInput: (k, v) => {
        setPreset("custom");
        setInputs((s) => ({ ...s, [k]: v }));
      },
      lines,
      fee,
      setFee,
      sponsors,
      setSponsors,
      fund: ev.fund,
      levers,
      setLevers: (l) => setLeverState((s) => ({ ...s, ...l })),
      three: ev.three,
      verdict: ev.verdict,
    };
  }, [screen, go, paletteOpen, sourcesOpen, theme, toggleTheme, basket, addTicker, figi, figiLoading, figiError, runFigi, preset, inputs, fee, sponsors, levers]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}

/** Parse "750k", "$1.2m", "fee 700000" → dollars. */
export function parseMoney(q: string): number | null {
  const m = q
    .toLowerCase()
    .replace(/^(set\s+)?(quoted\s+)?fee\s*(to)?\s*/, "")
    .replace(/[$,\s]/g, "")
    .match(/^(\d+(?:\.\d+)?)(k|m|mm)?$/);
  if (!m) return null;
  const n = Number(m[1]) * (m[2] === "k" ? 1e3 : m[2] ? 1e6 : 1);
  if (!Number.isFinite(n) || n < 1_000 || n > 50_000_000) return null;
  return Math.round(n);
}

export { fmtM };
