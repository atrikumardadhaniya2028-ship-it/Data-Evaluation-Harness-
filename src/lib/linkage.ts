import { jobKey, type BasketItem, type FigiResponse, type FigiResult } from "./figi-types";

export type UnderlyingLink = "yes" | "name-only" | "no-field" | "n/a";

export interface GapRow {
  item: BasketItem;
  result?: FigiResult;
  acrossVenues: boolean | null; // null = not mapped
  toUnderlying: UnderlyingLink;
  hint?: string;
}

export interface GapSummary {
  rows: GapRow[];
  mapped: number;
  venueLinked: number;
  needsLink: number; // instruments whose economics depend on another asset class
  crossLinked: number;
  nameOnly: number;
  pctVenue: number;
  pctCross: number;
}

const DERIVED = new Set(["ADR", "Index future", "Listed option", "Convertible"]);

/**
 * Derive linkage purely from what OpenFIGI returned:
 *  - across venues: the primary listing's share-class (or composite) FIGI spans more than one venue.
 *  - to underlying: some FIGI on this instrument equals a FIGI on a related instrument in another asset class.
 */
export function analyse(basket: BasketItem[], resp: FigiResponse | null): GapSummary {
  const byKey = new Map(resp?.results.map((r) => [r.key, r]) ?? []);
  const figisOf = (r?: FigiResult) =>
    new Set([...(r?.shareClassFIGIs ?? []), ...(r?.compositeFIGIs ?? []), r?.primary?.figi].filter(Boolean) as string[]);

  const rows: GapRow[] = basket.map((item) => {
    const result = byKey.get(jobKey(item));
    const ok = result?.status === "ok";
    const acrossVenues = ok ? result!.linkedVenues.length > 1 : null;

    let toUnderlying: UnderlyingLink = "n/a";
    let hint: string | undefined;
    const isDerived = DERIVED.has(item.assetClass);
    if (ok && isDerived) {
      const mine = figisOf(result);
      const related = basket.filter((b) => b.id !== item.id && item.underlying && b.label === item.underlying);
      const relatedFigis = related.map((b) => figisOf(byKey.get(jobKey(b))));
      if (relatedFigis.some((s) => [...s].some((f) => mine.has(f)))) {
        toUnderlying = "yes";
      } else if (related.length > 0) {
        toUnderlying = "name-only";
        hint = `Related to ${related.map((r) => r.label).join(", ")} only by name: no shared FIGI.`;
      } else {
        toUnderlying = "no-field";
        hint = `${item.underlying ?? "Underlying"} not reachable: FIGI has no underlying field.`;
      }
    }
    return { item, result, acrossVenues, toUnderlying, hint };
  });

  const mappedRows = rows.filter((r) => r.result?.status === "ok");
  const venueLinked = mappedRows.filter((r) => r.acrossVenues).length;
  const derived = mappedRows.filter((r) => r.toUnderlying !== "n/a");
  const crossLinked = derived.filter((r) => r.toUnderlying === "yes").length;
  return {
    rows,
    mapped: mappedRows.length,
    venueLinked,
    needsLink: derived.length,
    crossLinked,
    nameOnly: derived.filter((r) => r.toUnderlying === "name-only").length,
    pctVenue: mappedRows.length ? (100 * venueLinked) / mappedRows.length : 0,
    pctCross: derived.length ? (100 * crossLinked) / derived.length : 0,
  };
}
