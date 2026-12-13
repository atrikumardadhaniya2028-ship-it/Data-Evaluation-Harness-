import { MAX_ROWS } from "./basket";
import { SHEET_COLUMNS, type FigiResult, type SheetRow } from "./figi-types";

// The user's instrument sheet and its OpenFIGI results, kept in this browser (localStorage)
// so they survive a reload. Read through useSyncExternalStore: the server renders empty.

function persisted<T>(key: string, empty: T, valid: (x: unknown) => T) {
  let cache: T | null = null;
  const listeners = new Set<() => void>();
  return {
    get(): T {
      if (cache !== null) return cache;
      try {
        cache = valid(JSON.parse(localStorage.getItem(key) ?? "null"));
      } catch {
        cache = empty;
      }
      return cache;
    },
    getServer: () => empty,
    subscribe(cb: () => void) {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    set(next: T) {
      cache = next;
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // Quota full: keep it in memory for this visit.
      }
      listeners.forEach((l) => l());
    },
  };
}

const NO_ROWS: SheetRow[] = [];
const isRow = (x: unknown): x is SheetRow =>
  !!x && typeof x === "object" && typeof (x as SheetRow).id === "string" && SHEET_COLUMNS.every((c) => typeof (x as SheetRow)[c] === "string");

export const sheetStore = persisted<SheetRow[]>("gauge-sheet-v2", NO_ROWS, (x) => (Array.isArray(x) ? x.filter(isRow).slice(0, MAX_ROWS) : NO_ROWS));

export type ResultMap = Record<string, FigiResult>;
const NO_RESULTS: ResultMap = {};
export const resultStore = persisted<ResultMap>("gauge-results-v2", NO_RESULTS, (x) =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as ResultMap) : NO_RESULTS,
);
