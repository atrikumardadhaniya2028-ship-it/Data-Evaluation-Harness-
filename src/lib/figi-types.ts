// Shared types for the OpenFIGI gap check (client + server).

export type AssetClass = "Equity" | "ADR / GDR" | "ETF" | "Future" | "Option" | "Convertible" | "Bond" | "Other";

/** Upload template columns, in order. Every value is kept as text so cells stay editable. */
export const SHEET_COLUMNS = [
  "id_type",
  "id_value",
  "exch_code",
  "market_sector",
  "asset_class",
  "name",
  "underlying_id_type",
  "underlying_id_value",
  "underlying_exch_code",
  "relationship",
  "notes",
] as const;
export type SheetCol = (typeof SHEET_COLUMNS)[number];

/** One row of the user's instrument sheet. Public identifiers only. */
export type SheetRow = { id: string } & Record<SheetCol, string>;

/** A single OpenFIGI listing, as returned by /v3/mapping. */
export interface FigiListing {
  figi: string;
  ticker: string | null;
  exchCode: string | null;
  name: string | null;
  securityType: string | null;
  securityType2: string | null;
  marketSector: string | null;
  compositeFIGI: string | null;
  shareClassFIGI: string | null;
}

export type ResultSource = "live" | "snapshot" | "none";

/** Server-side summary of one mapping job. */
export interface FigiResult {
  key: string;
  status: "ok" | "warning" | "error";
  message?: string;
  /** "multiple" = the identifier matched more than one distinct instrument (several share classes). */
  match?: "single" | "multiple";
  /** OpenFIGI rate-limited this job; the client should wait and send it again. */
  retryable?: boolean;
  source: ResultSource;
  /** Number of listings OpenFIGI returned for the identifier. */
  listings: number;
  /** Distinct venues (exchCodes) among all listings. */
  venues: string[];
  /** Venues that share the primary listing's share-class FIGI (or composite FIGI when no share class). */
  linkedVenues: string[];
  primary?: FigiListing;
  shareClassFIGIs: string[];
  compositeFIGIs: string[];
}

export interface FigiResponse {
  source: "live" | "snapshot" | "mixed";
  /** Some jobs hit OpenFIGI's rate limit; retry them after this many ms. */
  retryAfterMs?: number;
  snapshotDate?: string;
  keyUsed: boolean;
  /** Which deployment answered (Vercel system variables). */
  env?: { vercelEnv: string | null; commit: string | null };
  batches: number;
  retries: number;
  elapsedMs: number;
  results: FigiResult[];
}

export interface MappingJob {
  idType: string;
  idValue: string;
  exchCode?: string;
  marketSecDes?: string;
  /** Venue to show as the primary listing (does not filter the lookup). */
  primaryExch?: string;
}

export function jobKey(j: MappingJob): string {
  return [j.idType, j.idValue, j.exchCode ?? "", j.marketSecDes ?? ""].join("|");
}
