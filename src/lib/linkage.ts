import { checkRow, inferClass, type RowCheck } from "./basket.ts";
import { SHEET_COLUMNS, jobKey, type AssetClass, type FigiResult, type SheetRow } from "./figi-types.ts";

// Everything on the results screen is computed here from the sheet + what OpenFIGI returned.
// Nothing is hardcoded: change a row, re-run, and every number moves.

/** Relationship that is venue matching (same shares on another venue), not a cross-asset link. */
export const VENUE_LINK = "Listing of";

export type RowStatus = "invalid" | "pending" | "mapped" | "multiple" | "not-found" | "error";
export type LinkResult = "native" | "needs-mapping" | "unmapped" | "pending" | "none";
export type Outcome = "linked-free" | "needs-mapping" | "unmapped" | "mapped-only";

export interface ResultRow {
  row: SheetRow;
  n: number; // 1-based row number in the sheet
  check: RowCheck;
  status: RowStatus;
  result?: FigiResult;
  cls: AssetClass;
  clsInferred: boolean;
  /** Share-class (or composite) FIGI this row resolves to. */
  groupFigi?: string;
  /** Venues linked by that FIGI: OpenFIGI's own listings plus other rows in the sheet. */
  venues: string[];
  /** Other rows in the sheet with the same share class on a different exchange. */
  sheetPeers: number[];
  venueLinked: boolean | null;
  declared: boolean;
  underlyingResult?: FigiResult;
  link: LinkResult;
  linkVia?: "shareClassFIGI" | "compositeFIGI";
  outcome?: Outcome;
}

export interface Analysis {
  rows: ResultRow[];
  total: number;
  invalid: number;
  runnable: number;
  pending: number;
  hasResults: boolean;
  mapped: number;
  multiple: number;
  notFound: number; // coverage gap: not found or failed
  coverage: number; // % of runnable rows mapped
  venueLinked: number;
  pctVenue: number;
  sheetGroups: number; // share classes that appear on 2+ exchanges within the sheet
  declared: number; // rows with a declared cross-asset underlying (run); listings excluded
  listings: number; // declared "Listing of" rows (run): venue matching, not cross-asset
  listingsNative: number; // ...that OpenFIGI already links
  native: number; // ...resolved natively by OpenFIGI fields
  needsMapping: number; // both sides mapped, no shared FIGI
  linkUnmapped: number; // one side not found
  pctNative: number;
  byClass: { cls: AssetClass; counts: Record<Outcome, number> }[];
  conclusion: string;
}

const pct = (a: number, b: number) => (b ? (100 * a) / b : 0);
const uniq = <T,>(xs: T[]) => [...new Set(xs)];
const intersects = (a: string[] = [], b: string[] = []) => a.some((x) => b.includes(x));

function statusOf(check: RowCheck, r?: FigiResult): RowStatus {
  if (!check.job) return "invalid";
  if (!r || r.retryable) return "pending";
  if (r.status === "ok") return r.match === "multiple" ? "multiple" : "mapped";
  return r.status === "warning" ? "not-found" : "error";
}

export function analyse(sheet: SheetRow[], results: Record<string, FigiResult>): Analysis {
  const rows: ResultRow[] = sheet.map((row, i) => {
    const check = checkRow(row);
    const result = check.job ? results[jobKey(check.job)] : undefined;
    const status = statusOf(check, result);
    const ok = status === "mapped" || status === "multiple";
    const guess = ok ? inferClass(result) : undefined;
    const p = ok ? result!.primary : undefined;
    return {
      row,
      n: i + 1,
      check,
      status,
      result: ok || status === "not-found" || status === "error" ? result : undefined,
      cls: check.assetClass ?? guess ?? "Other",
      clsInferred: !check.assetClass && Boolean(guess),
      groupFigi: p?.shareClassFIGI ?? p?.compositeFIGI ?? undefined,
      venues: [],
      sheetPeers: [],
      venueLinked: null,
      declared: Boolean(check.underlying),
      link: "none",
    };
  });

  // 1. Venue links: rows sharing a share-class FIGI across exchanges are linked for free.
  const groups = new Map<string, ResultRow[]>();
  for (const r of rows) if (r.groupFigi) groups.set(r.groupFigi, [...(groups.get(r.groupFigi) ?? []), r]);
  let sheetGroups = 0;
  for (const members of groups.values()) {
    const exch = uniq(members.map((m) => m.result?.primary?.exchCode).filter(Boolean) as string[]);
    if (exch.length > 1) sheetGroups++;
    for (const m of members) {
      const mine = m.result?.primary?.exchCode;
      m.sheetPeers = members.filter((o) => o !== m && o.result?.primary?.exchCode && o.result.primary.exchCode !== mine).map((o) => o.n);
      m.venues = uniq([...(m.result?.linkedVenues ?? []), ...exch]);
      m.venueLinked = m.venues.length > 1;
    }
  }
  for (const r of rows) if ((r.status === "mapped" || r.status === "multiple") && r.venueLinked === null) r.venueLinked = false;

  // 2. Cross-asset: does any OpenFIGI field connect a row to its declared underlying?
  for (const r of rows) {
    if (!r.check.underlying || r.status === "invalid") continue;
    const u = results[jobKey(r.check.underlying)];
    r.underlyingResult = u;
    if (r.status === "pending" || !u || u.retryable) {
      r.link = "pending";
      continue;
    }
    const ok = r.status === "mapped" || r.status === "multiple";
    if (!ok || u.status !== "ok") {
      r.link = "unmapped";
      continue;
    }
    if (intersects(r.result!.shareClassFIGIs, u.shareClassFIGIs)) {
      r.link = "native";
      r.linkVia = "shareClassFIGI";
    } else if (intersects(r.result!.compositeFIGIs, u.compositeFIGIs)) {
      r.link = "native";
      r.linkVia = "compositeFIGI";
    } else r.link = "needs-mapping";
  }

  // 3. One outcome per row, for the chart.
  for (const r of rows) {
    if (r.status === "invalid" || r.status === "pending") continue;
    if (r.status === "not-found" || r.status === "error") r.outcome = "unmapped";
    else if (r.link === "needs-mapping" || r.link === "unmapped") r.outcome = "needs-mapping";
    else if (r.link === "native" || r.venueLinked) r.outcome = "linked-free";
    else r.outcome = "mapped-only";
  }

  const runnable = rows.filter((r) => r.status !== "invalid");
  const done = runnable.filter((r) => r.status !== "pending");
  const mappedRows = done.filter((r) => r.status === "mapped" || r.status === "multiple");
  const venueLinked = mappedRows.filter((r) => r.venueLinked).length;
  const linkRows = rows.filter((r) => r.declared && r.link !== "pending" && r.link !== "none");
  const declaredRows = linkRows.filter((r) => r.check.relationship !== VENUE_LINK);
  const listingRows = linkRows.filter((r) => r.check.relationship === VENUE_LINK);
  const native = declaredRows.filter((r) => r.link === "native").length;
  const needsMapping = declaredRows.filter((r) => r.link === "needs-mapping").length;
  const linkUnmapped = declaredRows.filter((r) => r.link === "unmapped").length;
  const notFound = done.length - mappedRows.length;

  const classes = uniq(done.map((r) => r.cls));
  const byClass = classes
    .map((cls) => {
      const counts: Record<Outcome, number> = { "linked-free": 0, "needs-mapping": 0, unmapped: 0, "mapped-only": 0 };
      for (const r of done) if (r.cls === cls && r.outcome) counts[r.outcome]++;
      return { cls, counts };
    })
    .sort((a, b) => Object.values(b.counts).reduce((x, y) => x + y, 0) - Object.values(a.counts).reduce((x, y) => x + y, 0));

  const a: Analysis = {
    rows,
    total: rows.length,
    invalid: rows.length - runnable.length,
    runnable: runnable.length,
    pending: runnable.length - done.length,
    hasResults: done.length > 0,
    mapped: mappedRows.length,
    multiple: mappedRows.filter((r) => r.status === "multiple").length,
    notFound,
    coverage: pct(mappedRows.length, done.length),
    venueLinked,
    pctVenue: pct(venueLinked, mappedRows.length),
    sheetGroups,
    declared: declaredRows.length,
    listings: listingRows.length,
    listingsNative: listingRows.filter((r) => r.link === "native").length,
    native,
    needsMapping,
    linkUnmapped,
    pctNative: pct(native, declaredRows.length),
    byClass,
    conclusion: "",
  };
  a.conclusion = conclude(a);
  return a;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** One paragraph, generated from the numbers. */
export function conclude(a: Analysis): string {
  if (!a.hasResults) return "";
  const parts: string[] = [];
  parts.push(`${a.pctVenue.toFixed(0)}% of mapped rows are venue-linked for free (${a.venueLinked} of ${a.mapped}).`);
  if (a.declared > 0) {
    const need = a.declared - a.native;
    parts.push(
      `${need} of ${a.declared} declared cross-asset links need mapping` +
        (a.native ? `; ${a.native} already ${a.native === 1 ? "resolves" : "resolve"} natively through a shared FIGI` : ": none resolves natively through a shared FIGI") +
        (a.linkUnmapped ? ` (${a.linkUnmapped} because one side is not in OpenFIGI)` : "") +
        ".",
    );
  } else parts.push("No cross-asset links declared: add underlying identifiers to test them.");
  if (a.listings) {
    const all = a.listingsNative === a.listings;
    const how = all ? (a.listings === 1 ? "resolves" : "all resolve") : `${a.listingsNative} of them ${a.listingsNative === 1 ? "resolves" : "resolve"}`;
    parts.push(`${plural(a.listings, "declared listing")} (same shares on another venue): ${how} natively. That is venue matching, not a cross-asset link.`);
  }
  parts.push(a.notFound ? `${plural(a.notFound, "row")} not found in OpenFIGI: a coverage gap of ${(100 - a.coverage).toFixed(0)}%.` : "Every row was found in OpenFIGI.");
  if (a.multiple) parts.push(`${plural(a.multiple, "row")} matched more than one instrument: check them.`);
  if (a.pending) parts.push(`${plural(a.pending, "row")} still to run.`);
  return parts.join(" ");
}

export interface VendorShare {
  /** Fraction of checked links the vendor must supply (0–1). */
  share: number;
  need: number;
  of: number;
  basis: string;
}

/**
 * How much of the linking work free OpenFIGI leaves for the vendor, from the live results:
 * declared cross-asset links that don't resolve natively, plus rows OpenFIGI can't find,
 * over everything checked. null = nothing run yet.
 */
export function vendorShare(a: Analysis): VendorShare | null {
  if (!a.hasResults) return null;
  const orphans = a.rows.filter((r) => (r.status === "not-found" || r.status === "error") && !r.declared).length;
  // Only cross-asset links carry paid value; listings are venue matching, already free (a.declared excludes them).
  const open = a.declared - a.native;
  const need = open + orphans;
  const of = a.declared + orphans;
  const lst = a.listings ? `; ${a.listings} listing link${a.listings === 1 ? "" : "s"} left out as venue matching` : "";
  if (of === 0) return { share: 0, need: 0, of: 0, basis: `No declared cross-asset links and every row found: free OpenFIGI covers the sheet${lst}.` };
  return { share: need / of, need, of, basis: `${need} of ${of} links need the vendor (${open} cross-asset link${open === 1 ? "" : "s"} not native${orphans ? `, ${orphans} row${orphans === 1 ? "" : "s"} not found` : ""}${lst}).` };
}


/** The thin-or-confirmed sentence used by the verdict bar and the memo. */
export function gapSentence(a: Analysis | null): string {
  if (!a || !a.hasResults) return "";
  if (a.declared > 0) {
    const need = a.declared - a.native;
    return need / a.declared >= 0.5
      ? ` FIGI check: ${need} of ${a.declared} declared cross-asset links need mapping, so the gap is real.`
      : ` FIGI check: ${a.native} of ${a.declared} declared links already ${a.native === 1 ? "resolves" : "resolve"} natively, so the gap is thin.`;
  }
  return ` FIGI check: ${a.pctVenue.toFixed(0)}% venue-linked for free; no cross-asset links declared.`;
}

export const STATUS_LABEL: Record<RowStatus, string> = {
  invalid: "Invalid",
  pending: "Not run",
  mapped: "Mapped",
  multiple: "Multiple matches",
  "not-found": "Not found",
  error: "Error",
};

export const LINK_LABEL: Record<LinkResult, string> = {
  native: "Resolved natively",
  "needs-mapping": "Needs mapping",
  unmapped: "Side not found",
  pending: "Not run",
  none: "",
};

/** Results as CSV rows: the user's columns, then what OpenFIGI said and what we computed. */
export function resultTable(a: Analysis): string[][] {
  const head = [
    "row",
    ...SHEET_COLUMNS,
    "status",
    "message",
    "asset_class_used",
    "figi",
    "composite_figi",
    "share_class_figi",
    "openfigi_name",
    "security_type",
    "security_type2",
    "market_sector_returned",
    "primary_exch",
    "venues_linked",
    "venue_linked_free",
    "sheet_rows_same_share_class",
    "underlying_figi",
    "underlying_status",
    "cross_asset_link",
    "link_via",
  ];
  const body = a.rows.map((r) => {
    const p = r.result?.primary;
    const u = r.underlyingResult;
    return [
      String(r.n),
      ...SHEET_COLUMNS.map((c) => r.row[c]),
      STATUS_LABEL[r.status],
      r.status === "invalid" ? r.check.errors.join(" ") : (r.result?.message ?? ""),
      r.cls,
      p?.figi ?? "",
      p?.compositeFIGI ?? "",
      p?.shareClassFIGI ?? "",
      p?.name ?? "",
      p?.securityType ?? "",
      p?.securityType2 ?? "",
      p?.marketSector ?? "",
      p?.exchCode ?? "",
      r.venues.length ? String(r.venues.length) : "",
      r.venueLinked === null ? "" : r.venueLinked ? "yes" : "no",
      r.sheetPeers.join(" "),
      u?.primary?.figi ?? "",
      r.declared ? (u ? (u.status === "ok" ? "mapped" : "not found") : "not run") : "",
      LINK_LABEL[r.link],
      r.linkVia ?? "",
    ];
  });
  return [head, ...body];
}
