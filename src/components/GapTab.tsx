"use client";

import { Play, Plus, RotateCw, X } from "lucide-react";
import { useMemo, useState } from "react";
import type { AssetClass } from "@/lib/figi-types";
import type { GapRow, GapSummary, UnderlyingLink } from "@/lib/linkage";
import { useStore } from "@/lib/store";
import { NextStep, ScreenHeader } from "./screen";
import { Button, Card, Num, Pill, Segmented, Skeleton } from "./ui";

export function gapConclusion(g: GapSummary): string {
  if (g.mapped === 0) return "Run the check to see what free identifiers already link.";
  const venue = `${g.venueLinked} of ${g.mapped} mapped instruments (${g.pctVenue.toFixed(0)}%) are already linked across venues by a free share-class or composite FIGI.`;
  const cross =
    g.needsLink === 0
      ? "None of the mapped instruments depends on another asset class."
      : `${g.crossLinked === 0 ? "None" : `Only ${g.crossLinked}`} of the ${g.needsLink} instruments that depend on another asset class (${g.pctCross.toFixed(0)}%) carry a machine-readable link to it` +
        (g.nameOnly ? `; ${g.nameOnly} are related only by name.` : ".");
  const call = g.needsLink === 0 ? "" : g.pctCross < 50 ? " The cross-asset links are the gap worth paying for; cross-venue matching is not." : " Free FIGI already covers most cross-asset links, so the paid gap is thin.";
  return `${venue} ${cross}${call}`;
}

const LINK: Record<UnderlyingLink, { label: string; tone: "buy" | "red" | "muted" }> = {
  yes: { label: "Linked", tone: "buy" },
  "name-only": { label: "Name only", tone: "red" },
  "no-field": { label: "No field", tone: "red" },
  "n/a": { label: "n/a", tone: "muted" },
};

const CLASS_ORDER: AssetClass[] = ["Equity", "ADR", "ETF", "Listed option", "Index future", "Convertible"];

type Filter = "all" | "free" | "gap";

function Bar({ pct, tone }: { pct: number; tone: "buy" | "red" }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
      <div className={`h-full rounded-full transition-all duration-700 ${tone === "buy" ? "bg-buy" : "bg-red"}`} style={{ width: `${Math.max(pct, pct > 0 ? 2 : 0)}%` }} />
    </div>
  );
}

export function GapTab() {
  const { figi, figiLoading, runFigi, gap, addTicker, removeTicker } = useStore();
  const [text, setText] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const rows = useMemo(() => {
    const r = gap.rows;
    if (filter === "free") return r.filter((x) => x.acrossVenues);
    if (filter === "gap") return r.filter((x) => x.toUnderlying === "name-only" || x.toUnderlying === "no-field");
    return r;
  }, [gap.rows, filter]);

  const byClass = useMemo(
    () =>
      CLASS_ORDER.map((c) => {
        const rs = gap.rows.filter((r) => r.item.assetClass === c && r.result?.status === "ok");
        return { c, n: rs.length, venue: rs.filter((r) => r.acrossVenues).length };
      }).filter((x) => x.n > 0),
    [gap.rows],
  );

  const answer = !figi
    ? "Run the free OpenFIGI check on a sample basket. Stage 0 costs nothing."
    : gap.needsLink === 0
      ? "No instrument in the basket depends on another asset class."
      : gap.pctCross < 50
        ? `Yes. ${gap.crossLinked === 0 ? "None" : gap.crossLinked} of ${gap.needsLink} cross-asset links exist in free FIGI, while ${gap.pctVenue.toFixed(0)}% of cross-venue matching is already free.`
        : `Thin. Free FIGI already links ${gap.pctCross.toFixed(0)}% of cross-asset relationships.`;

  const counts = {
    all: gap.rows.length,
    free: gap.rows.filter((x) => x.acrossVenues).length,
    gap: gap.rows.filter((x) => x.toUnderlying === "name-only" || x.toUnderlying === "no-field").length,
  };

  return (
    <div>
      <ScreenHeader
        id="gap"
        tone={!figi ? "muted" : gap.pctCross < 50 ? "buy" : "amber"}
        answer={answer}
        actions={
          <Button onClick={() => runFigi()} disabled={figiLoading}>
            {figi ? <RotateCw size={14} className={figiLoading ? "animate-spin" : ""} /> : <Play size={14} />}
            {figiLoading ? "Mapping…" : figi ? "Re-run check" : "Run OpenFIGI check"}
          </Button>
        }
      />

      <div className="grid gap-3 md:grid-cols-3">
        <Card className="flex flex-col gap-2">
          <span className="eyebrow">Linked across venues · free</span>
          {figi ? <Num value={gap.pctVenue} format={(x) => `${x.toFixed(0)}%`} className="text-[28px] font-semibold leading-none text-buy" /> : <Skeleton className="h-7 w-20" />}
          <Bar pct={figi ? gap.pctVenue : 0} tone="buy" />
          <span className="num text-[11px] text-muted">{figi ? `${gap.venueLinked} of ${gap.mapped} instruments share a FIGI across venues` : "—"}</span>
        </Card>
        <Card className="flex flex-col gap-2">
          <span className="eyebrow">Linked across asset classes · the gap</span>
          {figi ? <Num value={gap.pctCross} format={(x) => `${x.toFixed(0)}%`} className="text-[28px] font-semibold leading-none text-red" /> : <Skeleton className="h-7 w-20" />}
          <Bar pct={figi ? gap.pctCross : 0} tone="red" />
          <span className="num text-[11px] text-muted">{figi ? `${gap.crossLinked} of ${gap.needsLink} ADRs, futures, options, convertibles` : "—"}</span>
        </Card>
        <Card className="flex flex-col gap-2">
          <span className="eyebrow">Venue linkage by class</span>
          <div className="flex flex-col gap-1.5">
            {figi
              ? byClass.map((b) => (
                  <div key={b.c} className="grid grid-cols-[92px_1fr_40px] items-center gap-2 text-[11px]">
                    <span className="truncate text-fg-2">{b.c}</span>
                    <Bar pct={(100 * b.venue) / b.n} tone={b.venue / b.n >= 0.5 ? "buy" : "red"} />
                    <span className="num text-right text-muted">
                      {b.venue}/{b.n}
                    </span>
                  </div>
                ))
              : Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-3 w-full" />)}
          </div>
        </Card>
      </div>

      {figi && (
        <div className="mt-3 rounded-xl border border-line bg-surface-2/60 px-4 py-3 text-[13px] leading-relaxed text-fg-2">
          <span className="font-medium text-fg">What the data says · </span>
          {gapConclusion(gap)}
          {figi.source !== "live" && <span className="ml-1 text-amber">Snapshot pulled on {figi.snapshotDate}.</span>}
        </div>
      )}

      <Card pad={false} className="mt-5 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line px-4 py-3">
          <div className="mr-auto">
            <div className="text-[13px] font-semibold">Sample basket</div>
            <div className="text-[11px] text-muted">Illustrative · public identifiers only</div>
          </div>
          <Segmented<Filter>
            size="sm"
            value={filter}
            onChange={setFilter}
            options={[
              { value: "all", label: <>All <span className="num text-faint">{counts.all}</span></> },
              { value: "free", label: <>Free links <span className="num text-faint">{figi ? counts.free : "–"}</span></> },
              { value: "gap", label: <>Gap <span className="num text-faint">{figi ? counts.gap : "–"}</span></> },
            ]}
          />
          <form
            className="flex items-center gap-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await addTicker(text)) setText("");
            }}
          >
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="ISIN, AAPL US, ESM7 Index…"
              maxLength={40}
              className="num h-7 w-44 rounded-md border border-line bg-surface-2 px-2 text-xs text-fg outline-none placeholder:font-sans placeholder:text-faint focus:border-line-strong"
              aria-label="Add an identifier to the basket"
            />
            <Button size="sm" variant="outline" type="submit" disabled={!text.trim()}>
              <Plus size={13} /> Add
            </Button>
          </form>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-[12px]">
            <thead>
              <tr className="border-b border-line text-[10.5px] uppercase tracking-wider text-faint">
                <th className="px-4 py-2 font-medium">Instrument</th>
                <th className="px-2 py-2 font-medium">Class</th>
                <th className="px-2 py-2 font-medium">Venue</th>
                <th className="px-2 py-2 font-medium">FIGI</th>
                <th className="px-2 py-2 font-medium">Share-class FIGI</th>
                <th className="px-2 py-2 font-medium">Security type</th>
                <th className="px-2 py-2 text-right font-medium">Venues</th>
                <th className="px-2 py-2 font-medium">Across venues</th>
                <th className="px-2 py-2 font-medium">To underlying</th>
                <th className="w-8" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <Row key={r.item.id} r={r} loading={figiLoading && !r.result} onRemove={() => removeTicker(r.item.id)} />
              ))}
            </tbody>
          </table>
        </div>
        <div className="border-t border-line px-4 py-2 text-[11px] text-muted">
          Across venues = the listing&apos;s share-class (or composite) FIGI spans more than one venue. To underlying = some FIGI on the instrument equals one on its underlying. FIGI v3 has no
          underlying field.
        </div>
      </Card>

      <NextStep from="gap" />
    </div>
  );
}

function Row({ r, loading, onRemove }: { r: GapRow; loading: boolean; onRemove: () => void }) {
  const p = r.result?.primary;
  const lk = LINK[r.toUnderlying];
  const sk = <Skeleton className="h-3 w-20" />;
  const dash = <span className="text-faint">—</span>;
  return (
    <tr className="group border-b border-line/70 last:border-0 hover:bg-surface-2/60">
      <td className="px-4 py-2">
        <div className="font-medium text-fg">{r.item.label}</div>
        <div className="num text-[10.5px] text-faint">
          {r.item.idType} {r.item.idValue.trim()}
          {r.item.userAdded && <span className="ml-1.5 rounded bg-primary/30 px-1 font-sans text-primary-text">added</span>}
        </div>
      </td>
      <td className="px-2 py-2 text-fg-2">{r.item.assetClass}</td>
      <td className="num px-2 py-2 text-fg-2">{loading ? sk : p?.exchCode?.split(" ")[0] ?? dash}</td>
      <td className="num px-2 py-2 text-fg">{loading ? sk : p?.figi ?? (r.result ? <span className="font-sans text-red">{r.result.message}</span> : dash)}</td>
      <td className="num px-2 py-2 text-fg-2">{loading ? sk : p ? p.shareClassFIGI ?? <span className="text-faint">none</span> : dash}</td>
      <td className="px-2 py-2 text-fg-2">{loading ? sk : p ? p.securityType2 && p.securityType2 !== p.securityType ? `${p.securityType} · ${p.securityType2}` : p.securityType : dash}</td>
      <td className="num px-2 py-2 text-right text-fg">{loading ? sk : r.result?.status === "ok" ? r.result.linkedVenues.length : dash}</td>
      <td className="px-2 py-2">{loading ? sk : r.acrossVenues === null ? dash : r.acrossVenues ? <Pill tone="buy">Linked</Pill> : <Pill tone="red">1 venue</Pill>}</td>
      <td className="px-2 py-2" title={r.hint}>
        {loading ? sk : r.result?.status === "ok" ? <Pill tone={lk.tone}>{lk.label}</Pill> : dash}
      </td>
      <td className="pr-3">
        {r.item.userAdded && (
          <button type="button" onClick={onRemove} className="rounded p-1 text-faint opacity-0 hover:bg-surface-3 hover:text-red group-hover:opacity-100" aria-label={`Remove ${r.item.label}`}>
            <X size={13} />
          </button>
        )}
      </td>
    </tr>
  );
}
