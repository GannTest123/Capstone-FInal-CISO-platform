/* eslint-disable @typescript-eslint/no-explicit-any */
// LLM provider abstraction: Anthropic Claude API, Amazon Bedrock (Mantle), any
// OpenAI-compatible chat-completions endpoint (e.g. the course's Vocareum gateway), and a
// deterministic mock that lets the whole app run without credentials.
import Anthropic from "@anthropic-ai/sdk";
import { mockRespond } from "./mock";

export interface LlmRequest { system: string; messages: Anthropic.MessageParam[]; tools: Anthropic.Tool[]; maxTokens?: number; agentKey: string; jsonOutput?: boolean }
export interface LlmResponse { content: Anthropic.ContentBlock[]; stopReason: string | null; usage: { input: number; output: number }; model: string }
export interface LlmProvider { name: "anthropic" | "bedrock" | "openai" | "mock"; model: string; create(req: LlmRequest): Promise<LlmResponse> }

// USD per million tokens (input, output). Source: Anthropic pricing, cached 2026-11.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20], "claude-sonnet-5-5": [2, 10], "claude-haiku-5-5": [0.1, 0.5],
  // OpenAI list prices (USD / 1M tokens) as commonly published; verify for your gateway.
  "gpt-4o-mini": [0.15, 0.6], "gpt-4o": [2.5, 10], "gpt-4.1-nano": [0.1, 0.4], "gpt-4.1-mini": [0.4, 1.6], "gpt-4.1": [2, 8],
};
export function costUsd(model: string, input: number, output: number) {
  const m = model.replace(/^anthropic\./, "");
  const key = Object.keys(PRICES).filter((k) => m === k || m.startsWith(`${k}-`)).sort((a, b) => b.length - a.length)[0];
  const p = key ? PRICES[key] : [0, 0];
  return (input * p[0] + output * p[1]) / 1_000_000;
}

class AnthropicProvider implements LlmProvider {
  name = "anthropic" as const;
  private client = new Anthropic(); // reads ANTHROPIC_API_KEY (or an `ant auth login` profile) on the server only
  constructor(public model: string) {}
  async create(req: LlmRequest): Promise<LlmResponse> {
    const res = await this.client.beta.messages.create({
      model: this.model,
      max_tokens: req.maxTokens ?? 16000,
      system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
      messages: req.messages as Anthropic.Beta.BetaMessageParam[],
      tools: req.tools as Anthropic.Beta.BetaTool[],
      tool_choice: { type: "auto" },
      output_config: { effort: (process.env.ANTHROPIC_EFFORT as "low" | "medium" | "high") ?? "medium" },
      // Server-side refusal fallback (routes by refusal category).
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
    });
    return { content: res.content as unknown as Anthropic.ContentBlock[], stopReason: res.stop_reason, usage: { input: res.usage.input_tokens, output: res.usage.output_tokens }, model: res.model };
  }
}

class BedrockProvider implements LlmProvider {
  name = "bedrock" as const;
  constructor(public model: string) {}
  async create(req: LlmRequest): Promise<LlmResponse> {
    const { AnthropicBedrockMantle } = await import("@anthropic-ai/bedrock-sdk");
    const client = new AnthropicBedrockMantle({ awsRegion: process.env.AWS_REGION ?? "ap-southeast-1" });
    const res = await client.messages.create({
      model: this.model, max_tokens: req.maxTokens ?? 16000, system: req.system, messages: req.messages, tools: req.tools, tool_choice: { type: "auto" },
    });
    return { content: res.content, stopReason: res.stop_reason, usage: { input: res.usage.input_tokens, output: res.usage.output_tokens }, model: res.model };
  }
}


/**
 * OpenAI-compatible provider (chat completions + function calling) over fetch, so no
 * extra SDK. The orchestrator speaks Anthropic-shaped messages; this class translates
 * them both ways. Key and base URL are read from server-side env vars only.
 */
type OaMsg = { role: "system" | "user" | "assistant" | "tool"; content: string | null; tool_calls?: { id: string; type: "function"; function: { name: string; arguments: string } }[]; tool_call_id?: string };
export function toOpenAiMessages(system: string, messages: Anthropic.MessageParam[]): OaMsg[] {
  const out: OaMsg[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (typeof m.content === "string") { out.push({ role: m.role, content: m.content }); continue; }
    const blocks = m.content as unknown as Record<string, any>[];
    if (m.role === "assistant") {
      const text = blocks.filter((b) => b.type === "text").map((b) => b.text).join("\n");
      const calls = blocks.filter((b) => b.type === "tool_use").map((b) => ({ id: b.id, type: "function" as const, function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } }));
      out.push({ role: "assistant", content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
    } else {
      for (const b of blocks.filter((x) => x.type === "tool_result"))
        out.push({ role: "tool", tool_call_id: b.tool_use_id, content: typeof b.content === "string" ? b.content : JSON.stringify(b.content) });
      const text = blocks.filter((b) => b.type === "text").map((b) => b.text).join("\n");
      if (text) out.push({ role: "user", content: text });
    }
  }
  return out;
}

export class OpenAiCompatibleProvider implements LlmProvider {
  name = "openai" as const;
  constructor(public model: string, private baseUrl: string, private apiKey: string, private retryMs = 1500) {}
  async create(req: LlmRequest): Promise<LlmResponse> {
    const body = {
      model: this.model,
      max_tokens: Math.min(req.maxTokens ?? 4096, 4096),
      messages: toOpenAiMessages(req.system, req.messages),
      // JSON mode makes the final reply parse as the output contract (the prompt says "JSON").
      ...(req.jsonOutput ? { response_format: { type: "json_object" } } : {}),
      ...(req.tools.length ? { tools: req.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description ?? "", parameters: t.input_schema } })), tool_choice: "auto" } : {}),
    };
    let res: Response;
    for (let attempt = 0; ; attempt++) {
      res = await fetch(`${this.baseUrl.replace(/\/+$/, "")}/chat/completions`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` }, body: JSON.stringify(body), signal: AbortSignal.timeout(120_000) });
      if (res.ok) break;
      // Errors are stored in traces, so never let an echoed key through.
      const detail = (await res.text()).split(this.apiKey).join("[KEY]").slice(0, 300);
      if ((res.status !== 429 && res.status < 500) || attempt >= 3) throw new Error(`LLM gateway error ${res.status}: ${detail}`);
      await new Promise((r) => setTimeout(r, this.retryMs * 2 ** attempt));
    }
    const data = await res.json() as any;
    const choice = data.choices?.[0];
    if (!choice) throw new Error("LLM gateway returned no choices");
    const msg = choice.message ?? {};
    const content: any[] = [];
    const text = msg.content ?? msg.refusal;
    if (text) content.push({ type: "text", text, citations: null });
    for (const c of msg.tool_calls ?? []) {
      let input: unknown = {};
      try { input = JSON.parse(c.function?.arguments || "{}"); } catch { input = { invalidJson: c.function?.arguments }; }
      content.push({ type: "tool_use", id: c.id, name: c.function?.name, input });
    }
    const stopReason = msg.refusal || choice.finish_reason === "content_filter" ? "refusal" : msg.tool_calls?.length ? "tool_use" : choice.finish_reason === "length" ? "max_tokens" : "end_turn";
    return { content: content as Anthropic.ContentBlock[], stopReason, usage: { input: data.usage?.prompt_tokens ?? 0, output: data.usage?.completion_tokens ?? 0 }, model: data.model ?? this.model };
  }
}

class MockProvider implements LlmProvider {
  name = "mock" as const;
  model = "mock-deterministic-v1";
  async create(req: LlmRequest): Promise<LlmResponse> {
    const content = mockRespond(req);
    const inChars = req.system.length + JSON.stringify(req.messages).length;
    return { content, stopReason: content.some((b) => b.type === "tool_use") ? "tool_use" : "end_turn", usage: { input: Math.ceil(inChars / 4), output: Math.ceil(JSON.stringify(content).length / 4) }, model: this.model };
  }
}

export function getProvider(override?: string): LlmProvider {
  const p = override ?? process.env.AI_PROVIDER ?? "mock";
  if (p === "anthropic" && (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)) return new AnthropicProvider(process.env.ANTHROPIC_MODEL ?? "claude-opus-5-5");
  if (p === "openai" && process.env.OPENAI_API_KEY) return new OpenAiCompatibleProvider(process.env.OPENAI_MODEL || "gpt-4o-mini", process.env.OPENAI_BASE_URL || "https://api.openai.com/v1", process.env.OPENAI_API_KEY);
  if (p === "bedrock") return new BedrockProvider(process.env.BEDROCK_MODEL ?? "anthropic.claude-opus-5-5");
  return new MockProvider();
}
