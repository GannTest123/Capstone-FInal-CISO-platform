// LLM provider abstraction: Anthropic Claude API, Amazon Bedrock (Mantle), any
// OpenAI-compatible endpoint (OpenAI, or a proxy such as Vocareum), and a
// deterministic mock that lets the whole app run without credentials.
import Anthropic from "@anthropic-ai/sdk";
import { mockRespond } from "./mock";

export interface LlmRequest { system: string; messages: Anthropic.MessageParam[]; tools: Anthropic.Tool[]; maxTokens?: number; agentKey: string }
export interface LlmResponse { content: Anthropic.ContentBlock[]; stopReason: string | null; usage: { input: number; output: number }; model: string }
export interface LlmProvider { name: "anthropic" | "bedrock" | "openai" | "mock"; model: string; create(req: LlmRequest): Promise<LlmResponse> }

// USD per million tokens (input, output). Source: Anthropic pricing, cached 2026-11.
const PRICES: Record<string, [number, number]> = {
  "claude-opus-5-5": [4, 20], "claude-sonnet-5-5": [2, 10], "claude-haiku-5-5": [0.1, 0.5],
  // OpenAI list prices. A course proxy may meter usage differently.
  "gpt-4.1": [2, 8], "gpt-4.1-mini": [0.4, 1.6], "gpt-4.1-nano": [0.1, 0.4], "gpt-4o": [2.5, 10], "gpt-4o-mini": [0.15, 0.6],
};
export function costUsd(model: string, input: number, output: number) {
  const p = PRICES[model.replace(/^anthropic\./, "")] ?? [0, 0];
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

type OpenAiToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };
type OpenAiMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: OpenAiToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

/** The orchestrator speaks the Anthropic message format; this converts a conversation to OpenAI chat messages. */
export function toOpenAiMessages(system: string, messages: Anthropic.MessageParam[]): OpenAiMessage[] {
  const out: OpenAiMessage[] = [{ role: "system", content: system }];
  for (const m of messages) {
    if (typeof m.content === "string") { out.push({ role: m.role as "user" | "assistant", content: m.content }); continue; }
    const text = m.content.map((b) => (b.type === "text" ? b.text : "")).filter(Boolean).join("\n");
    if (m.role === "assistant") {
      const calls = m.content.flatMap((b): OpenAiToolCall[] => (b.type === "tool_use" ? [{ id: b.id, type: "function", function: { name: b.name, arguments: JSON.stringify(b.input ?? {}) } }] : []));
      out.push({ role: "assistant", content: text || null, ...(calls.length ? { tool_calls: calls } : {}) });
    } else {
      // Tool results must directly follow the assistant message that requested them.
      for (const b of m.content) if (b.type === "tool_result") out.push({ role: "tool", tool_call_id: b.tool_use_id, content: typeof b.content === "string" ? b.content : JSON.stringify(b.content ?? "") });
      if (text) out.push({ role: "user", content: text });
    }
  }
  return out;
}

export class OpenAiProvider implements LlmProvider {
  name = "openai" as const;
  constructor(public model: string, private apiKey: string, private baseUrl: string, private retryMs = 1500) {}
  async create(req: LlmRequest): Promise<LlmResponse> {
    const body = JSON.stringify({
      model: this.model,
      max_completion_tokens: req.maxTokens ?? 8000,
      messages: toOpenAiMessages(req.system, req.messages),
      ...(req.tools.length ? { tools: req.tools.map((t) => ({ type: "function", function: { name: t.name, description: t.description, parameters: t.input_schema } })), tool_choice: "auto" } : {}),
    });
    for (let attempt = 0; ; attempt++) {
      const res = await fetch(`${this.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${this.apiKey}` }, body, signal: AbortSignal.timeout(120_000),
      });
      if (!res.ok) {
        // Errors are stored in traces, so never let an echoed key through.
        const detail = (await res.text()).split(this.apiKey).join("[KEY]").slice(0, 300);
        if ((res.status === 429 || res.status >= 500) && attempt < 3) { await new Promise((r) => setTimeout(r, this.retryMs * 2 ** attempt)); continue; }
        throw new Error(`OpenAI-compatible API error ${res.status}: ${detail}`);
      }
      const data = await res.json();
      const choice = data.choices?.[0];
      if (!choice) throw new Error("OpenAI-compatible API returned no choices");
      const content: unknown[] = [];
      const text = choice.message?.content ?? choice.message?.refusal;
      if (text) content.push({ type: "text", text });
      for (const c of (choice.message?.tool_calls ?? []) as OpenAiToolCall[]) {
        let input: unknown;
        try { input = JSON.parse(c.function.arguments || "{}"); } catch { input = { invalidJson: c.function.arguments }; }
        content.push({ type: "tool_use", id: c.id, name: c.function.name, input });
      }
      const stopReason = choice.message?.refusal || choice.finish_reason === "content_filter" ? "refusal" : choice.message?.tool_calls?.length ? "tool_use" : choice.finish_reason === "length" ? "max_tokens" : "end_turn";
      return { content: content as Anthropic.ContentBlock[], stopReason, usage: { input: data.usage?.prompt_tokens ?? 0, output: data.usage?.completion_tokens ?? 0 }, model: data.model ?? this.model };
    }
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
  if (p === "bedrock") return new BedrockProvider(process.env.BEDROCK_MODEL ?? "anthropic.claude-opus-5-5");
  if (p === "openai" && process.env.OPENAI_API_KEY) return new OpenAiProvider(process.env.OPENAI_MODEL || "gpt-4o-mini", process.env.OPENAI_API_KEY, process.env.OPENAI_BASE_URL || "https://api.openai.com/v1");
  return new MockProvider();
}
