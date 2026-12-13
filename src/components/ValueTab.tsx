"use client";

import { Bar } from "react-chartjs-2";
import { C } from "./chart-setup";
import { VALUE_INPUTS, fmtK, fmtM, fmtUSD, tornado, type InputDef, type PresetName } from "@/lib/model";
import { useStore } from "@/lib/store";
import { Card, SectionHead, Segmented, Tag } from "./ui";

function Slider({ d }: { d: InputDef }) {
  const { inputs, setInput } = useStore();
  const v = inputs[d.key];
  const shown = d.unit.startsWith("$") ? fmtUSD(v) : `${v} ${d.unit}`;
  return (
    <div className="py-2">
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="text-slate-700">
          {d.label} <Tag kind={d.tag} note={d.note} />
        </span>
        <b className="tabular whitespace-nowrap text-navy">{shown}</b>
      </div>
      <input type="range" min={d.min} max={d.max} step={d.step} value={v} onChange={(e) => setInput(d.key, Number(e.target.value))} aria-label={d.label} />
    </div>
  );
}

export function ValueTab() {
  const { inputs, lines, preset, applyPreset } = useStore();

  const steps = [
    { label: "Cost avoided", v: lines.costAvoided },
    { label: "Research time", v: lines.researchTime },
    { label: "Fewer errors", v: lines.fewerErrors },
    { label: "Exchange fees", v: lines.exchangeFees },
    { label: "Integration", v: lines.integration },
  ];
  let run = 0;
  const floating = steps.map((s) => {
    const start = run;
    run += s.v;
    return [start, run] as [number, number];
  });
  const wfLabels = [...steps.map((s) => s.label), "Walk-away"];
  const wfData = [...floating, [0, lines.walkAway] as [number, number]];
  const wfColors = [...steps.map((s) => (s.v >= 0 ? C.green : C.red)), C.navy];

  const tor = tornado(inputs);
  const groups: { title: string; keys: string[] }[] = [
    { title: "Cost avoided", keys: ["engYears", "engCost"] },
    { title: "Research time saved", keys: ["daysSaved", "studies", "researchers", "researcherDay"] },
    { title: "Fewer data errors", keys: ["incidents", "incidentDays", "blendedDay"] },
    { title: "Added cost", keys: ["exchangeFees", "integrationYears"] },
  ];

  return (
    <div>
      <SectionHead label="Step 2 · Value" title="What would we pay, at most?">
        Walk-away price = hard value − new exchange fees − integration, set on cautious numbers. Upside from new signals is described, never counted.
      </SectionHead>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Segmented<PresetName>
          value={preset}
          onChange={applyPreset}
          options={[
            { value: "cautious", label: "Cautious" },
            { value: "base", label: "Base" },
            { value: "optimistic", label: "Optimistic" },
          ]}
        />
        <span className="text-xs text-slate-500">
          {preset === "custom" ? "Custom inputs" : preset === "cautious" ? "Cautious = the case response's low-case numbers" : "Illustrative preset"} <Tag kind="A" note="Base and optimistic presets are illustrative scalings of the assumption inputs." />
        </span>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <Card>
          {groups.map((g) => (
            <div key={g.title} className="mb-2">
              <div className="label mt-1">{g.title}</div>
              {VALUE_INPUTS.filter((d) => g.keys.includes(d.key)).map((d) => (
                <Slider key={d.key} d={d} />
              ))}
            </div>
          ))}
        </Card>

        <div className="flex flex-col gap-5">
          <Card className="bg-panel">
            <div className="label">Walk-away price</div>
            <div className="tabular text-5xl font-bold text-navy">
              {fmtM(lines.walkAway)}
              <span className="text-xl font-normal text-slate-500"> / yr</span>
            </div>
            <div className="tabular mt-1 text-xs text-slate-600">
              Hard value {fmtM(lines.hardValue)} − exchange fees {fmtK(-lines.exchangeFees)} − integration {fmtK(-lines.integration)}
            </div>
          </Card>

          <Card>
            <div className="mb-2 text-sm font-bold text-navy">Value waterfall</div>
            <div className="h-64">
              <Bar
                data={{ labels: wfLabels, datasets: [{ data: wfData, backgroundColor: wfColors, borderRadius: 2 }] }}
                options={{
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
                    tooltip: {
                      callbacks: {
                        label: (c) => {
                          const [a, b] = c.raw as [number, number];
                          return c.dataIndex === wfData.length - 1 ? fmtM(b) : `${b - a >= 0 ? "+" : ""}${fmtM(b - a)}`;
                        },
                      },
                    },
                  },
                  scales: {
                    y: { ticks: { callback: (v) => fmtM(Number(v), 1) }, grid: { color: C.grid } },
                    x: { grid: { display: false } },
                  },
                }}
              />
            </div>
          </Card>

          <Card>
            <div className="mb-1 text-sm font-bold text-navy">What moves the walk-away most? (±25% on each input)</div>
            <div className="h-80">
              <Bar
                data={{
                  labels: tor.map((t) => t.label),
                  datasets: [
                    { label: "−/+ 25% (down)", data: tor.map((t) => t.low), backgroundColor: C.red, borderRadius: 2 },
                    { label: "−/+ 25% (up)", data: tor.map((t) => t.high), backgroundColor: C.green, borderRadius: 2 },
                  ],
                }}
                options={{
                  indexAxis: "y",
                  maintainAspectRatio: false,
                  plugins: {
                    legend: { display: false },
                    tooltip: { callbacks: { label: (c) => `${Number(c.raw) >= 0 ? "+" : ""}${fmtK(Number(c.raw))} vs ${fmtM(lines.walkAway)}` } },
                  },
                  scales: {
                    x: { stacked: true, ticks: { callback: (v) => fmtK(Number(v)) }, grid: { color: C.grid } },
                    y: { stacked: true, grid: { display: false }, ticks: { autoSkip: false, font: { size: 10 } } },
                  },
                }}
              />
            </div>
            <p className="mt-1 text-[11px] text-slate-500">Bars show the change in walk-away price when each input alone moves 25% down or up. Sorted by swing.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
