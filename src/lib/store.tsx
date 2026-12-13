"use client";

import { DEFAULT_PASS_PROB, prepaid, type Prepaid } from "./prepaid";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { MAX_ROWS, blankRow, checkRow, sampleRows, shorthandRow } from "./basket";
import { resultStore, sheetStore, type ResultMap } from "./basket-store";
import { jobKey, type FigiResponse, type FigiResult, type MappingJob, type SheetCol, type SheetRow } from "./figi-types";
import { analyse, vendorShare, type Analysis, type VendorShare } from "./linkage";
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

export const DEFAULT_FEE = 600_000; // [A] default quoted annual fee (editable)

export const SCREENS = [
  { id: "gap", n: 1, label: "Gap check", question: "Is there a gap worth paying for?" },
  { id: "value", n: 2, label: "Value", question: "What would we pay, at most?" },
  { id: "funding", n: 3, label: "Funding", question: "Who owns each dollar?" },
  { id: "negotiate", n: 4, label: "Negotiate", question: "Which levers close the gap?" },
  { id: "memo", n: 5, label: "Memo", question: "Decision brief for the steering group" },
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

  rows: SheetRow[];
  loadRows: (rows: SheetRow[], mode: "replace" | "append") => number;
  loadSample: () => void;
  addRow: (patch?: Partial<SheetRow>) => string;
  updateCell: (id: string, col: SheetCol, value: string) => void;
  deleteRow: (id: string) => void;
  clearRows: () => void;
  /** Command-palette shorthand: "AAPL US", an ISIN, "ESH7 Index"… adds a row and runs it. */
  addTicker: (raw: string) => Promise<boolean>;
  results: ResultMap;
  run: RunState;
  /** Map every valid row not yet mapped (or all, with fresh = true) in rate-limited batches. */
  runMapping: (fresh?: boolean) => Promise<void>;
  cancelRun: () => void;
  gap: Analysis;
  /** Live share of the linking work left for the vendor; scales the Value lines. null = not run. */
  vendor: VendorShare | null;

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

  passProb: number;
  setPassProb: (p: number) => void;
  prepay: Prepaid;
}

export interface RunState {
  running: boolean;
  done: number;
  total: number;
  /** Waiting out an OpenFIGI rate limit until this time (ms epoch). */
  waitUntil: number | null;
  batches: number;
  retries: number;
  keyUsed: boolean | null;
  source: FigiResponse["source"] | null;
  snapshotDate?: string;
  elapsedMs: number;
  error: string | null;
}
const IDLE: RunState = { running: false, done: 0, total: 0, waitUntil: null, batches: 0, retries: 0, keyUsed: null, source: null, elapsedMs: 0, error: null };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const MAX_JOB_ATTEMPTS = 6;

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

  const rows = useSyncExternalStore(sheetStore.subscribe, sheetStore.get, sheetStore.getServer);
  const results = useSyncExternalStore(resultStore.subscribe, resultStore.get, resultStore.getServer);
  const [run, setRun] = useState<RunState>(IDLE);
  const cancelled = useRef(false);
  const [preset, setPreset] = useState<PresetName | "custom">("cautious");
  const [inputs, setInputs] = useState<ValueInputs>(PRESETS.cautious);
  const [fee, setFee] = useState(DEFAULT_FEE);
  const [sponsors, setSponsors] = useState<Sponsor[]>(DEFAULT_SPONSORS);
  const [levers, setLeverState] = useState<Levers>(DEFAULT_LEVERS);
  const [passProb, setPassProb] = useState(DEFAULT_PASS_PROB);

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

  const runMapping = useCallback(async (fresh = false) => {
    if (run.running) return;
    const sheet = sheetStore.get();
    if (sheet.length === 0) {
      toast("Add instruments first", { description: "Upload a sheet, load the starter basket or add a row." });
      return;
    }
    // Unique jobs: every valid row and every declared underlying.
    const jobs = new Map<string, MappingJob>();
    for (const r of sheet) {
      const c = checkRow(r);
      for (const j of [c.job, c.underlying]) if (j && !jobs.has(jobKey(j))) jobs.set(jobKey(j), j);
    }
    const have = resultStore.get();
    const queue = [...jobs.values()].filter((j) => fresh || !have[jobKey(j)] || have[jobKey(j)].retryable || have[jobKey(j)].status === "error");
    if (fresh) resultStore.set({});
    if (queue.length === 0) {
      toast.success(jobs.size ? "Everything is already mapped" : "No valid rows to run", { description: jobs.size ? "Edit a row or use Re-run all." : "Fix the rows marked invalid." });
      return;
    }

    cancelled.current = false;
    const t0 = performance.now();
    const total = queue.length;
    let st: RunState = { ...IDLE, running: true, total };
    const push = (patch: Partial<RunState>) => {
      st = { ...st, ...patch, elapsedMs: performance.now() - t0 };
      setRun(st);
    };
    push({});
    const attempts = new Map<string, number>();
    // Server batches to OpenFIGI (10 jobs/request without a key, 100 with); keep each call short.
    let chunk = 20;
    try {
      while (queue.length && !cancelled.current) {
        const batch = queue.splice(0, chunk);
        const res = await fetch("/api/figi", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ jobs: batch }),
        });
        let json: FigiResponse | { error?: string };
        try {
          json = await res.json();
        } catch {
          json = { error: `HTTP ${res.status}` };
        }
        if (!res.ok || !("results" in json)) {
          if (res.status === 429 || res.status >= 500) {
            // Our own route was throttled or timed out: back off and try the batch again.
            queue.unshift(...batch);
            const wait = 5_000 * Math.min(4, 1 + st.retries);
            push({ retries: st.retries + 1, waitUntil: Date.now() + wait });
            await sleep(wait);
            push({ waitUntil: null });
            continue;
          }
          throw new Error(("error" in json && json.error) || `HTTP ${res.status}`);
        }
        const r = json as FigiResponse;
        if (r.keyUsed) chunk = 100;
        const next: ResultMap = { ...resultStore.get() };
        const retry: MappingJob[] = [];
        r.results.forEach((x: FigiResult, i) => {
          const job = batch[i];
          if (x.retryable) {
            const n = (attempts.get(x.key) ?? 0) + 1;
            attempts.set(x.key, n);
            if (n < MAX_JOB_ATTEMPTS) return void retry.push(job);
            next[x.key] = { ...x, retryable: false, message: "OpenFIGI kept rate-limiting this lookup. Run again later." };
            return;
          }
          next[x.key] = x;
        });
        resultStore.set(next);
        queue.unshift(...retry);
        push({
          done: total - queue.length,
          batches: st.batches + r.batches,
          retries: st.retries + r.retries + (retry.length ? 1 : 0),
          keyUsed: r.keyUsed,
          source: st.source && st.source !== r.source ? "mixed" : r.source,
          snapshotDate: r.snapshotDate ?? st.snapshotDate,
        });
        if (retry.length) {
          // 429 from OpenFIGI: wait as long as it asked, then resend just those jobs.
          const wait = Math.max(r.retryAfterMs ?? 0, 3_000);
          push({ waitUntil: Date.now() + wait });
          await sleep(wait);
          push({ waitUntil: null });
        }
      }
      push({ running: false, waitUntil: null });
      if (cancelled.current) toast("Run stopped", { description: `${st.done} of ${total} lookups done; run again to finish.` });
      else toast.success(`OpenFIGI ${st.source === "live" ? "live" : st.source} · ${total} lookup${total === 1 ? "" : "s"} done`, { description: `${st.batches} request${st.batches === 1 ? "" : "s"} · ${st.retries} retr${st.retries === 1 ? "y" : "ies"} · ${(st.elapsedMs / 1000).toFixed(1)}s${st.keyUsed ? " · API key" : ""}` });
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Request failed";
      push({ running: false, waitUntil: null, error: msg });
      toast.error("OpenFIGI run failed", { description: msg });
    }
  }, [run.running]);

  const cancelRun = useCallback(() => {
    cancelled.current = true;
  }, []);

  const loadRows = useCallback((incoming: SheetRow[], mode: "replace" | "append") => {
    const base = mode === "replace" ? [] : sheetStore.get();
    const room = MAX_ROWS - base.length;
    const take = incoming.slice(0, Math.max(0, room));
    if (take.length < incoming.length) toast.warning(`Only ${take.length} rows added: the sheet holds up to ${MAX_ROWS}.`);
    sheetStore.set([...base, ...take]);
    return take.length;
  }, []);
  const loadSample = useCallback(() => {
    sheetStore.set(sampleRows());
  }, []);
  const addRow = useCallback((patch?: Partial<SheetRow>) => {
    const r = blankRow(patch);
    if (sheetStore.get().length >= MAX_ROWS) {
      toast.error(`The sheet holds up to ${MAX_ROWS} rows`);
      return "";
    }
    sheetStore.set([...sheetStore.get(), r]);
    return r.id;
  }, []);
  const updateCell = useCallback((id: string, col: SheetCol, value: string) => {
    sheetStore.set(sheetStore.get().map((r) => (r.id === id ? { ...r, [col]: value } : r)));
  }, []);
  const deleteRow = useCallback((id: string) => {
    sheetStore.set(sheetStore.get().filter((r) => r.id !== id));
  }, []);
  const clearRows = useCallback(() => {
    sheetStore.set([]);
    resultStore.set({});
    setRun(IDLE);
  }, []);
  const addTicker = useCallback(
    async (raw: string) => {
      const row = shorthandRow(raw);
      const c = checkRow(row);
      if (!c.job) {
        toast.error(c.errors[0] ?? "Could not read that identifier");
        return false;
      }
      loadRows([row], "append");
      await runMapping();
      return true;
    },
    [loadRows, runMapping],
  );

  const gap = useMemo(() => analyse(rows, results), [rows, results]);
  const vendor = useMemo(() => vendorShare(gap), [gap]);
  const value = useMemo<Store>(() => {
    const lines = valueLines(inputs, vendor?.share ?? 1);
    // One evaluation feeds every screen: funding, zone, gauge and memo all share this 3-year basis.
    const ev = verdict(lines.walkAway, fee, sponsors, levers);
    // Max prepaid fee: surplus = (walk-away + pledges − 3-yr cost with the terms on Negotiate) × 3; the credit lever picks the formula.
    const prepay = prepaid({ p: passProb, walkAway: lines.walkAway, negotiatedCost: ev.verdict.effective, inputs, credited: levers.creditOn, evalFee: levers.evalFee, sponsors });
    return {
      screen,
      go,
      paletteOpen,
      setPaletteOpen,
      sourcesOpen,
      setSourcesOpen,
      theme,
      toggleTheme,
      rows,
      loadRows,
      loadSample,
      addRow,
      updateCell,
      deleteRow,
      clearRows,
      addTicker,
      results,
      run,
      runMapping,
      cancelRun,
      gap,
      vendor,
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
      passProb,
      setPassProb,
      prepay,
    };
  }, [screen, go, paletteOpen, sourcesOpen, theme, toggleTheme, rows, loadRows, loadSample, addRow, updateCell, deleteRow, clearRows, addTicker, results, run, runMapping, cancelRun, gap, vendor, preset, inputs, fee, sponsors, levers, passProb]);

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
