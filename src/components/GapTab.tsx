"use client";

import { AlertTriangle, Download, FileSpreadsheet, Info, ListPlus, Play, RotateCw, Square, Trash2, Upload, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Bar } from "react-chartjs-2";
import { toast } from "sonner";
import { ASSET_CLASSES, ID_TYPES, MAX_ROWS, RELATIONSHIPS, SECTORS, checkRow, rowsFromTable, sampleRows, sheetToCsv, toCsv } from "@/lib/basket";
import { SHEET_COLUMNS, jobKey, type SheetCol, type SheetRow } from "@/lib/figi-types";
import { LINK_LABEL, STATUS_LABEL, resultTable, type Analysis, type Outcome, type ResultRow, type RowStatus } from "@/lib/linkage";
import { readSheetFile, saveFile, saveXlsx } from "@/lib/sheet";
import { useStore } from "@/lib/store";
import { tooltipStyle, useChartTokens, type Tokens } from "./chart-setup";
import { NextStep, ScreenHeader } from "./screen";
import { Button, Card, CardHead, Kpi, Pill, Segmented } from "./ui";

const PAGE = 50;

const STATUS_TONE: Record<RowStatus, "buy" | "sponsor" | "amber" | "red" | "muted"> = {
  invalid: "red",
  pending: "muted",
  mapped: "buy",
  multiple: "amber",
  "not-found": "red",
  error: "red",
};

const OUTCOMES: { key: Outcome; label: string; color: (t: Tokens) => string }[] = [
  { key: "linked-free", label: "Linked for free", color: (t) => t.buy },
  { key: "mapped-only", label: "Mapped, single venue", color: (t) => t.sponsor },
  { key: "needs-mapping", label: "Cross-asset link needs mapping", color: (t) => t.amber },
  { key: "unmapped", label: "Not in OpenFIGI", color: (t) => t.red },
];

const COL_META: Record<SheetCol, { w: string; mono?: boolean }> = {
  id_type: { w: "w-[104px]" },
  id_value: { w: "w-[170px]", mono: true },
  exch_code: { w: "w-[70px]", mono: true },
  market_sector: { w: "w-[96px]" },
  asset_class: { w: "w-[110px]" },
  name: { w: "w-[180px]" },
  underlying_id_type: { w: "w-[104px]" },
  underlying_id_value: { w: "w-[150px]", mono: true },
  underlying_exch_code: { w: "w-[70px]", mono: true },
  relationship: { w: "w-[124px]" },
  notes: { w: "w-[160px]" },
};

const cellCls = "h-7 w-full rounded border border-transparent bg-transparent px-1.5 text-[12px] text-fg outline-none placeholder:text-faint hover:border-line focus:border-line-strong focus:bg-surface-2";

/** Text cell that commits on blur / Enter, so typing doesn't re-validate 500 rows per key. */
function TextCell({ value, onCommit, mono, list, placeholder, label }: { value: string; onCommit: (v: string) => void; mono?: boolean; list?: string; placeholder?: string; label: string }) {
  const [v, setV] = useState(value);
  const [prev, setPrev] = useState(value);
  if (value !== prev) {
    setPrev(value);
    setV(value);
  }
  return (
    <input
      aria-label={label}
      value={v}
      list={list}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== value && onCommit(v)}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        if (e.key === "Escape") setV(value);
      }}
      className={`${cellCls} ${mono ? "num" : ""}`}
    />
  );
}

function SelectCell({ value, options, onCommit, label }: { value: string; options: readonly string[]; onCommit: (v: string) => void; label: string }) {
  const known = !value || options.includes(value);
  return (
    <select aria-label={label} value={value} onChange={(e) => onCommit(e.target.value)} className={`${cellCls} cursor-pointer pr-0 ${value ? "" : "text-faint"}`}>
      <option value="">auto</option>
      {!known && <option value={value}>{value}</option>}
      {options.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
    </select>
  );
}

function Editor({ row, col, n }: { row: SheetRow; col: SheetCol; n: number }) {
  const { updateCell } = useStore();
  const set = (v: string) => updateCell(row.id, col, v);
  const label = `Row ${n} ${col}`;
  switch (col) {
    case "id_type":
    case "underlying_id_type":
      return <SelectCell label={label} value={row[col]} options={ID_TYPES.map((t) => t.value)} onCommit={set} />;
    case "asset_class":
      return <SelectCell label={label} value={row[col]} options={ASSET_CLASSES} onCommit={set} />;
    case "market_sector":
      return <SelectCell label={label} value={row[col]} options={SECTORS} onCommit={set} />;
    case "relationship":
      return <TextCell label={label} value={row[col]} onCommit={set} list="gauge-relationships" />;
    default:
      return <TextCell label={label} value={row[col]} onCommit={set} mono={COL_META[col].mono} placeholder={col === "id_value" ? "AAPL US, ISIN…" : undefined} />;
  }
}

function Progress({ pct, tone = "primary" }: { pct: number; tone?: "primary" | "amber" }) {
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
      <div className={`h-full rounded-full transition-all duration-500 ${tone === "amber" ? "bg-amber" : "bg-[var(--primary-text)]"}`} style={{ width: `${Math.min(100, Math.max(pct, pct > 0 ? 1.5 : 0))}%` }} />
    </div>
  );
}

function Countdown({ until }: { until: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);
  return <>{Math.max(0, Math.ceil((until - now) / 1000))}s</>;
}

function Pager({ page, pages, setPage }: { page: number; pages: number; setPage: (p: number) => void }) {
  if (pages <= 1) return null;
  return (
    <div className="flex items-center gap-2 text-[11.5px] text-muted">
      <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)} className="rounded px-1.5 py-0.5 hover:bg-surface-2 disabled:opacity-40">
        ‹ Prev
      </button>
      <span className="num">
        {page + 1} / {pages}
      </span>
      <button type="button" disabled={page >= pages - 1} onClick={() => setPage(page + 1)} className="rounded px-1.5 py-0.5 hover:bg-surface-2 disabled:opacity-40">
        Next ›
      </button>
    </div>
  );
}

// ---------------- upload ----------------

function UploadZone() {
  const { rows, loadRows, loadSample, addRow, clearRows } = useStore();
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"replace" | "append">("replace");
  const [report, setReport] = useState<{ file: string; added: number; invalid: number; errors: string[] } | null>(null);

  async function take(file: File) {
    setBusy(true);
    try {
      const table = await readSheetFile(file);
      const { rows: parsed, errors } = rowsFromTable(table);
      const added = loadRows(parsed, rows.length ? mode : "replace");
      const invalid = parsed.slice(0, added).filter((r) => checkRow(r).errors.length).length;
      setReport({ file: file.name, added, invalid, errors });
      if (added) toast.success(`${file.name}: ${added} row${added === 1 ? "" : "s"} loaded`, { description: invalid ? `${invalid} need fixing before they can run.` : "Check the preview, then run." });
      else toast.error(`${file.name}: no rows loaded`, { description: errors[0] });
    } catch (e) {
      toast.error("Could not read that file", { description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  const templateRows = () => [[...SHEET_COLUMNS] as string[], ...sampleRows().map((r) => SHEET_COLUMNS.map((c) => r[c]))];

  return (
    <Card>
      <div className="grid gap-4 lg:grid-cols-[1fr_auto]">
        <div
          role="button"
          tabIndex={0}
          aria-label="Upload instrument sheet"
          onClick={() => input.current?.click()}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && input.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void take(f);
          }}
          className={`flex min-h-[112px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed px-4 py-5 text-center transition-colors ${drag ? "border-[var(--primary-text)] bg-surface-2" : "border-line-strong hover:bg-surface-2"}`}
        >
          <Upload size={18} className={busy ? "animate-pulse text-fg" : "text-muted"} />
          <div className="text-[13px] font-medium text-fg">{busy ? "Reading…" : "Drop a CSV or XLSX here, or click to choose"}</div>
          <div className="text-[11.5px] text-muted">First sheet · header row with the template columns · up to {MAX_ROWS} rows · public identifiers only</div>
          <input ref={input} type="file" accept=".csv,.tsv,.txt,.xlsx,.xls,text/csv" className="hidden" onChange={(e) => e.target.files?.[0] && void take(e.target.files[0])} />
        </div>
        <div className="flex flex-col justify-center gap-2 lg:w-[230px]">
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="flex-1" onClick={() => saveFile("gauge-instrument-template.csv", sheetToCsv(sampleRows()), "text/csv")}>
              <Download size={13} /> Template CSV
            </Button>
            <Button variant="outline" size="sm" className="flex-1" onClick={() => void saveXlsx("gauge-instrument-template.xlsx", templateRows())}>
              <FileSpreadsheet size={13} /> XLSX
            </Button>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              if (rows.length && !window.confirm("Replace your current rows with the starter basket?")) return;
              loadSample();
              setReport(null);
              toast("Starter basket loaded", { description: `${sampleRows().length} public instruments. Edit them, then run.` });
            }}
          >
            <ListPlus size={13} /> Load starter basket
          </Button>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" className="flex-1" onClick={() => addRow()}>
              + Add row
            </Button>
            {rows.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="flex-1"
                onClick={() => {
                  if (window.confirm(`Remove all ${rows.length} rows and their results?`)) {
                    clearRows();
                    setReport(null);
                  }
                }}
              >
                <Trash2 size={13} /> Clear
              </Button>
            )}
          </div>
          {rows.length > 0 && (
            <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
              Next upload
              <Segmented
                size="sm"
                value={mode}
                onChange={setMode}
                options={[
                  { value: "replace", label: "Replace" },
                  { value: "append", label: "Append" },
                ]}
              />
            </div>
          )}
        </div>
      </div>
      {report && (
        <div className="mt-3 rounded-md border border-line bg-surface-2 px-3 py-2 text-[12px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-fg-2">
              <span className="font-medium text-fg">{report.file}</span>: {report.added} rows loaded
              {report.invalid ? <span className="text-red"> · {report.invalid} invalid (fix them in the preview, or they are skipped)</span> : null}
              {report.errors.length ? <span className="text-amber"> · {report.errors.length} skipped</span> : null}
            </span>
            <button type="button" aria-label="Dismiss" onClick={() => setReport(null)} className="text-faint hover:text-fg">
              <X size={14} />
            </button>
          </div>
          {report.errors.length > 0 && (
            <ul className="num mt-1.5 max-h-24 list-inside list-disc overflow-auto text-[11.5px] text-amber">
              {report.errors.slice(0, 50).map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Card>
  );
}

// ---------------- preview / edit ----------------

function PreviewTable({ a }: { a: Analysis }) {
  const { deleteRow, addRow } = useStore();
  const [onlyInvalid, setOnlyInvalid] = useState(false);
  const [page, setPage] = useState(0);
  const list = onlyInvalid ? a.rows.filter((r) => r.status === "invalid") : a.rows;
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const p = Math.min(page, pages - 1);
  const shown = list.slice(p * PAGE, p * PAGE + PAGE);

  return (
    <Card pad={false} className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <div className="text-[13px] font-semibold text-fg">Preview and edit</div>
          <div className="text-[11.5px] text-muted">
            {a.total} rows · <span className={a.invalid ? "text-red" : ""}>{a.invalid} invalid</span> · click any cell to edit; edited rows run again on the next Run.
          </div>
        </div>
        <div className="flex items-center gap-3">
          {a.invalid > 0 && (
            <label className="flex cursor-pointer items-center gap-1.5 text-[11.5px] text-muted">
              <input type="checkbox" checked={onlyInvalid} onChange={(e) => setOnlyInvalid(e.target.checked)} /> Only invalid
            </label>
          )}
          <Pager page={p} pages={pages} setPage={setPage} />
        </div>
      </div>
      <datalist id="gauge-relationships">
        {RELATIONSHIPS.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      <div className="max-h-[520px] overflow-auto">
        <table className="w-max min-w-full border-separate border-spacing-0 text-left">
          <thead className="sticky top-0 z-10 bg-surface">
            <tr className="text-faint">
              <th className="sticky left-0 z-20 w-10 border-b border-line bg-surface px-2 py-2 text-right text-[10px] font-medium">#</th>
              <th className="w-[112px] border-b border-line px-2 py-2 text-[10px] font-medium uppercase tracking-wider">Status</th>
              {SHEET_COLUMNS.map((c) => (
                <th key={c} className={`num border-b border-line px-1.5 py-2 text-[10.5px] font-medium ${COL_META[c].w}`}>
                  {c}
                  {c === "id_value" ? " *" : ""}
                </th>
              ))}
              <th className="w-8 border-b border-line" />
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <PreviewRow key={r.row.id} r={r} onDelete={() => deleteRow(r.row.id)} />
            ))}
          </tbody>
        </table>
        {list.length === 0 && <div className="px-4 py-6 text-center text-[12px] text-muted">No rows.</div>}
      </div>
      <div className="flex items-center justify-between border-t border-line px-4 py-2">
        <button type="button" onClick={() => addRow()} className="text-[12px] font-medium text-primary-text hover:underline">
          + Add row
        </button>
        <Pager page={p} pages={pages} setPage={setPage} />
      </div>
    </Card>
  );
}

function PreviewRow({ r, onDelete }: { r: ResultRow; onDelete: () => void }) {
  const bad = r.status === "invalid";
  const warn = r.check.warnings[0];
  return (
    <>
      <tr className={`group ${bad ? "bg-[color-mix(in_oklab,var(--red)_7%,transparent)]" : ""}`}>
        <td className="num sticky left-0 border-b border-line bg-surface px-2 py-1 text-right text-[11px] text-faint">{r.n}</td>
        <td className="border-b border-line px-2 py-1" title={bad ? r.check.errors.join("\n") : (r.result?.message ?? "")}>
          <Pill tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Pill>
        </td>
        {SHEET_COLUMNS.map((c) => (
          <td key={c} className="border-b border-line px-0.5 py-0.5">
            <Editor row={r.row} col={c} n={r.n} />
          </td>
        ))}
        <td className="border-b border-line px-1">
          <button type="button" aria-label={`Delete row ${r.n}`} onClick={onDelete} className="rounded p-1 text-faint opacity-60 hover:bg-surface-2 hover:text-red group-hover:opacity-100">
            <Trash2 size={13} />
          </button>
        </td>
      </tr>
      {(bad || warn) && (
        <tr>
          <td className="sticky left-0 bg-surface" />
          <td colSpan={SHEET_COLUMNS.length + 2} className={`border-b border-line px-2 pb-1.5 pt-0 text-[11px] ${bad ? "text-red" : "text-amber"}`}>
            <span className="inline-flex items-center gap-1">
              <AlertTriangle size={11} /> {bad ? r.check.errors.join(" ") : warn}
            </span>
          </td>
        </tr>
      )}
    </>
  );
}

// ---------------- run ----------------

function RunBar({ a }: { a: Analysis }) {
  const { run, runMapping, cancelRun, results, rows } = useStore();
  const todo = useMemo(() => {
    const keys = new Set<string>();
    for (const r of rows) {
      const c = checkRow(r);
      for (const j of [c.job, c.underlying]) if (j) keys.add(jobKey(j));
    }
    let n = 0;
    for (const k of keys) if (!results[k] || results[k].retryable || results[k].status === "error") n++;
    return { n, all: keys.size };
  }, [rows, results]);
  const pct = run.total ? (100 * run.done) / run.total : 0;

  return (
    <Card>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[13px] font-semibold text-fg">Run against OpenFIGI</div>
          <div className="text-[11.5px] text-muted">
            {a.runnable} valid row{a.runnable === 1 ? "" : "s"} → {todo.all} unique lookup{todo.all === 1 ? "" : "s"} (instruments + declared underlyings)
            {a.invalid ? ` · ${a.invalid} invalid skipped` : ""}. Batched to respect OpenFIGI rate limits; 429s wait and retry.
          </div>
        </div>
        <div className="flex items-center gap-2">
          {run.running ? (
            <Button variant="outline" size="sm" onClick={cancelRun}>
              <Square size={12} /> Stop
            </Button>
          ) : (
            <>
              {todo.all > 0 && todo.n < todo.all && (
                <Button variant="ghost" size="sm" onClick={() => void runMapping(true)}>
                  <RotateCw size={13} /> Re-run all
                </Button>
              )}
              <Button size="sm" disabled={todo.n === 0} onClick={() => void runMapping()}>
                <Play size={13} /> {todo.n === 0 && todo.all > 0 ? "All mapped" : `Run ${todo.n} lookup${todo.n === 1 ? "" : "s"}`}
              </Button>
            </>
          )}
        </div>
      </div>
      {(run.running || run.total > 0) && (
        <div className="mt-3 space-y-1.5">
          <Progress pct={pct} tone={run.waitUntil ? "amber" : "primary"} />
          <div className="num flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
            <span>
              {run.done} / {run.total} lookups · {run.batches} OpenFIGI request{run.batches === 1 ? "" : "s"} · {run.retries} retr{run.retries === 1 ? "y" : "ies"} · {(run.elapsedMs / 1000).toFixed(1)}s
            </span>
            <span>
              {run.waitUntil ? (
                <span className="text-amber">
                  Rate limited: retrying in <Countdown until={run.waitUntil} />
                </span>
              ) : run.running ? (
                "Mapping…"
              ) : run.error ? (
                <span className="text-red">{run.error}</span>
              ) : (
                "Done"
              )}
              {run.keyUsed !== null && (
                <span className="ml-2 text-faint">
                  {run.source === "live" ? "OpenFIGI live" : run.source === "snapshot" ? `snapshot ${run.snapshotDate ?? ""}` : "live + snapshot"}
                  {run.keyUsed ? " · API key" : " · no key"}
                </span>
              )}
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}

// ---------------- results ----------------

type Filter = "all" | "free" | "needs" | "unmapped" | "multiple";

function ResultsTable({ a }: { a: Analysis }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const list = useMemo(() => {
    let r = a.rows.filter((x) => x.status !== "invalid" && x.status !== "pending");
    if (filter === "free") r = r.filter((x) => x.venueLinked || x.link === "native");
    if (filter === "needs") r = r.filter((x) => x.link === "needs-mapping" || x.link === "unmapped");
    if (filter === "unmapped") r = r.filter((x) => x.status === "not-found" || x.status === "error");
    if (filter === "multiple") r = r.filter((x) => x.status === "multiple");
    const s = q.trim().toLowerCase();
    if (s) r = r.filter((x) => [x.row.name, x.row.id_value, x.result?.primary?.name, x.result?.primary?.figi, x.cls].some((v) => v?.toLowerCase().includes(s)));
    return r;
  }, [a.rows, filter, q]);
  const pages = Math.max(1, Math.ceil(list.length / PAGE));
  const p = Math.min(page, pages - 1);

  return (
    <Card pad={false} className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <Segmented
          size="sm"
          value={filter}
          onChange={(f) => {
            setFilter(f);
            setPage(0);
          }}
          options={[
            { value: "all", label: "All" },
            { value: "free", label: "Linked free" },
            { value: "needs", label: "Needs mapping" },
            { value: "unmapped", label: "Not found" },
            { value: "multiple", label: "Multiple" },
          ]}
        />
        <div className="flex items-center gap-3">
          <input
            aria-label="Search results"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(0);
            }}
            placeholder="Search name, id, FIGI…"
            className="h-7 w-48 rounded-md border border-line bg-surface-2 px-2 text-[12px] text-fg outline-none placeholder:text-faint focus:border-line-strong"
          />
          <Button variant="outline" size="sm" onClick={() => saveFile(`gauge-figi-results-${new Date().toISOString().slice(0, 10)}.csv`, toCsv(resultTable(a)), "text/csv")}>
            <Download size={13} /> Export CSV
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[980px] text-left text-[12px]">
          <thead>
            <tr className="border-b border-line text-[10px] uppercase tracking-wider text-faint">
              <th className="px-3 py-2 text-right font-medium">#</th>
              <th className="px-3 py-2 font-medium">Instrument</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Class</th>
              <th className="px-3 py-2 font-medium">FIGI · share class</th>
              <th className="px-3 py-2 font-medium">Security type</th>
              <th className="px-3 py-2 font-medium">Venues linked</th>
              <th className="px-3 py-2 font-medium">Declared link</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(p * PAGE, p * PAGE + PAGE).map((r) => {
              const pr = r.result?.primary;
              return (
                <tr key={r.row.id} className="border-b border-line last:border-0 hover:bg-surface-2">
                  <td className="num px-3 py-2 text-right text-faint">{r.n}</td>
                  <td className="px-3 py-2">
                    <div className="font-medium text-fg">{r.row.name || pr?.name || r.row.id_value}</div>
                    <div className="num text-[11px] text-muted">
                      {r.check.job?.idType} {r.check.job?.idValue.trim()}
                      {pr?.name && r.row.name ? <span className="text-faint"> · {pr.name}</span> : null}
                    </div>
                  </td>
                  <td className="px-3 py-2" title={r.result?.message ?? ""}>
                    <Pill tone={STATUS_TONE[r.status]}>{STATUS_LABEL[r.status]}</Pill>
                    {r.result?.message && r.status !== "mapped" && <div className="mt-0.5 max-w-[180px] truncate text-[10.5px] text-faint">{r.result.message}</div>}
                  </td>
                  <td className="px-3 py-2 text-fg-2">
                    {r.cls}
                    {r.clsInferred && <span className="text-faint"> (auto)</span>}
                  </td>
                  <td className="num px-3 py-2 text-[11px]">
                    <div className="text-fg">{pr?.figi ?? "—"}</div>
                    <div className="text-faint">{pr ? (pr.shareClassFIGI ?? "no share class") : ""}</div>
                  </td>
                  <td className="px-3 py-2 text-fg-2">{pr ? [pr.securityType, pr.securityType2].filter(Boolean).join(" · ") : "—"}</td>
                  <td className="px-3 py-2">
                    {r.venueLinked === null ? (
                      <span className="text-faint">—</span>
                    ) : (
                      <span title={r.venues.join(", ")} className={r.venueLinked ? "text-buy" : "text-muted"}>
                        <span className="num">{r.venues.length || 1}</span> {r.venueLinked ? "venues · free" : "venue"}
                        {r.sheetPeers.length > 0 && <span className="num block text-[10.5px] text-faint">same share class as row {r.sheetPeers.join(", ")}</span>}
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    {r.declared ? (
                      <div title={r.underlyingResult?.message ?? ""}>
                        <Pill tone={r.link === "native" ? "buy" : r.link === "pending" ? "muted" : r.link === "unmapped" ? "red" : "amber"}>{LINK_LABEL[r.link]}</Pill>
                        <div className="num mt-0.5 text-[10.5px] text-faint">
                          {r.check.relationship} {r.check.underlying?.idValue.trim()}
                          {r.linkVia ? ` · via ${r.linkVia}` : ""}
                        </div>
                      </div>
                    ) : (
                      <span className="text-faint">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && <div className="px-4 py-6 text-center text-[12px] text-muted">No rows match.</div>}
      </div>
      {pages > 1 && (
        <div className="flex justify-end border-t border-line px-4 py-2">
          <Pager page={p} pages={pages} setPage={setPage} />
        </div>
      )}
    </Card>
  );
}

function OutcomeChart({ a }: { a: Analysis }) {
  const t = useChartTokens();
  const labels = a.byClass.map((c) => c.cls);
  return (
    <Card>
      <CardHead title="Outcome by asset class" hint="Each run row counted once: not found first, then cross-asset links needing mapping, then free links." />
      <div style={{ height: Math.max(150, 34 * labels.length + 70) }}>
        <Bar
          key={t.text}
          data={{
            labels,
            datasets: OUTCOMES.map((o) => ({ label: o.label, data: a.byClass.map((c) => c.counts[o.key]), backgroundColor: o.color(t), borderRadius: 2, borderSkipped: false, maxBarThickness: 22 })),
          }}
          options={{
            indexAxis: "y",
            maintainAspectRatio: false,
            plugins: {
              legend: { position: "bottom", labels: { boxWidth: 10, boxHeight: 10, padding: 14, font: { size: 11 } } },
              tooltip: { ...tooltipStyle(t), callbacks: { label: (c) => `${c.dataset.label}: ${c.raw} row${c.raw === 1 ? "" : "s"}` } },
            },
            scales: {
              x: { stacked: true, border: { display: false }, ticks: { precision: 0, font: { family: t.mono, size: 10 } }, grid: { color: t.grid } },
              y: { stacked: true, border: { display: false }, grid: { display: false }, ticks: { autoSkip: false, font: { size: 11 } } },
            },
          }}
        />
      </div>
    </Card>
  );
}

function Results({ a }: { a: Analysis }) {
  const need = a.declared - a.native;
  return (
    <div className="space-y-4">
      <Card className="border-l-2 border-l-[var(--primary-text)]">
        <div className="eyebrow">What the data says</div>
        <p className="mt-1.5 text-[14px] leading-relaxed text-fg">{a.conclusion}</p>
      </Card>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi
          label="Venue-linked for free"
          value={a.pctVenue}
          format={(x) => `${x.toFixed(0)}%`}
          tone="buy"
          foot={`${a.venueLinked} of ${a.mapped} mapped rows · ${a.sheetGroups} share class${a.sheetGroups === 1 ? "" : "es"} on 2+ exchanges in your sheet`}
        />
        <Kpi
          label="Declared links native"
          value={a.native}
          format={(x) => `${x.toFixed(0)} of ${a.declared}`}
          tone={a.declared && need / a.declared >= 0.5 ? "red" : "buy"}
          foot={a.declared ? `${need} need mapping${a.linkUnmapped ? ` · ${a.linkUnmapped} with a side not found` : ""}` : "No underlyings declared"}
        />
        <Kpi label="Coverage gap" value={a.notFound} format={(x) => `${x.toFixed(0)} row${Math.round(x) === 1 ? "" : "s"}`} tone={a.notFound ? "red" : "buy"} foot={`${a.coverage.toFixed(0)}% of ${a.mapped + a.notFound} run rows found in OpenFIGI`} />
        <Kpi label="Multiple matches" value={a.multiple} format={(x) => x.toFixed(0)} tone={a.multiple ? "amber" : "fg"} foot="Identifier hit more than one share class" />
      </div>
      <OutcomeChart a={a} />
      <ResultsTable a={a} />
      <p className="flex items-start gap-2 rounded-lg border border-line bg-surface-2 px-3 py-2.5 text-[12px] leading-relaxed text-fg-2">
        <Info size={14} className="mt-0.5 shrink-0 text-muted" />
        <span>OpenFIGI identifies instruments; it does not link derivatives, ADRs or ETFs to underlyings. Those links are what the vendor must prove.</span>
      </p>
    </div>
  );
}

// ---------------- screen ----------------

export function GapTab() {
  const { gap: a, rows } = useStore();
  let answer: ReactNode;
  let tone: "buy" | "red" | "amber" | "muted" = "muted";
  if (rows.length === 0) answer = "Upload your instrument sheet (CSV or XLSX) or load the starter basket, then run it against OpenFIGI.";
  else if (!a.hasResults) answer = `${a.total} rows loaded${a.invalid ? `, ${a.invalid} invalid` : ""}. Check the preview, then run it against OpenFIGI.`;
  else {
    answer = a.conclusion;
    tone = a.declared ? ((a.declared - a.native) / a.declared >= 0.5 ? "red" : "buy") : "amber";
  }

  return (
    <div className="animate-in">
      <ScreenHeader id="gap" tone={tone} answer={answer} />
      <div className="space-y-4">
        <UploadZone />
        {rows.length > 0 && <PreviewTable a={a} />}
        {rows.length > 0 && <RunBar a={a} />}
        {a.hasResults && <Results a={a} />}
      </div>
      <NextStep from="gap" />
    </div>
  );
}
