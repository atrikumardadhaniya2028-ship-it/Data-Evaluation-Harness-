import type { BasketItem } from "./figi-types";

// Illustrative sample basket. Public identifiers only; no internal data.
export const DEFAULT_BASKET: BasketItem[] = [
  // Cross-listed stocks and their ADRs / NY shares
  { id: "toyota", label: "Toyota Motor (Tokyo)", assetClass: "Equity", group: "Toyota", idType: "ID_ISIN", idValue: "JP3633400001", primaryExch: "JT" },
  { id: "toyota-adr", label: "Toyota Motor ADR", assetClass: "ADR", group: "Toyota", underlying: "Toyota Motor (Tokyo)", idType: "ID_ISIN", idValue: "US8923313071", primaryExch: "US" },
  { id: "shell", label: "Shell (London)", assetClass: "Equity", group: "Shell", idType: "ID_ISIN", idValue: "GB00BP6MXD84", primaryExch: "LN" },
  { id: "shell-adr", label: "Shell ADR", assetClass: "ADR", group: "Shell", underlying: "Shell (London)", idType: "ID_ISIN", idValue: "US7802593050", primaryExch: "US" },
  { id: "asml", label: "ASML (Amsterdam)", assetClass: "Equity", group: "ASML", idType: "ID_ISIN", idValue: "NL0010273215", primaryExch: "NA" },
  { id: "asml-ny", label: "ASML NY registry shares", assetClass: "ADR", group: "ASML", underlying: "ASML (Amsterdam)", idType: "ID_ISIN", idValue: "USN070592100", primaryExch: "US" },
  { id: "infosys", label: "Infosys (NSE)", assetClass: "Equity", group: "Infosys", idType: "ID_ISIN", idValue: "INE009A01021", primaryExch: "IS" },
  { id: "infosys-adr", label: "Infosys ADR", assetClass: "ADR", group: "Infosys", underlying: "Infosys (NSE)", idType: "ID_ISIN", idValue: "US4567881085", primaryExch: "US" },
  { id: "tsmc", label: "TSMC (Taiwan)", assetClass: "Equity", group: "TSMC", idType: "ID_ISIN", idValue: "TW0002330008", primaryExch: "TT" },
  { id: "tsmc-adr", label: "TSMC ADR", assetClass: "ADR", group: "TSMC", underlying: "TSMC (Taiwan)", idType: "ID_ISIN", idValue: "US8740391003", primaryExch: "US" },
  { id: "sony", label: "Sony Group (Tokyo)", assetClass: "Equity", group: "Sony", idType: "ID_ISIN", idValue: "JP3435000009", primaryExch: "JT" },
  { id: "sony-adr", label: "Sony Group ADR", assetClass: "ADR", group: "Sony", underlying: "Sony Group (Tokyo)", idType: "ID_ISIN", idValue: "US8356993076", primaryExch: "US" },
  { id: "hsbc", label: "HSBC (London + Hong Kong)", assetClass: "Equity", group: "HSBC", idType: "ID_ISIN", idValue: "GB0005405286", primaryExch: "LN" },
  { id: "mstr", label: "Strategy Inc (Nasdaq)", assetClass: "Equity", group: "Strategy", idType: "ID_ISIN", idValue: "US5949724083", primaryExch: "US" },

  // Index futures
  { id: "es", label: "S&P 500 E-mini, Mar-27", assetClass: "Index future", group: "S&P 500", underlying: "S&P 500 index", idType: "TICKER", idValue: "ESH7", marketSecDes: "Index" },
  { id: "nk", label: "Nikkei 225, Mar-27", assetClass: "Index future", group: "Nikkei 225", underlying: "Nikkei 225 index", idType: "TICKER", idValue: "NKH7", marketSecDes: "Index" },
  { id: "vg", label: "Euro Stoxx 50, Mar-27", assetClass: "Index future", group: "Euro Stoxx 50", underlying: "Euro Stoxx 50 index", idType: "TICKER", idValue: "VGH7", marketSecDes: "Index" },
  { id: "z", label: "FTSE 100, Mar-27", assetClass: "Index future", group: "FTSE 100", underlying: "FTSE 100 index", idType: "TICKER", idValue: "Z H7", marketSecDes: "Index" },

  // Listed options
  { id: "spy-c600", label: "SPY Dec-27 600 call", assetClass: "Listed option", group: "S&P 500", underlying: "SPDR S&P 500 ETF", idType: "OCC_SYMBOL", idValue: "SPY   271217C00600000", primaryExch: "US" },
  { id: "asml-c1000", label: "ASML Jan-27 1000 call", assetClass: "Listed option", group: "ASML", underlying: "ASML NY registry shares", idType: "OCC_SYMBOL", idValue: "ASML  270115C01000000", primaryExch: "US" },

  // ETFs
  { id: "spy", label: "SPDR S&P 500 ETF", assetClass: "ETF", group: "S&P 500", idType: "ID_ISIN", idValue: "US78462F1030", primaryExch: "US" },
  { id: "ewj", label: "iShares MSCI Japan ETF", assetClass: "ETF", group: "Japan", idType: "ID_ISIN", idValue: "US46434G8226", primaryExch: "US" },
  { id: "inda", label: "iShares MSCI India ETF", assetClass: "ETF", group: "India", idType: "ID_ISIN", idValue: "US46429B5984", primaryExch: "US" },
  { id: "vwrl", label: "Vanguard FTSE All-World (UCITS)", assetClass: "ETF", group: "All-World", idType: "ID_ISIN", idValue: "IE00B3RBWM25", primaryExch: "LN" },

  // Convertible
  { id: "mstr-cv29", label: "Strategy 0% convertible 2029", assetClass: "Convertible", group: "Strategy", underlying: "Strategy Inc (Nasdaq)", idType: "TICKER", idValue: "MSTR 0 12/01/29", marketSecDes: "Corp" },
];

const ISIN_RE = /^[A-Z]{2}[A-Z0-9]{9}\d$/;
const OCC_RE = /^[A-Z0-9]{1,6}\s*\d{6}[CP]\d{8}$/;

/**
 * Parse a free-text identifier typed by the user.
 *  - ISIN                        → ID_ISIN
 *  - OCC option symbol           → OCC_SYMBOL (padded to 21 chars)
 *  - "ESM7 Index" / "... Corp"   → TICKER + marketSecDes
 *  - "AAPL US"                   → TICKER + exchCode
 *  - "AAPL"                      → TICKER (US)
 */
export function parseUserIdentifier(raw: string): BasketItem | null {
  const text = raw.trim().toUpperCase().replace(/\s+/g, " ");
  if (!text) return null;
  const id = `user-${text.replace(/[^A-Z0-9]/g, "-")}-${Date.now().toString(36)}`;
  const base = { id, label: raw.trim(), group: `user:${text}`, userAdded: true } as const;

  if (ISIN_RE.test(text)) {
    return { ...base, assetClass: "Equity", idType: "ID_ISIN", idValue: text };
  }
  const occ = text.replace(/\s/g, "");
  if (OCC_RE.test(text) || OCC_RE.test(occ)) {
    const m = occ.match(/^([A-Z0-9]{1,6})(\d{6}[CP]\d{8})$/);
    if (m) {
      return { ...base, assetClass: "Listed option", idType: "OCC_SYMBOL", idValue: m[1].padEnd(6, " ") + m[2], primaryExch: "US" };
    }
  }
  const sectorMatch = text.match(/^(.*) (INDEX|CORP|COMDTY|CURNCY|EQUITY|GOVT|MTGE|MUNI|PFD|M-MKT)$/);
  if (sectorMatch) {
    const sector = sectorMatch[2].charAt(0) + sectorMatch[2].slice(1).toLowerCase();
    const assetClass = sector === "Index" ? "Index future" : sector === "Corp" ? "Convertible" : "Equity";
    return { ...base, assetClass, idType: "TICKER", idValue: sectorMatch[1], marketSecDes: sector === "M-mkt" ? "M-Mkt" : sector };
  }
  const parts = text.split(" ");
  if (parts.length === 2 && /^[A-Z0-9]{2}$/.test(parts[1])) {
    return { ...base, assetClass: "Equity", idType: "TICKER", idValue: parts[0], exchCode: parts[1], primaryExch: parts[1] };
  }
  return { ...base, assetClass: "Equity", idType: "TICKER", idValue: text, exchCode: "US", primaryExch: "US" };
}
