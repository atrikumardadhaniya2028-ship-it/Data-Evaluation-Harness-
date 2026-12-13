// Rebuild data/snapshot.json from a running dev server: node scripts/build-snapshot.mjs [baseUrl]
import { writeFileSync } from "node:fs";
const base = process.argv[2] ?? "http://localhost:3000";
const res = await fetch(`${base}/api/figi?mode=live`);
const out = await res.json();
const live = out.results.filter((r) => r.source === "live");
if (live.length !== out.results.length) {
  console.error(`Only ${live.length}/${out.results.length} live results; snapshot not written.`);
  process.exit(1);
}
const results = Object.fromEntries(live.map((r) => [r.key, r]));
const pulledAt = new Date().toISOString().slice(0, 10);
writeFileSync(new URL("../data/snapshot.json", import.meta.url), JSON.stringify({ pulledAt, results }, null, 1) + "\n");
console.log(`Snapshot written: ${live.length} instruments, pulled ${pulledAt}.`);
