"use client";

import { useState } from "react";
import { Bar } from "react-chartjs-2";
import { C } from "./chart-setup";
import { parseUserIdentifier } from "@/lib/basket";
import type { GapSummary, UnderlyingLink } from "@/lib/linkage";
import { useStore } from "@/lib/store";
import { Card, Kpi, SectionHead } from "./ui";

const LINK_TEXT: Record<UnderlyingLink, { text: string; color: string }> = {
  yes: { text: "Yes", color: C.green },
  "name-only": { text: "No: name only", color: C.red },
  "no-field": { text: "No field", color: C.red },
  "n/a": { text: "n/a", color: "#94a3b8" },
};

export function gapConclusion(g: GapSummary): string {
  if (g.mapped === 0) return "Run the check to see what free identifiers already link.";
  const venue = `${g.venueLinked} of ${g.mapped} mapped instruments (${g.pctVenue.toFixed(0)}%) are already linked across venues by a free share-class or composite FIGI.`;
  const cross =
    g.needsLink === 0
      ? "None of the mapped instruments depends on another asset class."
      : `${g.crossLinked === 0 ? "None" : `Only ${g.crossLinked}`} of the ${g.needsLink} instruments that depend on another asset class (${g.pctCross.toFixed(0)}%) carry a machine-readable link to it` +
        (g.nameOnly ? `; ${g.nameOnly} are related only by name.` : ".");
  const call =
    g.needsLink === 0
      ? ""
      : g.pctCross < 50
        ? " The cross-asset links are the gap worth paying for; cross-venue matching is not."
        : " Free FIGI already covers most cross-asset links, so the paid gap is thin.";
  return `${venue} ${cross}${call}`;
}

export function GapTab() {
  const { basket, setBasket, figi, figiLoading, figiError, runFigi, gap } = useStore();
  const [text, setText] = useState("");
  const [addErr, setAddErr] = useState<string | null>(null);

  const add = async () => {
    const item = parseUserIdentifier(text);
    if (!item) return;
    if (basket.length >= 60) return setAddErr("Basket is capped at 60 instruments.");
    setAddErr(null);
    const next = [...basket, item];
    setBasket(next);
    setText("");
    if (figi) await runFigi(next);
  };
  const remove = (id: string) => setBasket(basket.filter((b) => b.id !== id));

  return (
    <div>
      <SectionHead label="Step 1 · Gap check" title="Is there a gap worth paying for?">
        Stage 0, at no cost: map a sample basket through the free OpenFIGI API. Whatever FIGI already links is not worth paying for. The value sits in what it
        cannot link.
      </SectionHead>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => runFigi()}
          disabled={figiLoading}
          className="rounded-md bg-navy px-4 py-2 text-sm font-bold text-white hover:bg-[#152b4a] disabled:opacity-60"
        >
          {figiLoading ? "Checking OpenFIGI…" : figi ? "Re-run OpenFIGI check" : "Run OpenFIGI check"}
        </button>
        <form
          className="flex flex-1 flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Add: ISIN, 'AAPL US', 'ESM7 Index', OCC option symbol"
            className="min-w-0 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm"
            maxLength={40}
          />
          <button type="submit" className="rounded-md border border-navy px-3 py-2 text-sm font-semibold text-navy hover:bg-panel">
            Add to basket
          </button>
        </form>
      </div>
      {addErr && <p className="mb-2 text-sm text-red">{addErr}</p>}
      {figiError && <p className="mb-3 rounded bg-[#f6e6e3] p-2 text-sm text-red">OpenFIGI check failed: {figiError}</p>}
      {figi && (
        <p className="mb-4 text-xs text-slate-600">
          {figi.source === "live" ? (
            <>
              <b className="text-green">Live</b> from the OpenFIGI v3 mapping API · {figi.batches} batch{figi.batches === 1 ? "" : "es"} ·{" "}
              {figi.retries} retr{figi.retries === 1 ? "y" : "ies"} · {(figi.elapsedMs / 1000).toFixed(1)}s · {figi.keyUsed ? "API key in use" : "no API key (public limits)"}
            </>
          ) : (
            <>
              <b className="text-amber">Snapshot pulled on {figi.snapshotDate}</b>: OpenFIGI was unavailable{figi.source === "mixed" ? " for some batches" : ""}, so stored results are shown.
            </>
          )}
        </p>
      )}

      {figi && (
        <div className="mb-5 grid gap-4 md:grid-cols-3">
          <Kpi label="Linked across venues (free)" value={`${gap.pctVenue.toFixed(0)}%`} color={C.green} sub={`${gap.venueLinked} of ${gap.mapped} mapped instruments`} />
          <Kpi label="Linked across asset classes (the gap)" value={`${gap.pctCross.toFixed(0)}%`} color={C.red} sub={`${gap.crossLinked} of ${gap.needsLink} ADRs, futures, options, convertibles`} />
          <Card>
            <div className="h-36">
              <Bar
                data={{
                  labels: ["Across venues", "Across asset classes"],
                  datasets: [{ data: [gap.pctVenue, gap.pctCross], backgroundColor: [C.green, C.red], borderRadius: 3, barThickness: 34 }],
                }}
                options={{
                  maintainAspectRatio: false,
                  plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${Number(c.raw).toFixed(0)}% linked` } } },
                  scales: { y: { min: 0, max: 100, ticks: { callback: (v) => `${v}%` }, grid: { color: C.grid } }, x: { grid: { display: false } } },
                }}
              />
            </div>
          </Card>
        </div>
      )}

      {figi && (
        <div className="mb-5 border-l-4 border-green bg-mint/50 p-3 text-sm text-navy">
          <b>What the data says: </b>
          {gapConclusion(gap)}
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full min-w-[860px] text-left text-xs">
          <thead>
            <tr className="bg-navy text-white">
              <th className="p-2">Instrument</th>
              <th className="p-2">Class</th>
              <th className="p-2">Venue</th>
              <th className="p-2">FIGI</th>
              <th className="p-2">Share-class FIGI</th>
              <th className="p-2">Security type</th>
              <th className="p-2">Linked across venues?</th>
              <th className="p-2">Linked to underlying?</th>
              <th className="p-2" />
            </tr>
          </thead>
          <tbody>
            {gap.rows.map(({ item, result, acrossVenues, toUnderlying, hint }) => {
              const p = result?.primary;
              const lk = LINK_TEXT[toUnderlying];
              return (
                <tr key={item.id} className="border-b border-slate-100 align-top odd:bg-white even:bg-panel/40">
                  <td className="p-2">
                    <div className="font-semibold text-navy">{item.label}</div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {item.idType}: {item.idValue.trim()}
                      {item.userAdded && <span className="ml-1 rounded bg-mint px-1 text-green">added</span>}
                    </div>
                  </td>
                  <td className="p-2">{item.assetClass}</td>
                  <td className="p-2 font-mono">{p ? `${p.exchCode}` : "–"}</td>
                  <td className="p-2 font-mono">{p?.figi ?? (result ? <span className="text-red">{result.message}</span> : "–")}</td>
                  <td className="p-2 font-mono">{p ? p.shareClassFIGI ?? <span className="text-slate-400">none</span> : "–"}</td>
                  <td className="p-2">{p ? `${p.securityType ?? ""}${p.securityType2 && p.securityType2 !== p.securityType ? ` · ${p.securityType2}` : ""}` : "–"}</td>
                  <td className="p-2">
                    {acrossVenues === null ? (
                      "–"
                    ) : (
                      <span style={{ color: acrossVenues ? C.green : C.red }} className="font-semibold">
                        {acrossVenues ? `Yes · ${result!.linkedVenues.length} venues` : "No · 1 venue"}
                      </span>
                    )}
                  </td>
                  <td className="p-2" title={hint}>
                    {result?.status === "ok" ? (
                      <>
                        <span className="font-semibold" style={{ color: lk.color }}>
                          {lk.text}
                        </span>
                        {hint && <div className="text-[10px] text-slate-500">{hint}</div>}
                      </>
                    ) : (
                      "–"
                    )}
                  </td>
                  <td className="p-2">
                    {item.userAdded && (
                      <button type="button" onClick={() => remove(item.id)} className="text-slate-400 hover:text-red" aria-label={`Remove ${item.label}`}>
                        ×
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Sample basket is illustrative; public identifiers only. &quot;Linked across venues&quot; = the listing&apos;s share-class FIGI (or composite FIGI for options) spans
        more than one venue. &quot;Linked to underlying&quot; = some FIGI on the instrument equals a FIGI on its underlying. FIGI v3 has no underlying field.
      </p>
    </div>
  );
}
