import { describe, it, expect, vi, afterEach } from "vitest";
import { RunTracer, sendScores, tracingEnabled } from "@/server/ai/tracing";

const KEYS = { LANGFUSE_PUBLIC_KEY: "pk-lf-test", LANGFUSE_SECRET_KEY: "sk-lf-test-secret", LANGFUSE_BASE_URL: "https://lf.example/" };

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

type Span = { traceId: string; spanId: string; parentSpanId?: string; name: string; attributes: { key: string; value: { stringValue?: string } }[] };
const attr = (s: Span, key: string) => s.attributes.find((a) => a.key === key)?.value.stringValue;

function captureFetch(status = 207) {
  const calls: { url: string; init: RequestInit }[] = [];
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => { calls.push({ url, init }); return new Response(JSON.stringify({ successes: [], errors: [] }), { status }); }));
  return calls;
}

describe("Langfuse tracing", () => {
  it("is off without keys and sends nothing", async () => {
    vi.stubEnv("LANGFUSE_PUBLIC_KEY", ""); vi.stubEnv("LANGFUSE_SECRET_KEY", "");
    const calls = captureFetch();
    expect(tracingEnabled()).toBe(false);
    expect(await sendScores([{ traceId: "t", name: "x", value: 1 }])).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it("can be switched off with LANGFUSE_TRACING=false", () => {
    for (const [k, v] of Object.entries(KEYS)) vi.stubEnv(k, v);
    vi.stubEnv("LANGFUSE_TRACING", "false");
    expect(tracingEnabled()).toBe(false);
  });

  it("sends one OTLP request with the trace, nested spans and a generation, PII masked", async () => {
    for (const [k, v] of Object.entries(KEYS)) vi.stubEnv(k, v);
    const calls = captureFetch();
    const t = new RunTracer();
    const agent = t.span("agent:DEPUTY_CISO", undefined, { input: "Email juan@example.com about MORB App. 75" });
    t.generation("openai:gpt-4o-mini", agent, { model: "gpt-4o-mini", usage: { input: 100, output: 20 }, input: { messages: [{ role: "user", content: "call 09171234567" }] }, output: "ok" });
    const d = t.span("delegate:GRC", agent, { input: "task" });
    t.span("retrieval:search_regulations", d, { output: "Sec. 148" });
    t.end(d, { output: "done" });
    t.end(agent, { output: { answer: "x" } });
    expect(await t.send({ name: "agent:DEPUTY_CISO", userId: "u1", input: "Email juan@example.com", output: { answer: "x" }, tags: ["openai"], metadata: { note: "mail juan@example.com" } })).toBe(true);

    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("https://lf.example/api/public/otel/v1/traces");
    const auth = (calls[0].init.headers as Record<string, string>).authorization;
    expect(Buffer.from(auth.replace("Basic ", ""), "base64").toString()).toBe("pk-lf-test:sk-lf-test-secret");
    const body = String(calls[0].init.body);
    expect(body).not.toContain("sk-lf-test-secret"); // the key goes only in the header
    expect(body).not.toContain("juan@example.com");
    expect(body).not.toContain("09171234567");
    expect(body).toContain("[EMAIL_REDACTED]");

    const spans = JSON.parse(body).resourceSpans[0].scopeSpans[0].spans as Span[];
    expect(spans.map((s) => s.name)).toEqual(["agent:DEPUTY_CISO", "openai:gpt-4o-mini", "delegate:GRC", "retrieval:search_regulations"]);
    expect(spans.every((s) => s.traceId === t.traceId && /^[0-9a-f]{32}$/.test(s.traceId) && /^[0-9a-f]{16}$/.test(s.spanId))).toBe(true);
    expect(spans.every((s) => attr(s, "langfuse.trace.name") === "agent:DEPUTY_CISO")).toBe(true);
    const [agentSpan, gen, del, ret] = spans;
    expect(agentSpan.parentSpanId).toBeUndefined();
    expect(gen.parentSpanId).toBe(agentSpan.spanId);
    expect(ret.parentSpanId).toBe(del.spanId);
    expect(attr(gen, "langfuse.observation.type")).toBe("generation");
    expect(JSON.parse(attr(gen, "langfuse.observation.usage_details")!)).toEqual({ input: 100, output: 20 });
    expect(attr(gen, "langfuse.observation.model.name")).toBe("gpt-4o-mini");
  });

  it("never throws when Langfuse is unreachable", async () => {
    for (const [k, v] of Object.entries(KEYS)) vi.stubEnv(k, v);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("network down"); }));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const t = new RunTracer();
    t.span("agent:X", undefined);
    expect(await t.send({ name: "x", input: "q", output: "a" })).toBe(false);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it("attaches evaluation scores to a trace", async () => {
    for (const [k, v] of Object.entries(KEYS)) vi.stubEnv(k, v);
    const calls = captureFetch();
    await sendScores([{ traceId: "trace-1", name: "faithfulness", value: 0.9, comment: "v11-B R02" }]);
    const [ev] = JSON.parse(String(calls[0].init.body)).batch;
    expect(ev.type).toBe("score-create");
    expect(ev.body).toMatchObject({ traceId: "trace-1", name: "faithfulness", value: 0.9, dataType: "NUMERIC" });
  });
});
