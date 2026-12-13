"use client";

import { useMemo } from "react";
import { Link2, Printer } from "lucide-react";
import { toast } from "sonner";
import { buildBrief, type Tone } from "@/lib/brief";
import { MARKET_RENEWAL, ZONE_META, fmtK, fmtM, valueLines, type Zone } from "@/lib/model";
import { useStore } from "@/lib/store";
import { ScreenHeader } from "./screen";
import { AssumptionsLedger, SourcesTable } from "./SourcesDrawer";
import { Button, LogoMark } from "./ui";

const ZONE_COLOR: Record<Zone, string> = { green: "var(--buy)", blue: "var(--sponsor)", amber: "var(--amber)", red: "var(--red)" };
const TONE_COLOR: Record<Tone, string> = { good: "var(--buy)", warn: "var(--amber)", bad: "var(--red)", neutral: "var(--primary)" };
const PROOF_ROWS = 12;

function H2({ n, title, lede, newPage }: { n: string; title: string; lede?: string; newPage?: boolean }) {
  return (
    <div className={`keep keep-next mb-2 mt-5 border-b border-line-strong pb-1 ${newPage ? "print-new-page" : ""}`}>
      <div className="flex items-baseline gap-2">
        <span className="num text-[11px] font-semibold text-[var(--primary)]">{n}</span>
        <h2 className="text-[14px] font-semibold tracking-tight text-fg">{title}</h2>
      </div>
      {lede && <p className="mt-0.5 text-[10.5px] text-muted">{lede}</p>}
    </div>
  );
}

function Stat({ k, v, sub, color }: { k: string; v: string; sub?: string; color?: string }) {
  return (
    <div className="rounded-md border border-line px-2.5 py-1.5">
      <div className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-muted">{k}</div>
      <div className="num text-[15px] font-semibold" style={{ color: color ?? "var(--text)" }}>
        {v}
      </div>
      {sub && <div className="text-[9px] text-muted">{sub}</div>}
    </div>
  );
}

function Table({ head, rows, widths, align }: { head: string[]; rows: React.ReactNode[][]; widths?: string[]; align?: ("l" | "r")[] }) {
  return (
    <table className="w-full border-collapse text-left text-[10.5px]">
      {widths && (
        <colgroup>
          {widths.map((w, i) => (
            <col key={i} style={{ width: w }} />
          ))}
        </colgroup>
      )}
      <thead>
        <tr className="border-b border-line-strong text-[8.5px] uppercase tracking-wider text-muted">
          {head.map((h, i) => (
            <th key={i} className={`py-1 pr-2 font-semibold ${align?.[i] === "r" ? "text-right" : ""}`}>
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i} className="keep border-b border-line align-top">
            {r.map((c, j) => (
              <td key={j} className={`py-1 pr-2 ${align?.[j] === "r" ? "num text-right" : ""}`}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Horizontal bar: one value against a shared max. */
function Bar({ label, value, max, color, note }: { label: string; value: number; max: number; color: string; note?: string }) {
  const w = max > 0 ? Math.max(0, Math.min(100, (Math.abs(value) / max) * 100)) : 0;
  return (
    <div className="grid grid-cols-[150px_1fr_72px] items-center gap-2 py-[3px] text-[10px]">
      <span className="text-fg-2">{label}</span>
      <div className="h-[9px] rounded-sm bg-surface-2">
        <div className="h-full rounded-sm" style={{ width: `${w}%`, background: color }} />
      </div>
      <span className="num text-right text-fg">
        {fmtM(value)}
        {note && <span className="text-muted"> {note}</span>}
      </span>
    </div>
  );
}

function Pri({ p }: { p: string }) {
  const c = p === "Now" ? "var(--red)" : p === "Before signing" ? "var(--amber)" : p === "Next" ? "var(--primary)" : "var(--buy)";
  return (
    <span className="whitespace-nowrap rounded px-1.5 py-[1px] text-[8.5px] font-semibold uppercase tracking-wider text-white" style={{ background: c }}>
      {p}
    </span>
  );
}

export function MemoTab() {
  const s = useStore();
  const { verdict: v, lines, fee, fund, sponsors, levers: l, three, gap, run, preset, vendor, inputs, prepay } = s;
  const b = useMemo(
    () => buildBrief({ gap, vendor, inputs, lines, fee, sponsors, levers: l, verdict: v, fund, three, prepay }),
    [gap, vendor, inputs, lines, fee, sponsors, l, v, fund, three, prepay],
  );
  const z = ZONE_META[v.zone];
  const zc = ZONE_COLOR[v.zone];
  const today = new Date().toISOString().slice(0, 10);
  const dataNote = !gap.hasResults ? "Gap check not run" : run.source === "snapshot" ? `OpenFIGI snapshot ${run.snapshotDate ?? ""}` : "OpenFIGI live";
  const gross = valueLines(inputs).hardValue; // in-house build value before the free share is removed
  const barMax = Math.max(gross, v.baseline, v.effective, fee, 1);
  const leversOnNames = b.levers.filter((x) => l[x.key]).map((x) => x.name);

  return (
    <div>
      <div className="no-print">
        <ScreenHeader
          id="memo"
          tone={v.zone === "green" ? "buy" : v.zone === "blue" ? "sponsor" : v.zone}
          answer={<>A decision brief built live from every step: what we found, what it means, what to do and in what order. Print it or save it as PDF for the steering group.</>}
          actions={
            <>
              <Button
                variant="outline"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`${location.origin}${location.pathname}#memo`);
                    toast.success("Link copied");
                  } catch {
                    toast.error("Couldn't copy the link");
                  }
                }}
              >
                <Link2 size={14} /> Copy link
              </Button>
              <Button onClick={() => window.print()}>
                <Printer size={14} /> Download as PDF
              </Button>
            </>
          }
        />
      </div>

      <article className="paper memo mx-auto max-w-[860px] rounded-xl bg-surface p-10 text-[11px] leading-[1.45] text-fg shadow-[0_10px_40px_-12px_rgb(0_0_0/0.5)] ring-1 ring-line">
        {/* ---------- Cover ---------- */}
        <header className="flex items-start justify-between gap-6 border-b-2 border-[var(--primary)] pb-3">
          <div>
            <div className="flex items-center gap-2">
              <LogoMark size={18} />
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.16em] text-muted">Gauge · decision brief · market-data purchase</span>
            </div>
            <h1 className="mt-2 max-w-[560px] text-[18px] font-semibold leading-tight tracking-tight text-[var(--primary)]">{b.headline}</h1>
            <div className="num mt-1 text-[9.5px] text-muted">
              Prepared {today} · {dataNote} · value on {preset} numbers · prototype by Atrikumar Dadhaniya
            </div>
          </div>
          <div className="shrink-0 rounded-md px-4 py-2.5 text-center text-white" style={{ background: zc }}>
            <div className="text-[8.5px] font-semibold uppercase tracking-widest opacity-90">Verdict</div>
            <div className="text-[15px] font-semibold">{z.label}</div>
            {v.zone === "amber" && <div className="text-[9px] opacity-90">→ {ZONE_META[v.allLeversZone].label} with terms</div>}
          </div>
        </header>

        <div className="keep mt-3 rounded-md border-l-4 bg-surface-2 px-3 py-2 text-[11.5px] font-medium" style={{ borderColor: zc }}>
          {b.ask}
        </div>

        <div className="keep mt-3 grid grid-cols-6 gap-2">
          <Stat k="Walk-away value" v={fmtM(lines.walkAway)} sub="per year, most we'd pay" />
          <Stat k="Quoted fee" v={fmtM(fee)} sub="per year, year 1" />
          <Stat k="True 3-yr cost" v={fmtM(v.baseline)} sub="avg / yr, no terms" color={v.baseline > v.ceiling ? "var(--red)" : undefined} />
          <Stat k="With current terms" v={fmtM(v.effective)} sub={`${v.leversOn} of 5 terms on`} color={zc} />
          <Stat k="Prepay ≤" v={fmtM(prepay.max)} sub={prepay.max > 0 ? (prepay.credited ? "credited to year 1" : "not credited") : "no central prepay"} />
          <Stat k="Links native" v={gap.declared ? `${gap.native} / ${gap.declared}` : "—"} sub={gap.hasResults ? `${gap.pctVenue.toFixed(0)}% venue-linked free` : "not run"} />
        </div>

        {/* ---------- Executive summary ---------- */}
        <H2 n="00" title="Executive summary" />
        <ol className="keep list-decimal space-y-0.5 pl-4 text-[11px] text-fg">
          {b.summary.map((p, i) => (
            <li key={i}>{p}</li>
          ))}
        </ol>

        {/* ---------- Insights ---------- */}
        <H2 n="01" title="What the data tells us" lede="Each finding comes from the live Gap check or the model; each 'so what' is the consequence for the deal." />
        <div className="grid grid-cols-2 gap-2">
          {b.insights.map((x, i) => (
            <div key={i} className="keep rounded-md border border-line border-l-[3px] px-3 py-2" style={{ borderLeftColor: TONE_COLOR[x.tone] }}>
              <div className="text-[11px] font-semibold text-fg">{x.title}</div>
              <p className="mt-0.5 text-[10.5px] text-fg-2">{x.finding}</p>
              <p className="mt-1 text-[10.5px] text-fg">
                <b style={{ color: TONE_COLOR[x.tone] }}>So what: </b>
                {x.soWhat}
              </p>
            </div>
          ))}
        </div>

        {/* ---------- Evidence ---------- */}
        <H2 newPage n="02" title="Evidence: where free identifiers stop" lede="Instrument sheet run through OpenFIGI. OpenFIGI identifies instruments; it does not link derivatives, ADRs or ETFs to underlyings. Those links are what the vendor must prove." />
        {gap.hasResults ? (
          <>
            <div className="keep grid grid-cols-4 gap-2">
              <Stat k="Rows mapped" v={`${gap.mapped} / ${gap.total - gap.invalid}`} sub={`${gap.coverage.toFixed(0)}% coverage`} />
              <Stat k="Venue-linked free" v={`${gap.pctVenue.toFixed(0)}%`} sub={`${gap.venueLinked} of ${gap.mapped} rows`} color="var(--buy)" />
              <Stat k="Links needing mapping" v={`${gap.declared - gap.native}`} sub={`of ${gap.declared} declared`} color="var(--red)" />
              <Stat k="Not found" v={`${gap.notFound}`} sub={gap.multiple ? `${gap.multiple} ambiguous` : "coverage gap"} color={gap.notFound ? "var(--amber)" : undefined} />
            </div>
            {b.linkTypes.length > 0 && (
              <div className="keep mt-3">
                <div className="mb-1 text-[10px] font-semibold text-fg">Declared links by type</div>
                <Table
                  head={["Link type", "Declared", "Native (free)", "Need mapping", "Underlying not in OpenFIGI", "Vendor must supply"]}
                  align={["l", "r", "r", "r", "r", "r"]}
                  rows={b.linkTypes.map((t) => [t.type, t.declared, t.native, t.needs, t.sideMissing, `${Math.round(((t.declared - t.native) / t.declared) * 100)}%`])}
                />
              </div>
            )}
            {b.proof.length + b.missingUnderlyings.length > 0 && (
              <div className="mt-3">
                <div className="keep-next mb-1 text-[10px] font-semibold text-fg">The proof list: links to hand the vendor in Stage 0</div>
                <Table
                  widths={["5%", "33%", "16%", "26%", "20%"]}
                  head={["Row", "Instrument", "Relationship", "Underlying", "Why it's open"]}
                  rows={[...b.proof, ...b.missingUnderlyings].slice(0, PROOF_ROWS).map((r) => [
                    r.n,
                    <span key="i">
                      {r.row.name || r.row.id_value}
                      <span className="text-muted"> · {r.row.id_value}</span>
                    </span>,
                    r.check.relationship ?? "Linked to",
                    r.row.underlying_id_value || "—",
                    r.link === "needs-mapping" ? "No shared FIGI" : "Underlying not found",
                  ])}
                />
                {b.proof.length + b.missingUnderlyings.length > PROOF_ROWS && (
                  <p className="mt-1 text-[9.5px] text-muted">+ {b.proof.length + b.missingUnderlyings.length - PROOF_ROWS} more in the results CSV (Gap check → Export).</p>
                )}
              </div>
            )}
            {b.notFound.length + b.multiple.length > 0 && (
              <p className="keep mt-2 text-[10.5px] text-fg-2">
                <b className="text-fg">Fix in our own sheet: </b>
                {[...b.notFound.map((r) => `${r.row.name || r.row.id_value} (not found)`), ...b.multiple.map((r) => `${r.row.name || r.row.id_value} (several matches)`)].join(" · ")}
              </p>
            )}
          </>
        ) : (
          <p className="text-muted">The Gap check has not been run. Upload the instrument sheet on step 1 and run it; this section fills in from the results.</p>
        )}

        {/* ---------- Economics ---------- */}
        <H2 n="03" title="Economics: what it's worth and what it really costs" lede={`Value on ${preset} assumptions, counting only the links free OpenFIGI can't supply. Cost over 3 years at a ${(MARKET_RENEWAL * 100).toFixed(0)}% market renewal rate [S].`} />
        <div className="grid grid-cols-2 gap-5">
          <div className="keep">
            <div className="mb-1 text-[10px] font-semibold text-fg">Value bridge (per year)</div>
            <Bar label="Value of a full in-house build" value={gross} max={barMax} color="var(--faint)" />
            <Bar label={`× vendor share ${vendor ? `${(vendor.share * 100).toFixed(0)}%` : "100%"}`} value={lines.hardValue} max={barMax} color="var(--buy)" note="value" />
            <Bar label="− exchange fees, integration" value={lines.exchangeFees + lines.integration} max={barMax} color="var(--red)" />
            <Bar label="= Walk-away price" value={lines.walkAway} max={barMax} color="var(--primary)" />
            <div className="mt-1.5 text-[9.5px] text-muted">
              Cost avoided {fmtK(lines.costAvoided)} · research time {fmtK(lines.researchTime)} · fewer errors {fmtK(lines.fewerErrors)}. Biggest swing:{" "}
              {b.drivers.map((d) => `${d.label.toLowerCase()} ±${fmtK(d.swing / 2)}`).join(", ")}.
            </div>
          </div>
          <div className="keep">
            <div className="mb-1 text-[10px] font-semibold text-fg">Cost bridge (3-year average, per year)</div>
            <Bar label="Quoted fee (year 1)" value={fee} max={barMax} color="var(--faint)" />
            <Bar label="No terms: true cost" value={v.baseline} max={barMax} color="var(--red)" />
            <Bar label={`Current terms (${v.leversOn}/5)`} value={v.effective} max={barMax} color={zc} />
            <Bar label="All five terms" value={v.allLevers} max={barMax} color="var(--buy)" />
            <Bar label="Ceiling: walk-away + pledges" value={v.ceiling} max={barMax} color="var(--primary)" />
            <div className="mt-1.5 text-[9.5px] text-muted">
              3-year total {fmtM(three.total)}: fees {three.years.map((y) => fmtK(y)).join(" + ")}
              {three.evalFee ? ` + eval ${fmtK(three.evalFee)}` : ""}
              {three.aiCharges ? ` + AI ${fmtK(three.aiCharges)}` : ""}
              {three.exitCost ? ` + exit ${fmtK(three.exitCost)}` : ""}.
            </div>
          </div>
        </div>
        <div className="keep mt-3 rounded-md bg-surface-2 px-3 py-2">
          <div className="mb-1 text-[10px] font-semibold text-fg">Break-even points</div>
          <ul className="grid grid-cols-3 gap-3 text-[10.5px] text-fg-2">
            <li>
              <b className="num block text-[13px] text-fg">{b.breakEven.feeNoLevers !== null ? fmtM(b.breakEven.feeNoLevers) : "none"}</b>
              highest quoted fee that is a buy with no terms
            </li>
            <li>
              <b className="num block text-[13px] text-fg">{b.breakEven.feeAllLevers !== null ? fmtM(b.breakEven.feeAllLevers) : "none"}</b>
              highest quoted fee that is a buy with all five terms (quote is {fmtM(fee)})
            </li>
            <li>
              <b className="num block text-[13px] text-fg">
                {b.breakEven.proofNeeded !== null ? `${b.breakEven.proofNeeded} of ${vendor?.need ?? 0} links` : gap.hasResults ? "unreachable" : "run step 1"}
              </b>
              the vendor must deliver for the deal to clear with all terms
            </li>
          </ul>
        </div>

        {/* ---------- Negotiation ---------- */}
        <H2 newPage n="04" title="Negotiation playbook" lede="Terms ranked by what each saves alone on the 3-year average; the running total shows where the deal crosses into Buy." />
        <Table
          widths={["4%", "20%", "44%", "10%", "11%", "11%"]}
          head={["#", "Term", "What to ask for", "Saves / yr", "Running cost", "Zone"]}
          align={["l", "l", "l", "r", "r", "l"]}
          rows={b.levers.map((x, i) => {
            const inMin = b.minimalSet?.some((m) => m.key === x.key);
            return [
              i + 1,
              <span key="n" className={inMin ? "font-semibold text-fg" : ""}>
                {x.name}
                {inMin && <span className="ml-1 text-[8.5px] font-semibold uppercase text-[var(--amber)]">must-have</span>}
                {l[x.key] && <span className="ml-1 text-[8.5px] font-semibold uppercase text-buy">on</span>}
              </span>,
              <span key="a" className="text-fg-2">{x.ask}</span>,
              fmtK(x.saving),
              fmtM(x.cumulative),
              <span key="z" className="font-semibold" style={{ color: ZONE_COLOR[x.zone] }}>
                {ZONE_META[x.zone].label}
              </span>,
            ];
          })}
        />
        <p className="keep mt-2 text-[10.5px] text-fg-2">
          <b className="text-fg">Play: </b>
          {b.minimalSet === null
            ? `No set of terms clears ${fmtM(v.ceiling)}/yr. Only a lower quote changes the answer${b.breakEven.feeAllLevers !== null ? `: ${fmtM(b.breakEven.feeAllLevers)}/yr or less with every term` : ""}.`
            : b.minimalSet.length === 0
              ? "It clears as quoted. Use the terms to bank savings and protect renewals, not to rescue the deal."
              : `Lead with the must-haves (${b.minimalSet.map((m) => m.name).join(", ")}); they alone reach ${ZONE_META[b.minimalSet[b.minimalSet.length - 1].zone].label}. Keep the rest as trade-offs. Walk if the vendor refuses all must-haves and won't move the price below ${b.breakEven.feeNoLevers !== null ? fmtM(b.breakEven.feeNoLevers) : "the walk-away"}.`}
          {leversOnNames.length > 0 && ` Currently modelled: ${leversOnNames.join(", ")}.`}
        </p>

        {/* ---------- Prepaid evaluation ---------- */}
        <H2 n="05" title="Prepaid evaluation and test plan" lede={`How much to risk up front, who pays for it, and the thresholds the data must clear. Chance of passing: ${Math.round(prepay.p * 100)}% [A].`} />
        <div className="keep rounded-md border-l-4 bg-surface-2 px-3 py-2 text-[11px] font-medium" style={{ borderColor: prepay.max > 0 ? "var(--buy)" : "var(--amber)" }}>
          <b>Recommendation: </b>
          {b.prepayRec}
        </div>
        <div className="keep mt-2.5 grid grid-cols-5 gap-2">
          <Stat k="3-yr surplus" v={fmtM(prepay.surplus)} sub={`(walk-away + ${fmtK(prepay.pledged)} pledges − ${fmtM(v.effective)}) × 3`} color={prepay.surplus > 0 ? "var(--buy)" : "var(--red)"} />
          <Stat k="Max fee, credited" v={fmtM(Math.max(0, prepay.withCredit))} sub="p·S ÷ (1−p) − staff" color={prepay.credited ? "var(--primary)" : undefined} />
          <Stat k="Max fee, not credited" v={fmtM(Math.max(0, prepay.withoutCredit))} sub="p·S − (1−p)·staff" color={!prepay.credited ? "var(--primary)" : undefined} />
          <Stat k="Fee split" v={`${fmtK(prepay.firmPays)} / ${fmtK(prepay.aboveMax)}`} sub={`firm / sponsors of ${fmtK(prepay.evalFee)}`} />
          <Stat k="Worst case" v={fmtM(prepay.worstCase)} sub={`fee + ≤ ${fmtM(prepay.staff.full)} staff (${fmtM(prepay.worstCaseKilled)} at day 30)`} color="var(--red)" />
        </div>
        <div className="mt-2.5">
          <Table
            widths={["9%", "37%", "30%", "24%"]}
            head={["When", "Check", "Pass threshold [A]", "If it fails"]}
            rows={b.testPlan.map((t) => [<b key="w" className="whitespace-nowrap font-semibold">{t.when}</b>, t.check, <span key="p" className="font-medium text-fg">{t.pass}</span>, <span key="f" className="text-fg-2">{t.ifFail}</span>])}
          />
        </div>

        {/* ---------- Funding ---------- */}
        <H2 newPage n="06" title="Funding plan" lede="Who pays for which dollar of the 3-year average cost, after the terms modelled." />
        <div className="keep grid grid-cols-[1fr_1.3fr] gap-5">
          <div>
            <Bar label="Central budget" value={fund.firm} max={Math.max(fund.cost, 1)} color="var(--primary)" note="≤ walk-away" />
            <Bar label="Sponsors" value={fund.covered} max={Math.max(fund.cost, 1)} color="var(--sponsor)" />
            <Bar label="Unowned" value={fund.unowned} max={Math.max(fund.cost, 1)} color="var(--red)" />
            <p className="mt-1.5 text-[10.5px] text-fg-2">
              {fund.gap <= 0
                ? "No sponsor money needed: the central budget covers the full cost."
                : fund.unowned > 0
                  ? `${fmtM(fund.unowned)}/yr has no owner. Close it with terms or another sponsor; don't sign with unowned dollars.`
                  : "Every dollar above walk-away has a named owner."}
            </p>
            <p className="mt-1 text-[10.5px] text-fg-2">
              <b className="text-fg">Evaluation fee ({fmtK(prepay.evalFee)} up front): </b>
              firm {fmtK(prepay.firmPays)} (≤ max prepaid fee){prepay.aboveMax > 0 ? `, sponsors ${fmtK(prepay.aboveMax - prepay.unowned)}` : ""}
              {prepay.unowned > 0 ? `, ${fmtK(prepay.unowned)} unowned` : ""}.
            </p>
          </div>
          {sponsors.filter((x) => x.included).length > 0 ? (
            <Table
              head={["Sponsor", "Use case", "Pledge cap", "Pays"]}
              align={["l", "l", "r", "r"]}
              rows={sponsors
                .filter((x) => x.included)
                .map((x) => {
                  const r = fund.rows.find((y) => y.id === x.id);
                  return [x.units + (x.late ? " (late, 1.5×)" : ""), <span key="u" className="text-fg-2">{x.useCase}</span>, fmtK(x.pledge), r ? fmtK(r.pay) : "—"];
                })}
            />
          ) : (
            <p className="text-muted">No sponsors included.</p>
          )}
        </div>

        {/* ---------- Actions ---------- */}
        <H2 n="07" title="Action plan" lede="What to do, who owns it, when, and how we'll know it's done." />
        <Table
          widths={["11%", "45%", "17%", "11%", "16%"]}
          head={["Priority", "Action", "Owner", "When", "Done when"]}
          rows={b.actions.map((a) => [<Pri key="p" p={a.priority} />, a.action, <span key="o" className="text-fg-2">{a.owner}</span>, <span key="w" className="text-fg-2">{a.when}</span>, <span key="m" className="text-fg-2">{a.measure}</span>])}
        />

        {/* ---------- Blueprint ---------- */}
        <H2 newPage n="08" title="Blueprint: staged path to a decision" lede="Spend nothing until the vendor proves the gap; each stage has a gate to pass and signals to stop." />
        <div className="grid grid-cols-3 gap-2.5">
          {b.stages.map((st, i) => (
            <div key={i} className="keep flex flex-col rounded-md border border-line">
              <div className="rounded-t-md px-2.5 py-1.5 text-white" style={{ background: i === 0 ? "var(--buy)" : i === 1 ? "var(--primary)" : "var(--sponsor)" }}>
                <div className="text-[11px] font-semibold">{st.name}</div>
                <div className="num text-[9px] opacity-90">
                  {st.window} · {st.cost}
                </div>
              </div>
              <div className="flex-1 space-y-1.5 px-2.5 py-2 text-[10px]">
                <p className="italic text-fg-2">{st.goal}</p>
                <ul className="list-disc space-y-0.5 pl-3.5 text-fg">
                  {st.steps.map((x, j) => (
                    <li key={j}>{x}</li>
                  ))}
                </ul>
                <div>
                  <div className="text-[8.5px] font-semibold uppercase tracking-wider text-buy">Gate to pass</div>
                  {st.exit.map((x, j) => (
                    <p key={j} className="text-fg">✓ {x}</p>
                  ))}
                </div>
                <div>
                  <div className="text-[8.5px] font-semibold uppercase tracking-wider" style={{ color: "var(--red)" }}>
                    Stop if
                  </div>
                  {st.stop.map((x, j) => (
                    <p key={j} className="text-fg-2">✕ {x}</p>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
        <div className="keep mt-2.5 rounded-md border border-line px-3 py-2 text-[10.5px]">
          <b className="text-fg">Day-90 decision rule</b>
          <span className="text-fg-2">
            {" "}
            (one rule, same as the app): Buy if the 3-year average ≤ walk-away ({fmtM(Math.max(0, lines.walkAway))}); Buy, sponsored if ≤ walk-away + written pledges ({fmtM(v.ceiling)}); Reshape if the terms
            still bring it inside; otherwise Walk and build the missing links in-house on top of OpenFIGI.
          </span>
        </div>

        {/* ---------- Risks ---------- */}
        <H2 n="09" title="Risks and what to watch" />
        <Table widths={["26%", "40%", "34%"]} head={["Risk", "Signal in the numbers", "Response"]} rows={b.risks.map((r) => [<b key="r" className="font-semibold">{r.risk}</b>, <span key="s" className="text-fg-2">{r.signal}</span>, r.response])} />

        {/* ---------- Appendix ---------- */}
        <H2 newPage n="A" title="Appendix: assumptions and sources" lede="[S] sourced · [D] derived from sourced data · [A] assumption, editable in the app. Replace [A] values with firm numbers before day 90." />
        <div className="appendix grid grid-cols-2 gap-5">
          <div className="keep">
            <AssumptionsLedger compact />
          </div>
          <div className="keep">
            <SourcesTable compact />
          </div>
        </div>

        <footer className="mt-5 border-t border-line pt-1.5 text-[9px] text-muted">
          Gauge · prototype. Computes and explains numbers only; not investment, legal or compliance advice. Licence, usage and exit terms go through the firm&apos;s own legal and compliance review. Data:
          OpenFIGI API + public sources. Generated {today}.
        </footer>
      </article>
    </div>
  );
}
