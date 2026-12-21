/* eslint-disable @typescript-eslint/no-explicit-any */
// Langfuse tracing (eval tracing named in the course specification).
//
// Every top-level agent run becomes one Langfuse trace. Inside it: a span per agent
// (the Deputy CISO and each specialist it delegates to), a generation per model call
// with its prompt, output and token usage, and a span per tool call, retrieval,
// guardrail and Audit Challenger check. The evaluation script adds its scores
// (faithfulness, relevancy, recall, pass/fail) to the same traces.
//
// Sends plain OTLP/HTTP JSON to Langfuse's OpenTelemetry endpoint (no SDK), so it works the
// same in Next.js on Vercel, in Docker and in the evaluation scripts. Langfuse Cloud removed
// trace events from the older /api/public/ingestion API in November 2026; that API is used
// here only for scores, which it still accepts.
// Off unless LANGFUSE_PUBLIC_KEY and LANGFUSE_SECRET_KEY are set. A tracing failure is
// logged and never breaks or slows an agent run beyond a short timeout.
// Inputs are PII-masked before they leave the app (same masking as the input guardrail).
import { randomBytes, randomUUID } from "node:crypto";
import { maskPii } from "./guardrails";

const MAX_FIELD = 20_000; // characters per input/output field
const SEND_TIMEOUT_MS = 5_000;

export function tracingEnabled(): boolean {
  return Boolean(process.env.LANGFUSE_PUBLIC_KEY && process.env.LANGFUSE_SECRET_KEY) && process.env.LANGFUSE_TRACING !== "false";
}
const baseUrl = () => (process.env.LANGFUSE_BASE_URL ?? process.env.LANGFUSE_HOST ?? "https://cloud.langfuse.com").replace(/\/+$/, "");
const environment = () => process.env.LANGFUSE_ENVIRONMENT ?? (process.env.VERCEL ? "production" : "development");

/** PII-mask and size-limit anything sent to Langfuse. */
export function clean(v: unknown, max = MAX_FIELD): unknown {
  if (v === undefined || v === null) return v;
  const s = typeof v === "string" ? v : JSON.stringify(v);
  const masked = maskPii(s).masked;
  const cut = masked.length > max ? masked.slice(0, max) + "…[truncated]" : masked;
  if (typeof v === "string") return cut;
  try { return JSON.parse(cut); } catch { return cut; }
}

/** OpenTelemetry helpers: ids, timestamps and attributes in OTLP JSON form. */
const spanId = () => randomBytes(8).toString("hex");
const nanos = (d: Date) => `${d.getTime()}000000`;
type Attr = { key: string; value: { stringValue: string } | { arrayValue: { values: { stringValue: string }[] } } };
const str = (v: unknown) => (v === undefined || v === null ? undefined : text(v));
const text = (v: unknown) => (typeof v === "string" ? v : JSON.stringify(v));
const attrs = (fields: Record<string, unknown>): Attr[] => Object.entries(fields).filter(([, v]) => v !== undefined && v !== null)
  .map(([key, v]) => ({ key, value: Array.isArray(v) ? { arrayValue: { values: v.map((x) => ({ stringValue: text(x) })) } } : { stringValue: text(v) } }));
const metadata = (prefix: string, m?: Record<string, unknown>) => Object.fromEntries(Object.entries(m ?? {}).map(([k, v]) => [`${prefix}.${k}`, v === undefined || v === null ? undefined : text(clean(v))]));

type ObsType = "span" | "generation";
interface Obs {
  id: string; type: ObsType; name: string; parentId?: string; start: Date; end?: Date;
  input?: unknown; output?: unknown; metadata?: Record<string, unknown>; level?: "DEFAULT" | "WARNING" | "ERROR"; statusMessage?: string;
  model?: string; usage?: { input: number; output: number };
}

/** Collects the observations of one agent run (shared with the specialists it delegates to), then sends them in one batch. */
export class RunTracer {
  readonly traceId = randomBytes(16).toString("hex"); // OpenTelemetry format: 32 hex characters
  private obs: Obs[] = [];

  span(name: string, parentId: string | undefined, fields: Partial<Omit<Obs, "id" | "type" | "name" | "parentId">> = {}): string {
    const o: Obs = { id: spanId(), type: "span", name, parentId, start: fields.start ?? new Date(), ...fields };
    this.obs.push(o);
    return o.id;
  }
  generation(name: string, parentId: string | undefined, fields: Partial<Omit<Obs, "id" | "type" | "name" | "parentId">>): string {
    const o: Obs = { id: spanId(), type: "generation", name, parentId, start: fields.start ?? new Date(), ...fields };
    this.obs.push(o);
    return o.id;
  }
  end(id: string, fields: Partial<Obs> = {}) {
    const o = this.obs.find((x) => x.id === id);
    if (o) Object.assign(o, { end: new Date(), ...fields });
  }

  /** Sends the trace. Awaited by the caller so serverless functions do not drop it; bounded by a timeout. */
  async send(trace: { name: string; userId?: string; sessionId?: string | null; input: unknown; output: unknown; tags?: string[]; metadata?: Record<string, unknown> }): Promise<boolean> {
    if (!this.obs.length) return false; // a trace exists only through its spans
    // Langfuse reads trace-level fields from each span, so name, user, session and tags go on all of them.
    const shared = {
      "langfuse.trace.name": trace.name, "langfuse.user.id": trace.userId, "langfuse.session.id": trace.sessionId, "langfuse.trace.tags": trace.tags,
      "langfuse.environment": environment(), "langfuse.release": process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7),
    };
    const root = this.obs.find((o) => !o.parentId);
    const spans = this.obs.map((o) => {
      const end = o.end ?? o.start;
      return {
        traceId: this.traceId, spanId: o.id, parentSpanId: o.parentId, name: o.name, kind: 1,
        startTimeUnixNano: nanos(o.start), endTimeUnixNano: nanos(end < o.start ? o.start : end),
        status: o.level === "ERROR" ? { code: 2, message: o.statusMessage } : {},
        attributes: attrs({
          ...shared,
          "langfuse.observation.type": o.type, "langfuse.observation.level": o.level, "langfuse.observation.status_message": o.statusMessage,
          // The root observation carries the input and output of the whole run.
          "langfuse.observation.input": str(clean(o === root ? trace.input : o.input)), "langfuse.observation.output": str(clean(o === root ? trace.output : o.output)),
          ...metadata("langfuse.observation.metadata", o.metadata),
          ...(o === root ? metadata("langfuse.trace.metadata", trace.metadata) : {}),
          ...(o.type === "generation" ? { "langfuse.observation.model.name": o.model, "langfuse.observation.usage_details": o.usage && JSON.stringify(o.usage) } : {}),
        }),
      };
    });
    return exportSpans(spans);
  }
}

/** Adds evaluation scores to an existing trace (used by scripts/eval.ts). */
export async function sendScores(scores: { traceId: string; name: string; value: number; comment?: string }[]): Promise<boolean> {
  if (!tracingEnabled() || !scores.length) return false;
  const now = new Date().toISOString();
  return ingest(scores.map((s) => ({ id: randomUUID(), type: "score-create", timestamp: now, body: { id: randomUUID(), traceId: s.traceId, name: s.name, value: s.value, dataType: "NUMERIC", comment: s.comment, environment: environment() } })));
}

async function exportSpans(spans: any[]): Promise<boolean> {
  // Split large traces; spans of one trace may arrive in separate requests.
  for (const chunk of chunks(spans, 2_500_000)) {
    const body = await post("/api/public/otel/v1/traces", { resourceSpans: [{ resource: { attributes: attrs({ "service.name": "ciso-platform" }) }, scopeSpans: [{ scope: { name: "ciso-platform", version: "1" }, spans: chunk }] }] }, { "x-langfuse-ingestion-version": "4" });
    if (!body) return false;
    const rejected = Number(body.partialSuccess?.rejectedSpans ?? 0);
    if (rejected) { console.warn(`[langfuse] ${rejected} span(s) rejected: ${String(body.partialSuccess.errorMessage ?? "").slice(0, 300)}`); return false; }
  }
  return true;
}

async function ingest(batch: any[]): Promise<boolean> {
  const body = await post("/api/public/ingestion", { batch, metadata: { sdk_name: "ciso-platform", sdk_version: "1" } });
  if (!body) return false;
  if (body.errors?.length) { console.warn(`[langfuse] ${body.errors.length} event(s) rejected: ${JSON.stringify(body.errors[0]).slice(0, 300)}`); return false; }
  return true;
}

/** Posts JSON to Langfuse. Returns the response body, or null after logging a failure; never throws. */
async function post(path: string, payload: unknown, headers: Record<string, string> = {}): Promise<any | null> {
  if (!tracingEnabled()) return null;
  const auth = Buffer.from(`${process.env.LANGFUSE_PUBLIC_KEY}:${process.env.LANGFUSE_SECRET_KEY}`).toString("base64");
  try {
    const res = await fetch(`${baseUrl()}${path}`, {
      method: "POST", headers: { "content-type": "application/json", authorization: `Basic ${auth}`, ...headers },
      body: JSON.stringify(payload), signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
    });
    if (!res.ok) { console.warn(`[langfuse] ${path} failed: HTTP ${res.status}`); return null; }
    return (await res.json().catch(() => ({}))) ?? {};
  } catch (e) {
    console.warn(`[langfuse] ${path} error: ${(e as Error).message}`); // never contains the keys
    return null;
  }
}

function chunks(items: any[], maxBytes: number): any[][] {
  const out: any[][] = [];
  let cur: any[] = []; let size = 0;
  for (const it of items) {
    const n = JSON.stringify(it).length;
    if (cur.length && size + n > maxBytes) { out.push(cur); cur = []; size = 0; }
    cur.push(it); size += n;
  }
  if (cur.length) out.push(cur);
  return out;
}
