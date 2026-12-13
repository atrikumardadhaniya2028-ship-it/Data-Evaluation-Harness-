// Sheet input + analysis tests: validation, uploads, and the numbers computed from OpenFIGI results.
import assert from "node:assert/strict";
import { test } from "node:test";
import Papa from "papaparse";
import { blankRow, checkRow, detectIdType, inferClass, rowsFromTable, sampleRows, sheetToCsv } from "../src/lib/basket.ts";
import { jobKey } from "../src/lib/figi-types.ts";
import { analyse, vendorShare } from "../src/lib/linkage.ts";
import { PRESETS, valueLines, verdict, DEFAULT_SPONSORS, DEFAULT_LEVERS } from "../src/lib/model.ts";

test("detects identifier types", () => {
  assert.equal(detectIdType("US0378331005"), "ID_ISIN");
  assert.equal(detectIdType("BBG000B9XRY4"), "ID_BB_GLOBAL");
  assert.equal(detectIdType("037833100"), "ID_CUSIP");
  assert.equal(detectIdType("2046251"), "ID_SEDOL");
  assert.equal(detectIdType("SPY 271217C00600000"), "OCC_SYMBOL");
  assert.equal(detectIdType("AAPL"), "TICKER");
});

test("row validation builds OpenFIGI jobs or row-level errors", () => {
  const eq = checkRow(blankRow({ id_value: "aapl us" })).job;
  assert.deepEqual([eq.idType, eq.idValue, eq.exchCode], ["TICKER", "AAPL", "US"]);
  const fut = checkRow(blankRow({ id_type: "TICKER", id_value: "ESH7", asset_class: "Future" })).job;
  assert.equal(fut.marketSecDes, "Index");
  const occ = checkRow(blankRow({ id_value: "SPY 271217C00600000" })).job;
  assert.equal(occ.idValue, "SPY   271217C00600000");
  const adr = checkRow(blankRow({ id_value: "US8923313071", asset_class: "ADR", underlying_id_value: "JP3633400001", underlying_exch_code: "JT" }));
  assert.equal(adr.underlying.idType, "ID_ISIN");
  assert.equal(adr.relationship, "ADR of");
  assert.match(checkRow(blankRow({ id_type: "ID_ISIN", id_value: "XX1" })).errors[0], /not an ISIN/);
  assert.match(checkRow(blankRow({ id_value: "AAPL", asset_class: "spaceship" })).errors[0], /Unknown asset_class/);
  assert.match(checkRow(blankRow({ id_value: "AAPL", exch_code: "NYSE" })).errors[0], /2-character/);
  assert.match(checkRow(blankRow({ id_value: "AAPL", id_type: "WKN" })).errors[0], /unknown id_type/);
});

test("upload: template headers in any order, aliases, blank ids skipped, 500-row cap", () => {
  const { rows, errors } = rowsFromTable([
    ["Name", "ISIN", "asset_class", "underlying_id_value"],
    ["Toyota", "JP3633400001", "Equity", ""],
    ["Toyota ADR", "US8923313071", "ADR", "JP3633400001"],
    ["Blank", "", "Equity", ""],
    ["Broken", "NOTANISIN", "Equity", ""],
  ]);
  assert.equal(rows.length, 3);
  assert.equal(rows[0].id_type, "ID_ISIN"); // from the "ISIN" header
  assert.equal(rows[1].underlying_id_value, "JP3633400001");
  assert.match(errors[0], /Row 4: no id_value/);
  assert.ok(checkRow(rows[2]).errors.length > 0); // kept, flagged, skipped at run time
  const big = rowsFromTable([["id_value"], ...Array.from({ length: 520 }, (_, i) => [`T${i}`])]);
  assert.equal(big.rows.length, 500);
  assert.match(big.errors.at(-1), /first 500 rows/);
});

test("template round-trips through CSV", () => {
  const csv = sheetToCsv(sampleRows());
  const table = Papa.parse(csv, { skipEmptyLines: true }).data;
  const { rows } = rowsFromTable(table);
  assert.equal(rows.length, sampleRows().length);
  assert.equal(rows.filter((r) => checkRow(r).errors.length).length, 0);
});

test("asset class inferred from OpenFIGI security type", () => {
  const r = (securityType, securityType2, marketSector) => ({ primary: { securityType, securityType2, marketSector } });
  assert.equal(inferClass(r("Common Stock", "Common Stock", "Equity")), "Equity");
  assert.equal(inferClass(r("ADR", "Depositary Receipt", "Equity")), "ADR / GDR");
  assert.equal(inferClass(r("ETP", "Mutual Fund", "Equity")), "ETF");
  assert.equal(inferClass(r("Equity Option", "Option", "Equity")), "Option");
  assert.equal(inferClass(r("Physical index future.", "Future", "Index")), "Future");
});

// Fake OpenFIGI results to check the analysis arithmetic.
const ok = (key, figi, sc, comp, exch, venues) => ({ key, status: "ok", match: "single", source: "live", listings: venues.length, venues, linkedVenues: venues, primary: { figi, exchCode: exch, shareClassFIGI: sc, compositeFIGI: comp, securityType: "Common Stock", securityType2: "Common Stock", marketSector: "Equity" }, shareClassFIGIs: sc ? [sc] : [], compositeFIGIs: [comp] });
const miss = (key) => ({ key, status: "warning", message: "No identifier found.", source: "live", listings: 0, venues: [], linkedVenues: [], shareClassFIGIs: [], compositeFIGIs: [] });

test("analysis: venue links, declared links resolved natively, coverage gap, conclusion", () => {
  const rows = [
    blankRow({ id_type: "ID_ISIN", id_value: "GB0005405286", exch_code: "LN", name: "HSBC LN" }),
    blankRow({ id_type: "TICKER", id_value: "5", exch_code: "HK", name: "HSBC HK", underlying_id_type: "ID_ISIN", underlying_id_value: "GB0005405286" }),
    blankRow({ id_type: "ID_ISIN", id_value: "US8923313071", asset_class: "ADR", underlying_id_value: "JP3633400001" }),
    blankRow({ id_type: "ID_ISIN", id_value: "JP3633400001", exch_code: "JT" }),
    blankRow({ id_value: "NOPE1 US" }),
    blankRow({ id_type: "ID_ISIN", id_value: "BAD" }),
  ];
  const k = (r) => jobKey(checkRow(r).job);
  const res = {
    [k(rows[0])]: ok(k(rows[0]), "F1", "SC_HSBC", "C1", "LN", ["LN"]),
    [k(rows[1])]: ok(k(rows[1]), "F2", "SC_HSBC", "C2", "HK", ["HK"]),
    [k(rows[2])]: ok(k(rows[2]), "F3", "SC_ADR", "C3", "US", ["US", "UN"]),
    [k(rows[3])]: ok(k(rows[3]), "F4", "SC_TOY", "C4", "JT", ["JT", "JP"]),
    [k(rows[4])]: miss(k(rows[4])),
  };
  const a = analyse(rows, res);
  assert.equal(a.invalid, 1);
  assert.equal(a.mapped, 4);
  assert.equal(a.notFound, 1);
  assert.equal(a.venueLinked, 4); // HSBC LN+HK share a class across exchanges; ADR and Toyota span venues
  assert.equal(a.sheetGroups, 1);
  assert.deepEqual(a.rows[0].sheetPeers, [2]);
  assert.equal(a.declared, 2);
  assert.equal(a.native, 1); // HSBC HK → LN via shareClassFIGI
  assert.equal(a.rows[1].linkVia, "shareClassFIGI");
  assert.equal(a.needsMapping, 1); // ADR → local share: no shared FIGI
  assert.match(a.conclusion, /100% of mapped rows are venue-linked for free \(4 of 4\)/);
  assert.match(a.conclusion, /1 of 2 declared cross-asset links need mapping/);
  assert.match(a.conclusion, /1 row not found in OpenFIGI/);
  // Vendor share: 1 declared link not native + 1 row not found (no declared link) over 2 declared + 1 orphan.
  const v = vendorShare(a);
  assert.deepEqual([v.need, v.of], [2, 3]);
  assert.ok(Math.abs(v.share - 2 / 3) < 1e-9);
});

test("live gap scales the walk-away, and the zone follows", () => {
  const full = valueLines(PRESETS.cautious);
  const none = valueLines(PRESETS.cautious, 0);
  const half = valueLines(PRESETS.cautious, 0.5);
  assert.equal(valueLines(PRESETS.cautious, 1).walkAway, full.walkAway); // not run = full build
  assert.ok(Math.abs(half.hardValue - full.hardValue / 2) < 1e-6);
  assert.equal(none.hardValue, 0); // free OpenFIGI covers everything: only costs remain
  assert.equal(none.walkAway, full.exchangeFees + full.integration);
  // Same fee and levers: a sheet where every link resolves natively walks; the full gap does not.
  assert.equal(verdict(none.walkAway, 600_000, DEFAULT_SPONSORS, DEFAULT_LEVERS).verdict.zone, "red");
  assert.notEqual(verdict(full.walkAway, 600_000, DEFAULT_SPONSORS, DEFAULT_LEVERS).verdict.zone, "red");
});

test("futures tickers with a space are not split into ticker + exchange", () => {
  const j = checkRow(blankRow({ id_type: "TICKER", id_value: "Z H7", market_sector: "Index", asset_class: "Future" })).job;
  assert.deepEqual([j.idValue, j.exchCode, j.marketSecDes], ["Z H7", undefined, "Index"]);
});

test("listings are venue matching: counted apart from cross-asset links", () => {
  const rows = [
    blankRow({ id_type: "ID_ISIN", id_value: "GB0005405286", exch_code: "LN" }),
    blankRow({ id_type: "TICKER", id_value: "5", exch_code: "HK", underlying_id_type: "ID_ISIN", underlying_id_value: "GB0005405286", relationship: "Listing of" }),
    blankRow({ id_type: "ID_ISIN", id_value: "US8923313071", asset_class: "ADR", underlying_id_value: "JP3633400001", relationship: "ADR of" }),
    blankRow({ id_type: "ID_ISIN", id_value: "JP3633400001", exch_code: "JT" }),
  ];
  const k = (r) => jobKey(checkRow(r).job);
  const res = {
    [k(rows[0])]: ok(k(rows[0]), "F1", "SC_HSBC", "C1", "LN", ["LN"]),
    [k(rows[1])]: ok(k(rows[1]), "F2", "SC_HSBC", "C2", "HK", ["HK"]),
    [k(rows[2])]: ok(k(rows[2]), "F3", "SC_ADR", "C3", "US", ["US", "UN"]),
    [k(rows[3])]: ok(k(rows[3]), "F4", "SC_TOY", "C4", "JT", ["JT", "JP"]),
  };
  const a = analyse(rows, res);
  assert.deepEqual([a.declared, a.native, a.listings, a.listingsNative], [1, 0, 1, 1]);
  assert.match(a.conclusion, /1 of 1 declared cross-asset links need mapping: none resolves natively/);
  assert.match(a.conclusion, /1 declared listing \(same shares on another venue\): resolves natively\. That is venue matching/);
  const v = vendorShare(a);
  assert.deepEqual([v.need, v.of, v.share], [1, 1, 1]);
});
