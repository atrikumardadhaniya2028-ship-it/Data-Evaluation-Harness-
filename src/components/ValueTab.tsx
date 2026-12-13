"use client";

import { ChevronDown, Link2 } from "lucide-react";
import { useState } from "react";
import { Bar } from "react-chartjs-2";
import { tooltipStyle, useChartTokens } from "./chart-setup";
import { PRESETS, VALUE_INPUTS, fmtK, fmtM, fmtUSD, tornado, valueLines, type InputDef, type PresetName, type ValueInputs } from "@/lib/model";
import { useStore } from "@/lib/store";
import { NextStep, ScreenHeader } from "./screen";
import { PrepaidCard } from "./PrepaidCard";
import { Card, CardHead, Delta, Kpi, Segmented, Slider, Tag } from "./ui";

const GROUPS: { id: string; title: string; keys: (keyof ValueInputs)[]; line: (l: ReturnType<typeof valueLines>) => number }[] = [
  { id: "build", title: "Cost avoided", keys: ["engYears", "engCost"], line: (l) => l.costAvoided },
  { id: "research", title: "Research time saved", keys: ["daysSaved", "studies", "researchers", "researcherDay"], line: (l) => l.researchTime },
  { id: "errors", title: "Fewer data errors", keys: ["incidents", "incidentDays", "blendedDay"], line: (l) => l.fewerErrors },
  { id: "cost", title: "Added cost", keys: ["exchangeFees", "integrationYears"], line: (l) => l.exchangeFees + l.integration },
];

function InputRow({ d }: { d: InputDef }) {
  const { inputs, setInput } = useStore();
  const v = inputs[d.key];
  return (
    <div className="py-1.5">
      <div className="mb-1 flex items-center justify-between gap-2 text-[12px]">
        <span className="flex items-center gap-1.5 text-fg-2">
          {d.label} <Tag kind={d.tag} note={d.note} />
        </span>
        <span className="num text-fg">{d.unit.startsWith("$") ? fmtUSD(v) : `${v} ${d.unit === "#" ? "" : d.unit}`}</span>
      </div>
      <Slider value={v} min={d.min} max={d.max} step={d.step} onChange={(x) => setInput(d.key, x)} label={d.label} />
    </div>
  );
}

export function ValueTab() {
  const { inputs, lines, preset, applyPreset, vendor, go } = useStore();
  const share = vendor?.share ?? 1;
  const t = useChartTokens();
  const [open, setOpen] = useState<string>("build");

  const cautious = valueLines(PRESETS.cautious, share).walkAway;
  const presetPath = (["cautious", "base", "optimistic"] as PresetName[]).map((p) => valueLines(PRESETS[p], share).walkAway);
  const fullBuild = valueLines(inputs).walkAway;

  // Waterfall: floating bars
  const steps = [
    { label: "Cost avoided", v: lines.costAvoided },
    { label: "Research time", v: lines.researchTime },
    { label: "Fewer errors", v: lines.fewerErrors },
    { label: "Exchange fees", v: lines.exchangeFees },
    { label: "Integration", v: lines.integration },
  ];
  let run = 0;
  const floating = steps.map((s) => {
    const a = run;
    run += s.v;
    return [a, run] as [number, number];
  });
  const wfData = [...floating, [0, lines.walkAway] as [number, number]];
  const wfColors = [...steps.map((s) => (s.v >= 0 ? t.buy : t.red)), t.primary];

  const tor = tornado(inputs, 0.25, share).slice(0, 7);
  const added = lines.exchangeFees + lines.integration;

  return (
    <div>
      <ScreenHeader
        id="value"
        tone={lines.walkAway > 0 ? "buy" : "red"}
        answer={
          <>
            At most <b className="num font-semibold text-fg">{fmtM(lines.walkAway)}</b> a year on {preset === "custom" ? "custom" : preset} numbers
            {vendor ? <>, counting only the {(share * 100).toFixed(0)}% of links your Gap check says free OpenFIGI can&apos;t supply</> : ""}: hard value minus new exchange fees and integration. Upside from new
            signals is described, never counted.
          </>
        }
        actions={
          <Segmented<PresetName>
            value={preset}
            onChange={applyPreset}
            options={[
              { value: "cautious", label: "Cautious" },
              { value: "base", label: "Base" },
              { value: "optimistic", label: "Optimistic" },
            ]}
          />
        }
      />

      <Card className="mb-5 flex flex-wrap items-center gap-x-6 gap-y-2">
        <div className="flex min-w-0 flex-1 items-start gap-2.5">
          <Link2 size={16} className="mt-0.5 shrink-0 text-primary-text" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-[13px] font-semibold text-fg">
              Linked to your Gap check <Tag kind="D" note="Derived from the live OpenFIGI results on step 1." />
            </div>
            <div className="text-[12px] text-fg-2">
              {vendor ? (
                <>
                  {vendor.basis} Cost avoided, research time and fewer errors count only that share; the inputs below describe building all of it in-house.
                </>
              ) : (
                <>
                  Gap check not run yet, so the full in-house build is counted.{" "}
                  <button type="button" onClick={() => go("gap")} className="font-medium text-primary-text hover:underline">
                    Run it on step 1
                  </button>{" "}
                  to count only the links free OpenFIGI can&apos;t supply.
                </>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] uppercase tracking-wider text-faint">Vendor share</span>
            <span className="num text-[18px] font-semibold text-fg">{vendor ? `${(share * 100).toFixed(0)}%` : "100%"}</span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] uppercase tracking-wider text-faint">Full build</span>
            <span className="num text-[18px] font-semibold text-muted">{fmtM(fullBuild)}</span>
          </div>
          <div className="flex flex-col leading-tight">
            <span className="text-[10px] uppercase tracking-wider text-faint">Walk-away</span>
            <span className="num text-[18px] font-semibold text-fg">{fmtM(lines.walkAway)}</span>
          </div>
        </div>
      </Card>

      <PrepaidCard />

      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        {/* Inputs */}
        <Card pad={false} className="h-fit overflow-hidden lg:sticky lg:top-[120px]">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <div>
              <div className="text-[13px] font-semibold">Inputs</div>
              <div className="text-[11px] text-muted">{preset === "custom" ? "Custom" : `${preset[0].toUpperCase()}${preset.slice(1)} preset`} · hover a tag for its source</div>
            </div>
          </div>
          {GROUPS.map((g) => {
            const isOpen = open === g.id;
            const val = g.line(lines);
            return (
              <div key={g.id} className="border-b border-line last:border-0">
                <button type="button" onClick={() => setOpen(isOpen ? "" : g.id)} className="flex w-full items-center gap-2 px-4 py-2.5 text-left hover:bg-surface-2/60" aria-expanded={isOpen}>
                  <ChevronDown size={14} className={`text-muted transition-transform ${isOpen ? "" : "-rotate-90"}`} />
                  <span className="flex-1 text-[13px] text-fg">{g.title}</span>
                  <span className={`num text-[12px] ${val >= 0 ? "text-buy" : "text-red"}`}>
                    {val >= 0 ? "+" : ""}
                    {fmtK(val)}
                  </span>
                </button>
                {isOpen && (
                  <div className="px-4 pb-3">
                    {VALUE_INPUTS.filter((d) => g.keys.includes(d.key)).map((d) => (
                      <InputRow key={d.key} d={d} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </Card>

        {/* Outputs */}
        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Kpi
              label="Walk-away price"
              value={lines.walkAway}
              format={(x) => fmtM(x)}
              tone="primary"
              spark={{ data: presetPath, tone: "var(--primary-text)" }}
              delta={<Delta value={lines.walkAway - cautious} format={(x) => fmtM(x)} goodWhen="none" suffix="vs cautious" />}
              tag={<span className="num text-[10px] text-faint">/ yr</span>}
            />
            <Kpi label="Hard value" value={lines.hardValue} format={(x) => fmtM(x)} tone="buy" foot="cost avoided + time + errors" />
            <Kpi label="Added cost" value={-added} format={(x) => fmtM(x)} tone="red" foot="exchange fees + integration" />
          </div>

          <Card>
            <CardHead title="How the walk-away builds up" hint="Green adds value, red is cost; the navy bar is what we'd pay at most." />
            <div className="h-60">
              <Bar
                key={t.text}
                data={{ labels: [...steps.map((s) => s.label), "Walk-away"], datasets: [{ data: wfData, backgroundColor: wfColors, borderRadius: 3, borderSkipped: false, maxBarThickness: 56 }] }}
                options={{
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
                    tooltip: {
                      ...tooltipStyle(t),
                      displayColors: false,
                      callbacks: {
                        label: (c) => {
                          const [a, b] = c.raw as [number, number];
                          return c.dataIndex === wfData.length - 1 ? fmtM(b) : `${b - a >= 0 ? "+" : "−"}${fmtM(Math.abs(b - a))}`;
                        },
                      },
                    },
                  },
                  scales: {
                    y: { border: { display: false }, ticks: { callback: (v) => fmtM(Number(v), 1), font: { family: t.mono, size: 10 } }, grid: { color: t.grid } },
                    x: { border: { display: false }, grid: { display: false }, ticks: { font: { size: 11 } } },
                  },
                }}
              />
            </div>
          </Card>

          <Card>
            <CardHead title="What moves it most" hint="Change in walk-away when each input alone moves ±25%. Biggest swing first." />
            <div className="h-64">
              <Bar
                key={t.text}
                data={{
                  labels: tor.map((x) => x.label),
                  datasets: [
                    { label: "−25%/+25% (down)", data: tor.map((x) => x.low), backgroundColor: t.red, borderRadius: 2, borderSkipped: false },
                    { label: "−25%/+25% (up)", data: tor.map((x) => x.high), backgroundColor: t.buy, borderRadius: 2, borderSkipped: false },
                  ],
                }}
                options={{
                  indexAxis: "y",
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
                    tooltip: { ...tooltipStyle(t), callbacks: { label: (c) => `${Number(c.raw) >= 0 ? "+" : "−"}${fmtK(Math.abs(Number(c.raw)))}` } },
                  },
                  scales: {
                    x: { stacked: true, border: { display: false }, ticks: { callback: (v) => fmtK(Number(v)), font: { family: t.mono, size: 10 } }, grid: { color: t.grid } },
                    y: { stacked: true, border: { display: false }, grid: { display: false }, ticks: { autoSkip: false, font: { size: 11 } } },
                  },
                }}
              />
            </div>
          </Card>
        </div>
      </div>

      <NextStep from="value" />
    </div>
  );
}
