import type { NextRequest } from "next/server";
import { checkRow, shorthandRow } from "@/lib/basket";
import { mapJobs } from "@/lib/figi-server";
import type { MappingJob } from "@/lib/figi-types";

export const maxDuration = 60;

const MAX_JOBS = 100; // client batches larger sheets
const FIELD_RE = /^[A-Za-z0-9 ./_\-]{1,40}$/;

function parseMode(req: NextRequest) {
  const m = req.nextUrl.searchParams.get("mode");
  return m === "live" || m === "snapshot" ? m : "auto";
}

function clean(v: unknown): string | undefined {
  return typeof v === "string" && FIELD_RE.test(v) ? v : undefined;
}

/** GET /api/figi?q=AAPL US,US0378331005,ESH7 Index → maps those identifiers. ?mode=live|snapshot for testing. */
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q") ?? "";
  const parts = q.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
  if (parts.length === 0) {
    return Response.json(
      { error: "Pass identifiers in ?q= (comma-separated), e.g. /api/figi?q=AAPL US,US0378331005,ESH7 Index — or POST { jobs: [...] }." },
      { status: 400 },
    );
  }
  if (parts.length > MAX_JOBS) return Response.json({ error: `At most ${MAX_JOBS} identifiers per call.` }, { status: 413 });
  const jobs: MappingJob[] = [];
  for (const part of parts) {
    const c = checkRow(shorthandRow(part));
    if (!c.job) return Response.json({ error: `${part}: ${c.errors[0]}` }, { status: 400 });
    jobs.push(c.job);
  }
  const out = await mapJobs(jobs, { mode: parseMode(req) });
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}

/** POST /api/figi  { jobs: [{ idType, idValue, exchCode?, marketSecDes?, primaryExch? }] } */
export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Body must be JSON." }, { status: 400 });
  }
  const raw = (body as { jobs?: unknown })?.jobs;
  if (!Array.isArray(raw) || raw.length === 0) {
    return Response.json({ error: "Expected { jobs: [...] }." }, { status: 400 });
  }
  if (raw.length > MAX_JOBS) {
    return Response.json({ error: `At most ${MAX_JOBS} jobs per call.` }, { status: 413 });
  }
  const jobs: MappingJob[] = [];
  for (const r of raw as Record<string, unknown>[]) {
    const idType = clean(r?.idType);
    const idValue = clean(r?.idValue);
    if (!idType || !idValue) return Response.json({ error: "Each job needs idType and idValue." }, { status: 400 });
    jobs.push({
      idType,
      idValue,
      exchCode: clean(r.exchCode),
      marketSecDes: clean(r.marketSecDes),
      primaryExch: clean(r.primaryExch),
    });
  }
  const out = await mapJobs(jobs, { mode: parseMode(req) });
  return Response.json(out, { headers: { "Cache-Control": "no-store" } });
}
