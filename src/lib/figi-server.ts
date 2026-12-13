import "server-only";
import snapshot from "../../data/snapshot.json";
import {
  jobKey,
  type FigiListing,
  type FigiResponse,
  type FigiResult,
  type MappingJob,
} from "./figi-types";

const OPENFIGI_URL = "https://api.openfigi.com/v3/mapping";
// Documented limits (openfigi.com/api/documentation): mapping is 25 req/min and 10 jobs/request
// without a key; 250 req/min and 100 jobs/request with a key.
const JOBS_PER_REQUEST_NO_KEY = 10;
const JOBS_PER_REQUEST_KEY = 100;
const MAX_ATTEMPTS = 4;
const MAX_RETRY_WAIT_MS = 8_000;
const TIME_BUDGET_MS = 40_000;

type Snapshot = { pulledAt: string | null; results: Record<string, FigiResult> };
const SNAPSHOT = snapshot as Snapshot;

type RawJobResult = { data?: Partial<FigiListing>[]; warning?: string; error?: string };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function toListing(d: Partial<FigiListing>): FigiListing {
  return {
    figi: d.figi ?? "",
    ticker: d.ticker ?? null,
    exchCode: d.exchCode ?? null,
    name: d.name ?? null,
    securityType: d.securityType ?? null,
    securityType2: d.securityType2 ?? null,
    marketSector: d.marketSector ?? null,
    compositeFIGI: d.compositeFIGI ?? null,
    shareClassFIGI: d.shareClassFIGI ?? null,
  };
}

const uniq = <T,>(xs: (T | null | undefined)[]) => [...new Set(xs.filter((x): x is T => x != null))];

/** Reduce a raw OpenFIGI job result (often 100+ listings) to what the UI needs. */
export function summarise(job: MappingJob, raw: RawJobResult, source: "live" | "snapshot"): FigiResult {
  const key = jobKey(job);
  if (!raw.data || raw.data.length === 0) {
    return {
      key,
      status: raw.error ? "error" : "warning",
      message: raw.error ?? raw.warning ?? "No identifier found.",
      source,
      listings: 0,
      venues: [],
      linkedVenues: [],
      shareClassFIGIs: [],
      compositeFIGIs: [],
    };
  }
  const listings = raw.data.map(toListing);
  const pref = job.primaryExch ?? job.exchCode;
  const primary =
    (pref && listings.find((l) => l.exchCode === pref || l.exchCode?.startsWith(`${pref} `))) ||
    listings.find((l) => l.figi === l.compositeFIGI) ||
    listings[0];

  let linked: FigiListing[];
  if (primary.shareClassFIGI) linked = listings.filter((l) => l.shareClassFIGI === primary.shareClassFIGI);
  else if (primary.compositeFIGI) linked = listings.filter((l) => l.compositeFIGI === primary.compositeFIGI);
  else linked = [primary];

  return {
    key,
    status: "ok",
    source,
    listings: listings.length,
    venues: uniq(listings.map((l) => l.exchCode)),
    linkedVenues: uniq(linked.map((l) => l.exchCode)),
    primary,
    shareClassFIGIs: uniq(listings.map((l) => l.shareClassFIGI)),
    compositeFIGIs: uniq(listings.map((l) => l.compositeFIGI)),
  };
}

function snapshotFor(job: MappingJob): FigiResult | null {
  const hit = SNAPSHOT.results[jobKey(job)];
  return hit ? { ...hit, source: "snapshot" } : null;
}

/** POST one batch to OpenFIGI, retrying on 429 (honouring retry-after) and 5xx (exponential backoff). */
async function postBatch(
  jobs: MappingJob[],
  apiKey: string | undefined,
  deadline: number,
  stats: { retries: number },
): Promise<RawJobResult[] | null> {
  const body = JSON.stringify(
    jobs.map(({ idType, idValue, exchCode, marketSecDes }) => ({ idType, idValue, exchCode, marketSecDes })),
  );
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    let res: Response;
    try {
      res = await fetch(OPENFIGI_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(apiKey ? { "X-OPENFIGI-APIKEY": apiKey } : {}) },
        body,
        cache: "no-store",
        signal: AbortSignal.timeout(Math.max(1_000, Math.min(15_000, deadline - Date.now()))),
      });
    } catch {
      res = new Response(null, { status: 599 }); // network error / timeout → treat as retryable
    }

    if (res.ok) {
      const json = (await res.json()) as RawJobResult[];
      return Array.isArray(json) ? json : null;
    }

    const retryable = res.status === 429 || res.status >= 500;
    if (!retryable || attempt === MAX_ATTEMPTS) return null;

    // 429 → wait retry-after (seconds) if given; 5xx → exponential backoff.
    const retryAfter = Number(res.headers.get("retry-after"));
    const wait =
      res.status === 429 && Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : 500 * 2 ** (attempt - 1);
    if (wait > MAX_RETRY_WAIT_MS || Date.now() + wait > deadline) return null;
    stats.retries++;
    await sleep(wait);
  }
  return null;
}

export interface MapOptions {
  /** "auto" (live, fall back to snapshot), "live" (no fallback), "snapshot" (skip the API). */
  mode?: "auto" | "live" | "snapshot";
}

export async function mapJobs(jobs: MappingJob[], opts: MapOptions = {}): Promise<FigiResponse> {
  const started = Date.now();
  const deadline = started + TIME_BUDGET_MS;
  const mode = opts.mode ?? "auto";
  const apiKey = process.env.OPENFIGI_API_KEY?.trim() || undefined;
  const size = apiKey ? JOBS_PER_REQUEST_KEY : JOBS_PER_REQUEST_NO_KEY;
  const stats = { retries: 0 };
  const results: FigiResult[] = new Array(jobs.length);
  let batches = 0;

  for (let i = 0; i < jobs.length; i += size) {
    const chunk = jobs.slice(i, i + size);
    const raw = mode === "snapshot" ? null : await postBatch(chunk, apiKey, deadline, stats);
    if (mode !== "snapshot") batches++;
    chunk.forEach((job, j) => {
      if (raw && raw[j]) {
        results[i + j] = summarise(job, raw[j], "live");
      } else {
        const snap = mode === "live" ? null : snapshotFor(job);
        results[i + j] = snap ?? {
          key: jobKey(job),
          status: "error",
          message: mode === "snapshot" ? "Not in snapshot." : "OpenFIGI unavailable and not in snapshot.",
          source: "none",
          listings: 0,
          venues: [],
          linkedVenues: [],
          shareClassFIGIs: [],
          compositeFIGIs: [],
        };
      }
    });
  }

  // A ticker pinned to one exchange returns one listing. Follow its share-class FIGI to find every venue it trades on.
  const expand = results
    .map((r, i) => ({ r, i }))
    .filter(({ r, i }) => r.source === "live" && jobs[i].idType === "TICKER" && r.primary?.shareClassFIGI && r.venues.length === 1);
  for (let i = 0; i < expand.length && Date.now() < deadline - 5_000; i += size) {
    const chunk = expand.slice(i, i + size);
    const raw = await postBatch(
      chunk.map(({ r }) => ({ idType: "ID_BB_GLOBAL_SHARE_CLASS_LEVEL", idValue: r.primary!.shareClassFIGI! })),
      apiKey,
      deadline,
      stats,
    );
    batches++;
    chunk.forEach(({ r, i: idx }, j) => {
      const data = raw?.[j]?.data;
      if (!data?.length) return;
      const venues = uniq(data.map((d) => d.exchCode));
      results[idx] = { ...r, listings: data.length, venues, linkedVenues: venues, compositeFIGIs: uniq(data.map((d) => d.compositeFIGI)) };
    });
  }

  const sources = new Set(results.map((r) => r.source));
  const anySnapshot = sources.has("snapshot");
  return {
    source: anySnapshot ? (sources.has("live") ? "mixed" : "snapshot") : "live",
    snapshotDate: anySnapshot ? SNAPSHOT.pulledAt ?? undefined : undefined,
    keyUsed: Boolean(apiKey),
    env: {
      vercelEnv: process.env.VERCEL_ENV ?? null,
      commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      figiVarNames: Object.keys(process.env).filter((k) => /figi/i.test(k)),
    },
    batches,
    retries: stats.retries,
    elapsedMs: Date.now() - started,
    results,
  };
}
