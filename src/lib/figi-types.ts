// Shared types for the OpenFIGI gap check (client + server).

export type AssetClass = "Equity" | "ADR" | "Index future" | "Listed option" | "ETF" | "Convertible";

/** One instrument in the sample basket (illustrative). */
export interface BasketItem {
  id: string;
  label: string;
  assetClass: AssetClass;
  /** Issuer / underlying family. Items in the same group are economically related. */
  group: string;
  /** What this instrument should link to in another asset class, if anything. */
  underlying?: string;
  idType: string;
  idValue: string;
  exchCode?: string;
  marketSecDes?: string;
  /** Preferred venue (Bloomberg exchCode) to show as the primary listing. */
  primaryExch?: string;
  userAdded?: boolean;
}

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
  snapshotDate?: string;
  keyUsed: boolean;
  /** Deployment diagnostics: names only, never values. */
  env?: { vercelEnv: string | null; commit: string | null; figiVarNames: string[] };
  batches: number;
  retries: number;
  elapsedMs: number;
  results: FigiResult[];
}

export type MappingJob = Pick<BasketItem, "idType" | "idValue" | "exchCode" | "marketSecDes"> & {
  primaryExch?: string;
};

export function jobKey(j: MappingJob): string {
  return [j.idType, j.idValue, j.exchCode ?? "", j.marketSecDes ?? ""].join("|");
}
