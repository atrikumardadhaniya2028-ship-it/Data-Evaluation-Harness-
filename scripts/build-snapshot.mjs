// Refresh data/snapshot.json (the offline fallback) for the identifiers it already holds.
// Run against a dev server: node scripts/build-snapshot.mjs [baseUrl]
import { readFileSync, writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:3000";
const file = new URL("../data/snapshot.json", import.meta.url);
const old = JSON.parse(readFileSync(file, "utf8"));
const jobs = Object.keys(old.results).map((k) => {
  const [idType, idValue, exchCode, marketSecDes] = k.split("|");
  return { idType, idValue, exchCode: exchCode || undefined, marketSecDes: marketSecDes || undefined };
});
const res = await fetch(`${base}/api/figi?mode=live`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobs }) });
const out = await res.json();
const live = out.results.filter((r) => r.source === "live");
if (live.length !== out.results.length) {
  console.error(`Only ${live.length}/${out.results.length} live results; snapshot not written.`);
  process.exit(1);
}
const pulledAt = new Date().toISOString().slice(0, 10);
writeFileSync(file, JSON.stringify({ pulledAt, results: Object.fromEntries(live.map((r) => [r.key, r])) }, null, 1) + "\n");
console.log(`Snapshot written: ${live.length} instruments, pulled ${pulledAt}.`);
