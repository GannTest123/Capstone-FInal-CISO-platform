import { describe, it, expect, vi, afterEach } from "vitest";
import { OpenAiCompatibleProvider, toOpenAiMessages, getProvider } from "@/server/ai/providers";

describe("OpenAI-compatible provider", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("translates tool calls and tool results into chat-completions messages", () => {
    const msgs = toOpenAiMessages("sys", [
      { role: "user", content: "What does App. 78 say?" },
      { role: "assistant", content: [{ type: "text", text: "Checking." }, { type: "tool_use", id: "t1", name: "get_section", input: { sectionRef: "MORB App. 78" } }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "t1", content: "{\"ok\":true}" }] },
    ] as never);
    expect(msgs[0]).toEqual({ role: "system", content: "sys" });
    expect(msgs[2].tool_calls![0].function).toEqual({ name: "get_section", arguments: "{\"sectionRef\":\"MORB App. 78\"}" });
    expect(msgs[3]).toEqual({ role: "tool", tool_call_id: "t1", content: "{\"ok\":true}" });
  });

  it("maps a function-call response back to tool_use blocks", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test-key");
    vi.stubEnv("OPENAI_BASE_URL", "https://gateway.example/v1");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({
      model: "gpt-4o-mini-2024-07-18",
      choices: [{ finish_reason: "tool_calls", message: { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "score_risk", arguments: "{\"likelihood\":4}" } }] } }],
      usage: { prompt_tokens: 100, completion_tokens: 20 },
    }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const p = getProvider("openai");
    expect(p.name).toBe("openai");
    const r = await p.create({ system: "s", messages: [{ role: "user", content: "q" }], tools: [{ name: "score_risk", description: "d", input_schema: { type: "object", properties: {} } }], agentKey: "GRC" });
    expect(r.stopReason).toBe("tool_use");
    expect(r.content[0]).toMatchObject({ type: "tool_use", id: "c1", name: "score_risk", input: { likelihood: 4 } });
    expect(r.usage).toEqual({ input: 100, output: 20 });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://gateway.example/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer test-key");
  });

  const provider = () => new OpenAiCompatibleProvider("gpt-4o-mini", "https://gateway.example/v1/", "test-key-value", 1);
  const req = { system: "s", messages: [{ role: "user" as const, content: "q" }], tools: [], agentKey: "GRC" };
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  it("retries a rate limit, then succeeds", async () => {
    const f = vi.fn().mockResolvedValueOnce(reply({ error: "slow down" }, 429)).mockResolvedValueOnce(reply({ choices: [{ finish_reason: "stop", message: { content: "ok" } }] }));
    vi.stubGlobal("fetch", f);
    expect((await provider().create(req)).stopReason).toBe("end_turn");
    expect(f).toHaveBeenCalledTimes(2);
  });

  it("does not retry a rejected key and never echoes it", async () => {
    const f = vi.fn(async () => reply({ error: "Incorrect API key provided: test-key-value" }, 401));
    vi.stubGlobal("fetch", f);
    const err = await provider().create(req).catch((e: Error) => e.message);
    expect(err).toContain("401");
    expect(err).not.toContain("test-key-value");
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("reports a model refusal as a refusal", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => reply({ choices: [{ finish_reason: "stop", message: { content: null, refusal: "No." } }] })));
    expect(await provider().create(req)).toMatchObject({ stopReason: "refusal", content: [{ type: "text", text: "No." }] });
  });

  it("falls back to the mock when no key is set", () => {
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(getProvider("openai").name).toBe("mock");
  });
});
