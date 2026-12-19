import { afterEach, describe, expect, it, vi } from "vitest";
import type Anthropic from "@anthropic-ai/sdk";
import { OpenAiProvider, toOpenAiMessages } from "../src/server/ai/providers";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const req = { system: "s", messages: [{ role: "user" as const, content: "q" }], tools: [{ name: "t", description: "d", input_schema: { type: "object" as const } }], agentKey: "GRC" };
const provider = () => new OpenAiProvider("gpt-4.1", "test-key-value", "https://proxy.test/v1/", 1);
afterEach(() => vi.unstubAllGlobals());

describe("OpenAI-compatible provider", () => {
  it("keeps tool results next to the tool calls that asked for them", () => {
    const messages = [
      { role: "user", content: "q" },
      { role: "assistant", content: [{ type: "text", text: "checking" }, { type: "tool_use", id: "c1", name: "t", input: { a: 1 } }, { type: "tool_use", id: "c2", name: "t", input: {} }] },
      { role: "user", content: [{ type: "tool_result", tool_use_id: "c1", content: "r1" }, { type: "tool_result", tool_use_id: "c2", content: "r2" }] },
    ] as Anthropic.MessageParam[];
    const out = toOpenAiMessages("sys", messages);
    expect(out.map((m) => m.role)).toEqual(["system", "user", "assistant", "tool", "tool"]);
    expect(out[2]).toMatchObject({ content: "checking", tool_calls: [{ id: "c1", function: { name: "t", arguments: '{"a":1}' } }, { id: "c2" }] });
    expect(out[4]).toEqual({ role: "tool", tool_call_id: "c2", content: "r2" });
  });

  it("maps tool calls and usage back", async () => {
    const f = vi.fn(async (url: string) => { expect(url).toContain("/chat/completions"); return reply({ model: "gpt-4.1", usage: { prompt_tokens: 7, completion_tokens: 3 }, choices: [{ finish_reason: "tool_calls", message: { content: null, tool_calls: [{ id: "c1", type: "function", function: { name: "t", arguments: '{"x":2}' } }] } }] }); });
    vi.stubGlobal("fetch", f);
    const r = await provider().create(req);
    expect(f.mock.calls[0][0]).toBe("https://proxy.test/v1/chat/completions");
    expect(r).toMatchObject({ stopReason: "tool_use", usage: { input: 7, output: 3 }, content: [{ type: "tool_use", id: "c1", name: "t", input: { x: 2 } }] });
  });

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
});
