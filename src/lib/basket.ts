import { SHEET_COLUMNS, jobKey, type AssetClass, type FigiResult, type MappingJob, type SheetCol, type SheetRow } from "./figi-types.ts";

// The instrument sheet: the user's own rows (uploaded, typed or the starter basket). Public identifiers only.

export const MAX_ROWS = 500;

export const ASSET_CLASSES: AssetClass[] = ["Equity", "ADR / GDR", "ETF", "Future", "Option", "Convertible", "Bond", "Other"];

/** Classes whose economics depend on an instrument in another asset class. */
export const DERIVED_CLASSES = new Set<AssetClass>(["ADR / GDR", "Future", "Option", "Convertible"]);

export type IdType = "TICKER" | "ID_ISIN" | "ID_CUSIP" | "ID_SEDOL" | "ID_BB_GLOBAL" | "OCC_SYMBOL";
export const ID_TYPES: { value: IdType; label: string; hint: string }[] = [
  { value: "TICKER", label: "Ticker", hint: "AAPL, 7203, ESH7, MSTR 0 12/01/29" },
  { value: "ID_ISIN", label: "ISIN", hint: "US0378331005" },
  { value: "ID_CUSIP", label: "CUSIP", hint: "037833100" },
  { value: "ID_SEDOL", label: "SEDOL", hint: "2046251" },
  { value: "ID_BB_GLOBAL", label: "FIGI", hint: "BBG000B9XRY4" },
  { value: "OCC_SYMBOL", label: "OCC option", hint: "SPY 271217C00600000" },
];

/** OpenFIGI market sectors (marketSecDes). Needed for non-equity tickers: futures = Index/Comdty/Curncy, bonds = Corp/Govt. */
export const SECTORS = ["Equity", "Index", "Comdty", "Curncy", "Corp", "Govt", "Mtge", "Muni", "Pfd", "M-Mkt"] as const;

export const RELATIONSHIPS = ["ADR of", "Listing of", "Option on", "Future on", "Convertible into", "ETF tracking", "Other"] as const;

const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const FIGI_RE = /^BBG[0-9A-Z]{9}$/;
const CUSIP_RE = /^\d{3}[0-9A-Z]{5}\d$/;
const SEDOL_RE = /^(?=.*\d)[0-9BCDFGHJKLMNPQRSTVWXYZ]{6}\d$/;
const OCC_RE = /^([A-Z0-9]{1,6})\s*(\d{6}[CP]\d{8})$/;
const EXCH_RE = /^[A-Z0-9]{2}$/;

export function detectIdType(text: string): IdType {
  const t = text.toUpperCase().trim();
  if (FIGI_RE.test(t)) return "ID_BB_GLOBAL";
  if (ISIN_RE.test(t)) return "ID_ISIN";
  if (OCC_RE.test(t) && t.replace(/\s/g, "").length >= 16) return "OCC_SYMBOL";
  if (CUSIP_RE.test(t)) return "ID_CUSIP";
  if (SEDOL_RE.test(t)) return "ID_SEDOL";
  return "TICKER";
}

/** "" = auto-detect; null = not a known id type. */
export function matchIdType(s: string): IdType | "" | null {
  const t = s.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!t || t === "auto") return "";
  const m: Record<string, IdType> = {
    ticker: "TICKER",
    isin: "ID_ISIN",
    id_isin: "ID_ISIN",
    cusip: "ID_CUSIP",
    id_cusip: "ID_CUSIP",
    sedol: "ID_SEDOL",
    id_sedol: "ID_SEDOL",
    figi: "ID_BB_GLOBAL",
    id_bb_global: "ID_BB_GLOBAL",
    occ: "OCC_SYMBOL",
    occ_symbol: "OCC_SYMBOL",
  };
  return m[t] ?? null;
}

export function matchSector(s: string): string | "" | null {
  const t = s.trim().toLowerCase();
  if (!t) return "";
  return SECTORS.find((x) => x.toLowerCase() === t) ?? null;
}

/** undefined = blank / auto; null = not a known class. */
export function matchClass(s: string): AssetClass | undefined | null {
  const t = s.trim().toLowerCase();
  if (!t || t === "auto") return undefined;
  const alias: Record<string, AssetClass> = {
    adr: "ADR / GDR",
    gdr: "ADR / GDR",
    "adr/gdr": "ADR / GDR",
    "depositary receipt": "ADR / GDR",
    stock: "Equity",
    share: "Equity",
    shares: "Equity",
    equity: "Equity",
    etf: "ETF",
    etp: "ETF",
    fund: "ETF",
    future: "Future",
    futures: "Future",
    "index future": "Future",
    option: "Option",
    options: "Option",
    "listed option": "Option",
    convertible: "Convertible",
    cb: "Convertible",
    bond: "Bond",
    other: "Other",
  };
  return alias[t] ?? ASSET_CLASSES.find((c) => c.toLowerCase() === t) ?? null;
}

let seq = 0;
export const newRowId = () => `r${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function blankRow(patch: Partial<SheetRow> = {}): SheetRow {
  const r = Object.fromEntries(SHEET_COLUMNS.map((c) => [c, ""])) as Record<SheetCol, string>;
  return { id: newRowId(), ...r, ...patch };
}

export interface RowCheck {
  errors: string[];
  warnings: string[];
  job?: MappingJob;
  underlying?: MappingJob;
  /** Class the user gave (undefined = infer from OpenFIGI). */
  assetClass?: AssetClass;
  relationship?: string;
}

/** Build one OpenFIGI mapping job from identifier cells. */
function buildJob(idTypeRaw: string, idValueRaw: string, exchRaw: string, sectorRaw: string, cls: AssetClass | undefined, what: string): { job?: MappingJob; error?: string } {
  let text = idValueRaw.trim().toUpperCase().replace(/\s+/g, " ");
  if (!text) return { error: `${what}: id_value is empty.` };
  let exchange = exchRaw.trim().toUpperCase() || undefined;
  const sec = matchSector(sectorRaw);
  if (sec === null) return { error: `${what}: unknown market_sector "${sectorRaw.trim()}" (use ${SECTORS.join(", ")}).` };
  let sector: string | undefined = sec || undefined;

  // Bloomberg-style shorthand in the value cell: "AAPL US", "ESH7 Index", "MSTR 0 12/01/29 Corp".
  const tail = text.match(/^(.*) (EQUITY|INDEX|COMDTY|CURNCY|CORP|GOVT|MTGE|MUNI|PFD|M-MKT)$/);
  if (tail) {
    text = tail[1];
    sector = sector ?? SECTORS.find((x) => x.toUpperCase() === tail[2]);
  } else {
    const parts = text.split(" ");
    // "AAPL US" → ticker + exchange, but only for equities: "Z H7" is a futures ticker.
    if (parts.length === 2 && EXCH_RE.test(parts[1]) && !OCC_RE.test(text) && !exchange && (!sector || sector === "Equity") && cls !== "Future") {
      text = parts[0];
      exchange = parts[1];
    }
  }
  if (!/^[A-Z0-9 ./_-]{1,40}$/.test(text)) return { error: `${what}: identifiers use letters, digits, spaces and . / - only.` };
  if (exchange && !EXCH_RE.test(exchange)) return { error: `${what}: exch_code is a 2-character Bloomberg code, e.g. US, LN, JT.` };

  const t = matchIdType(idTypeRaw);
  if (t === null) return { error: `${what}: unknown id_type "${idTypeRaw.trim()}" (use ${ID_TYPES.map((x) => x.value).join(", ")}).` };
  const idType = t || detectIdType(text);
  let idValue = text;
  if (idType === "OCC_SYMBOL") {
    const m = text.replace(/\s/g, "").match(/^([A-Z0-9]{1,6})(\d{6}[CP]\d{8})$/);
    if (!m) return { error: `${what}: OCC symbols look like SPY 271217C00600000.` };
    idValue = m[1].padEnd(6, " ") + m[2];
  }
  if (idType === "ID_ISIN" && !ISIN_RE.test(text)) return { error: `${what}: "${text}" is not an ISIN (12 characters, e.g. US0378331005).` };
  if (idType === "ID_BB_GLOBAL" && !FIGI_RE.test(text)) return { error: `${what}: "${text}" is not a FIGI (e.g. BBG000B9XRY4).` };
  if (idType === "ID_CUSIP" && !/^[0-9A-Z]{9}$/.test(text)) return { error: `${what}: CUSIPs are 9 characters.` };
  if (idType === "ID_SEDOL" && !/^[0-9A-Z]{7}$/.test(text)) return { error: `${what}: SEDOLs are 7 characters.` };

  // Tickers need context: equities default to US; futures to Index, bonds to Corp.
  if (idType === "TICKER" && !sector) {
    if (cls === "Future") sector = "Index";
    else if (cls === "Convertible" || cls === "Bond") sector = "Corp";
  }
  const equityTicker = idType === "TICKER" && (!sector || sector === "Equity");
  if (equityTicker && !exchange) exchange = "US";
  return {
    job: {
      idType,
      idValue,
      // exch_code filters a ticker lookup; for ISIN/CUSIP/SEDOL/FIGI it only picks which listing to show first.
      exchCode: equityTicker ? exchange : undefined,
      marketSecDes: idType === "TICKER" && sector && sector !== "Equity" ? sector : undefined,
      primaryExch: exchange ?? (idType === "OCC_SYMBOL" ? "US" : undefined),
    },
  };
}

/** Validate a row and turn it into the OpenFIGI jobs it needs (itself + its declared underlying). */
export function checkRow(row: SheetRow): RowCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  const cls = matchClass(row.asset_class);
  if (cls === null) errors.push(`Unknown asset_class "${row.asset_class.trim()}" (use ${ASSET_CLASSES.join(", ")}).`);
  const main = buildJob(row.id_type, row.id_value, row.exch_code, row.market_sector, cls ?? undefined, "Instrument");
  if (main.error) errors.push(main.error);

  let underlying: MappingJob | undefined;
  const hasUnder = Boolean(row.underlying_id_value.trim() || row.underlying_id_type.trim() || row.underlying_exch_code.trim());
  if (hasUnder) {
    const u = buildJob(row.underlying_id_type, row.underlying_id_value, row.underlying_exch_code, "", undefined, "Underlying");
    if (u.error) errors.push(u.error);
    else underlying = u.job;
    if (u.job && main.job && jobKey(u.job) === jobKey(main.job)) errors.push("Underlying is the same identifier as the instrument.");
  } else if (row.relationship.trim()) {
    warnings.push("relationship given but no underlying identifier: nothing to check.");
  }
  if (main.job && cls && DERIVED_CLASSES.has(cls) && !hasUnder) warnings.push(`${cls} without an underlying: add one to test the cross-asset link.`);

  const relationship = row.relationship.trim() || (hasUnder ? defaultRelationship(cls ?? undefined) : undefined);
  return { errors, warnings, job: errors.length ? undefined : main.job, underlying: errors.length ? undefined : underlying, assetClass: cls ?? undefined, relationship };
}

function defaultRelationship(cls?: AssetClass) {
  switch (cls) {
    case "ADR / GDR":
      return "ADR of";
    case "Option":
      return "Option on";
    case "Future":
      return "Future on";
    case "Convertible":
      return "Convertible into";
    case "ETF":
      return "ETF tracking";
    default:
      return "Linked to";
  }
}

// ---------- reading uploaded tables ----------

const HEADER_ALIASES: Record<SheetCol, string[]> = {
  id_type: ["id_type", "idtype", "identifier_type", "id type"],
  id_value: ["id_value", "identifier", "id", "ticker", "isin", "cusip", "sedol", "figi", "symbol", "security_id", "instrument_id"],
  exch_code: ["exch_code", "exchcode", "exchange", "exch", "exchange_code", "venue"],
  market_sector: ["market_sector", "marketsecdes", "sector", "market_sec_des"],
  asset_class: ["asset_class", "class", "asset_type", "instrument_type", "type"],
  name: ["name", "label", "description", "instrument", "security_name"],
  underlying_id_type: ["underlying_id_type", "underlying_idtype"],
  underlying_id_value: ["underlying_id_value", "underlying", "underlying_id", "underlier", "parent"],
  underlying_exch_code: ["underlying_exch_code", "underlying_exchange", "underlying_exch"],
  relationship: ["relationship", "relation", "link", "link_type"],
  notes: ["notes", "note", "comment", "comments"],
};

const norm = (c: string) => c.toLowerCase().trim().replace(/[\s/-]+/g, "_");

function headerMap(row: string[]): Partial<Record<SheetCol, number>> | null {
  const cells = row.map(norm);
  const out: Partial<Record<SheetCol, number>> = {};
  const taken = new Set<number>();
  for (const col of SHEET_COLUMNS) {
    const i = cells.findIndex((c, j) => !taken.has(j) && HEADER_ALIASES[col].includes(c));
    if (i >= 0) {
      out[col] = i;
      taken.add(i);
    }
  }
  return out.id_value === undefined ? null : out;
}

/**
 * Rows from an uploaded sheet (CSV or the first worksheet of an XLSX).
 * With a header row, columns can be in any order (template names or common aliases);
 * without one, the template's column order is assumed. Rows without an identifier are skipped;
 * rows that fail validation are kept so they can be fixed in the preview (the run skips them).
 */
export function rowsFromTable(table: unknown[][]): { rows: SheetRow[]; errors: string[]; skipped: number } {
  const errors: string[] = [];
  const text = table.map((r) => (Array.isArray(r) ? r : []).map((c) => (c == null ? "" : String(c).trim())));
  const header = text.findIndex((r) => r.some(Boolean));
  if (header < 0) return { rows: [], errors: ["The sheet is empty."], skipped: 0 };
  const map = headerMap(text[header]);
  const idCol = map?.id_value;
  const kind = idCol !== undefined ? matchIdType(norm(text[header][idCol])) : "";
  const start = map ? header + 1 : header;

  const rows: SheetRow[] = [];
  let skipped = 0;
  for (let i = start; i < text.length; i++) {
    const r = text[i];
    if (!r.some(Boolean) || r[0].startsWith("#")) continue;
    const cell = (col: SheetCol) => {
      const j = map ? map[col] : SHEET_COLUMNS.indexOf(col);
      return j === undefined ? "" : (r[j] ?? "");
    };
    const row = blankRow(Object.fromEntries(SHEET_COLUMNS.map((c) => [c, cell(c)])) as Partial<SheetRow>);
    if (!row.id_type && kind) row.id_type = kind; // header said "ISIN", "CUSIP"…
    if (!row.id_value) {
      skipped++;
      errors.push(`Row ${i + 1}: no id_value, skipped.`);
      continue;
    }
    if (rows.length >= MAX_ROWS) {
      const rest = text.slice(i).filter((x) => x.some(Boolean)).length;
      errors.push(`Only the first ${MAX_ROWS} rows were loaded; ${rest} more ignored.`);
      skipped += rest;
      break;
    }
    rows.push(row);
  }
  if (rows.length === 0 && errors.length === 0) errors.push("No instrument rows found under the header.");
  return { rows, errors, skipped };
}

/** "AAPL US", an ISIN, "ESH7 Index"… → one sheet row (command palette). */
export function shorthandRow(raw: string): SheetRow {
  return blankRow({ id_value: raw.trim() });
}

// ---------- CSV out ----------

const csvCell = (v: string | number | null | undefined) => {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows: (string | number | null | undefined)[][]) => rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

export const sheetToCsv = (rows: SheetRow[]) => toCsv([[...SHEET_COLUMNS], ...rows.map((r) => SHEET_COLUMNS.map((c) => r[c]))]);

// ---------- OpenFIGI → asset class ----------

/** Best guess at the asset class from what OpenFIGI returned. Convertibles can't be told apart from bonds. */
export function inferClass(r?: FigiResult): AssetClass | undefined {
  const p = r?.primary;
  if (!p) return undefined;
  const t = `${p.securityType ?? ""} ${p.securityType2 ?? ""}`.toLowerCase();
  if (/depositary receipt|\badr\b|\bgdr\b|ny reg/.test(t)) return "ADR / GDR";
  if (/\betp\b|\betf\b|exchange traded|mutual fund|\bfund\b|unit trust/.test(t)) return "ETF";
  if (/option/.test(t)) return "Option";
  if (/future/.test(t)) return "Future";
  if (/convertible/.test(t)) return "Convertible";
  if (p.marketSector === "Corp" || p.marketSector === "Govt" || p.marketSector === "Muni" || p.marketSector === "Mtge") return "Bond";
  if (/common stock|preference|preferred|reit|stapled|tracking stk|ordinary|equity/.test(t) || p.marketSector === "Equity") return "Equity";
  if (p.marketSector === "Index") return "Other";
  return "Other";
}

// ---------- starter basket (public identifiers) ----------

type S = Partial<Record<SheetCol, string>>;
const SAMPLE: S[] = [
  { id_type: "ID_ISIN", id_value: "JP3633400001", exch_code: "JT", asset_class: "Equity", name: "Toyota Motor (Tokyo)" },
  { id_type: "ID_ISIN", id_value: "US8923313071", exch_code: "US", asset_class: "ADR", name: "Toyota Motor ADR", underlying_id_type: "ID_ISIN", underlying_id_value: "JP3633400001", underlying_exch_code: "JT", relationship: "ADR of" },
  { id_type: "ID_ISIN", id_value: "GB00BP6MXD84", exch_code: "LN", asset_class: "Equity", name: "Shell (London)" },
  { id_type: "ID_ISIN", id_value: "US7802593050", exch_code: "US", asset_class: "ADR", name: "Shell ADR", underlying_id_type: "ID_ISIN", underlying_id_value: "GB00BP6MXD84", underlying_exch_code: "LN", relationship: "ADR of" },
  { id_type: "ID_ISIN", id_value: "NL0010273215", exch_code: "NA", asset_class: "Equity", name: "ASML (Amsterdam)" },
  { id_type: "ID_ISIN", id_value: "USN070592100", exch_code: "US", asset_class: "ADR", name: "ASML NY registry shares", underlying_id_type: "ID_ISIN", underlying_id_value: "NL0010273215", underlying_exch_code: "NA", relationship: "ADR of" },
  { id_type: "ID_ISIN", id_value: "INE009A01021", exch_code: "IS", asset_class: "Equity", name: "Infosys (NSE)" },
  { id_type: "ID_ISIN", id_value: "US4567881085", exch_code: "US", asset_class: "ADR", name: "Infosys ADR", underlying_id_type: "ID_ISIN", underlying_id_value: "INE009A01021", underlying_exch_code: "IS", relationship: "ADR of" },
  { id_type: "ID_ISIN", id_value: "TW0002330008", exch_code: "TT", asset_class: "Equity", name: "TSMC (Taiwan)" },
  { id_type: "ID_ISIN", id_value: "US8740391003", exch_code: "US", asset_class: "ADR", name: "TSMC ADR", underlying_id_type: "ID_ISIN", underlying_id_value: "TW0002330008", underlying_exch_code: "TT", relationship: "ADR of" },
  { id_type: "ID_ISIN", id_value: "JP3435000009", exch_code: "JT", asset_class: "Equity", name: "Sony Group (Tokyo)" },
  { id_type: "ID_ISIN", id_value: "US8356993076", exch_code: "US", asset_class: "ADR", name: "Sony Group ADR", underlying_id_type: "ID_ISIN", underlying_id_value: "JP3435000009", underlying_exch_code: "JT", relationship: "ADR of" },
  { id_type: "ID_ISIN", id_value: "GB0005405286", exch_code: "LN", asset_class: "Equity", name: "HSBC (London)" },
  { id_type: "TICKER", id_value: "5", exch_code: "HK", asset_class: "Equity", name: "HSBC (Hong Kong)", underlying_id_type: "ID_ISIN", underlying_id_value: "GB0005405286", underlying_exch_code: "LN", relationship: "Listing of", notes: "Same shares, second venue" },
  { id_type: "ID_ISIN", id_value: "US5949724083", exch_code: "US", asset_class: "Equity", name: "Strategy Inc (Nasdaq)" },
  { id_type: "TICKER", id_value: "MSTR 0 12/01/29", market_sector: "Corp", asset_class: "Convertible", name: "Strategy 0% convertible 2029", underlying_id_type: "ID_ISIN", underlying_id_value: "US5949724083", underlying_exch_code: "US", relationship: "Convertible into" },
  { id_type: "TICKER", id_value: "ESH7", market_sector: "Index", asset_class: "Future", name: "S&P 500 E-mini, Mar-27", underlying_id_type: "TICKER", underlying_id_value: "SPX Index", relationship: "Future on" },
  { id_type: "TICKER", id_value: "NKH7", market_sector: "Index", asset_class: "Future", name: "Nikkei 225, Mar-27", underlying_id_type: "TICKER", underlying_id_value: "NKY Index", relationship: "Future on" },
  { id_type: "TICKER", id_value: "VGH7", market_sector: "Index", asset_class: "Future", name: "Euro Stoxx 50, Mar-27", underlying_id_type: "TICKER", underlying_id_value: "SX5E Index", relationship: "Future on" },
  { id_type: "TICKER", id_value: "Z H7", market_sector: "Index", asset_class: "Future", name: "FTSE 100, Mar-27", underlying_id_type: "TICKER", underlying_id_value: "UKX Index", relationship: "Future on" },
  { id_type: "ID_ISIN", id_value: "US78462F1030", exch_code: "US", asset_class: "ETF", name: "SPDR S&P 500 ETF", underlying_id_type: "TICKER", underlying_id_value: "SPX Index", relationship: "ETF tracking" },
  { id_type: "OCC_SYMBOL", id_value: "SPY   271217C00600000", asset_class: "Option", name: "SPY Dec-27 600 call", underlying_id_type: "ID_ISIN", underlying_id_value: "US78462F1030", underlying_exch_code: "US", relationship: "Option on" },
  { id_type: "OCC_SYMBOL", id_value: "ASML  270115C01000000", asset_class: "Option", name: "ASML Jan-27 1000 call", underlying_id_type: "ID_ISIN", underlying_id_value: "USN070592100", underlying_exch_code: "US", relationship: "Option on" },
  { id_type: "ID_ISIN", id_value: "US46434G8226", exch_code: "US", asset_class: "ETF", name: "iShares MSCI Japan ETF" },
  { id_type: "ID_ISIN", id_value: "US46429B5984", exch_code: "US", asset_class: "ETF", name: "iShares MSCI India ETF" },
  { id_type: "ID_ISIN", id_value: "IE00B3RBWM25", exch_code: "LN", asset_class: "ETF", name: "Vanguard FTSE All-World (UCITS)" },
];

/** The starter basket, as fresh sheet rows. */
export const sampleRows = (): SheetRow[] => SAMPLE.map((s) => blankRow(s));
