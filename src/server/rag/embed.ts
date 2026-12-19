// Embedding provider abstraction.
//  - "hash":  deterministic feature-hashing (unigrams + bigrams, sublinear TF). No network, no keys.
//  - "local": BAAI bge-small-en-v1.5 via transformers.js (downloads the model from Hugging Face on first use).
//  - "bedrock": Amazon Titan Text Embeddings v2 (384 dims) through the AWS SDK credentials chain.
export const EMBED_DIM = 384;

export type EmbeddingProvider = "hash" | "local" | "bedrock";
export function embeddingProvider(): EmbeddingProvider {
  const p = (process.env.EMBEDDING_PROVIDER ?? "hash") as EmbeddingProvider;
  return ["hash", "local", "bedrock"].includes(p) ? p : "hash";
}

const STOP = new Set("a an and are as at be by for from has have in is it its of on or shall should that the their this to was were will with which may such any all other into within".split(" "));

export function tokenize(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9.\s]/g, " ").split(/\s+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ""))
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map(stem);
}

function stem(w: string) {
  if (/^\d/.test(w)) return w;
  return w.replace(/(ations?|ments?|ness|ities|ity|ings?|ies|es|s)$/, "") || w;
}

function fnv1a(s: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return h >>> 0;
}

export function hashEmbed(text: string): number[] {
  const v = new Float64Array(EMBED_DIM);
  const toks = tokenize(text);
  const feats: string[] = [...toks];
  for (let i = 0; i + 1 < toks.length; i++) feats.push(toks[i] + "_" + toks[i + 1]);
  const tf = new Map<string, number>();
  for (const f of feats) tf.set(f, (tf.get(f) ?? 0) + 1);
  for (const [f, c] of tf) {
    const h = fnv1a(f);
    const sign = h & 1 ? 1 : -1;
    v[(h >>> 1) % EMBED_DIM] += sign * (1 + Math.log(c)) * (f.includes("_") ? 0.7 : 1);
  }
  const norm = Math.sqrt(v.reduce((s, x) => s + x * x, 0)) || 1;
  return Array.from(v, (x) => x / norm);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let localPipe: any = null;
async function localEmbed(texts: string[], isQuery: boolean): Promise<number[][]> {
  if (!localPipe) {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.cacheDir = process.env.MODEL_CACHE_DIR ?? ".cache/models";
    localPipe = await pipeline("feature-extraction", "Xenova/bge-small-en-v1.5", { dtype: "q8" });
  }
  const inputs = isQuery ? texts.map((t) => "Represent this sentence for searching relevant passages: " + t) : texts;
  const out = await localPipe(inputs, { pooling: "cls", normalize: true });
  return out.tolist();
}

async function bedrockEmbed(texts: string[]): Promise<number[][]> {
  // Loaded lazily so the AWS SDK is only required when this provider is selected.
  const mod = "@aws-sdk/client-bedrock-runtime";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { BedrockRuntimeClient, InvokeModelCommand } = (await import(/* webpackIgnore: true */ mod)) as any;
  const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION ?? "ap-southeast-1" });
  const res: number[][] = [];
  for (const t of texts) {
    const r = await client.send(new InvokeModelCommand({ modelId: "amazon.titan-embed-text-v2:0", contentType: "application/json", body: JSON.stringify({ inputText: t.slice(0, 8000), dimensions: EMBED_DIM, normalize: true }) }));
    res.push(JSON.parse(new TextDecoder().decode(r.body)).embedding);
  }
  return res;
}

export async function embed(texts: string[], opts: { isQuery?: boolean } = {}): Promise<number[][]> {
  const p = embeddingProvider();
  if (p === "local") return localEmbed(texts, !!opts.isQuery);
  if (p === "bedrock") return bedrockEmbed(texts);
  return texts.map(hashEmbed);
}

export const toPgVector = (v: number[]) => `[${v.map((x) => x.toFixed(6)).join(",")}]`;
