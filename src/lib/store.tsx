"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_BASKET } from "./basket";
import type { BasketItem, FigiResponse } from "./figi-types";
import { analyse, type GapSummary } from "./linkage";
import {
  DEFAULT_LEVERS,
  DEFAULT_SPONSORS,
  PRESETS,
  funding,
  threeYear,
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

interface Store {
  basket: BasketItem[];
  setBasket: (b: BasketItem[]) => void;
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

export function StoreProvider({ children }: { children: ReactNode }) {
  const [basket, setBasket] = useState<BasketItem[]>(DEFAULT_BASKET);
  const [figi, setFigi] = useState<FigiResponse | null>(null);
  const [figiLoading, setLoading] = useState(false);
  const [figiError, setError] = useState<string | null>(null);
  const [preset, setPreset] = useState<PresetName | "custom">("cautious");
  const [inputs, setInputs] = useState<ValueInputs>(PRESETS.cautious);
  const [fee, setFee] = useState(DEFAULT_FEE);
  const [sponsors, setSponsors] = useState<Sponsor[]>(DEFAULT_SPONSORS);
  const [levers, setLeverState] = useState<Levers>(DEFAULT_LEVERS);

  const runFigi = useCallback(
    async (b?: BasketItem[]) => {
      const list = b ?? basket;
      setLoading(true);
      setError(null);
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
        setFigi(json as FigiResponse);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Request failed");
      } finally {
        setLoading(false);
      }
    },
    [basket],
  );

  const value = useMemo<Store>(() => {
    const lines = valueLines(inputs);
    const fund = funding(fee, lines.walkAway, sponsors);
    return {
      basket,
      setBasket,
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
      fund,
      levers,
      setLevers: (l) => setLeverState((s) => ({ ...s, ...l })),
      three: threeYear(fee, levers),
      verdict: verdict(lines.walkAway, fee, fund, levers),
    };
  }, [basket, figi, figiLoading, figiError, runFigi, preset, inputs, fee, sponsors, levers]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error("useStore outside StoreProvider");
  return s;
}
