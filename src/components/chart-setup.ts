"use client";

import { BarElement, CategoryScale, Chart as ChartJS, Legend, LinearScale, Tooltip } from "chart.js";
import { useMemo } from "react";
import { useStore } from "@/lib/store";

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);
// Tweak, don't replace: Chart.js keeps its per-property interpolators on this object.
if (ChartJS.defaults.animation) {
  ChartJS.defaults.animation.duration = 450;
  ChartJS.defaults.animation.easing = "easeOutCubic";
}

export interface Tokens {
  text: string;
  muted: string;
  grid: string;
  surface: string;
  primary: string;
  buy: string;
  sponsor: string;
  amber: string;
  red: string;
  teal: string;
  mono: string;
  sans: string;
}

const read = (): Tokens => {
  const s = getComputedStyle(document.documentElement);
  const v = (k: string) => s.getPropertyValue(k).trim();
  return {
    text: v("--text"),
    muted: v("--muted"),
    grid: v("--border"),
    surface: v("--surface"),
    primary: v("--primary-text"),
    buy: v("--buy"),
    sponsor: v("--sponsor"),
    amber: v("--amber"),
    red: v("--red"),
    teal: v("--teal"),
    mono: "monospace",
    sans: "Inter, ui-sans-serif, system-ui, sans-serif",
  };
};

const FALLBACK: Tokens = { text: "#e5e9f0", muted: "#7e899a", grid: "#1d2430", surface: "#0e1219", primary: "#8db1e6", buy: "#38a37e", sponsor: "#4f80d0", amber: "#d49b45", red: "#d97662", teal: "#3d97b8", mono: "monospace", sans: "sans-serif" };

function applyDefaults(tk: Tokens) {
  ChartJS.defaults.color = tk.muted;
  ChartJS.defaults.font.family = tk.sans;
  ChartJS.defaults.font.size = 11;
}

/** Canvas can't read CSS variables, so resolve them whenever the theme changes. */
export function useChartTokens(): Tokens {
  const { theme } = useStore();
  return useMemo(() => {
    if (typeof document === "undefined") return FALLBACK;
    const tk = read();
    tk.sans = getComputedStyle(document.body).fontFamily || FALLBACK.sans;
    const probe = document.createElement("span");
    probe.className = "num";
    document.body.appendChild(probe);
    tk.mono = getComputedStyle(probe).fontFamily || "monospace";
    probe.remove();
    applyDefaults(tk);
    return tk;
    // theme is the trigger: tokens are read from CSS variables it switches
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
}

export function tooltipStyle(t: Tokens) {
  return {
    backgroundColor: t.surface,
    titleColor: t.text,
    bodyColor: t.text,
    borderColor: t.grid,
    borderWidth: 1,
    padding: 8,
    cornerRadius: 6,
    titleFont: { family: t.sans, weight: 600 as const },
    bodyFont: { family: t.mono },
    displayColors: true,
    boxWidth: 8,
    boxHeight: 8,
  };
}
