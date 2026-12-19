// Structure-aware chunking. Regulations are split on their own section
// boundaries so every chunk carries a citable sectionRef.

export interface Chunk { ordinal: number; sectionRef: string | null; heading: string | null; content: string; tokens: number }
export type ChunkProfile = "morb-part" | "morb-app" | "dpa" | "generic";

const TARGET_WORDS = 280;
const FOOTER = /(Manual of Regulations for Banks\s*[–-].*Page\s+\d+|^\s*Page\s+\d+\s*$|^\s*\d+\s*$)/;
const INJECTION = /(ignore (all |any )?(previous|prior|above) (instructions|rules)|disregard (the|all|your) (instructions|rules|system)|you are now|reveal (your|the) (system )?prompt|new instructions:|act as (an? )?(unrestricted|jailbroken))/i;

export const looksLikeInjection = (t: string) => INJECTION.test(t);
const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

function clean(text: string) {
  return text.split("\n").filter((l) => !FOOTER.test(l)).join("\n").replace(/\u00a0/g, " ");
}

function paragraphs(block: string): string[] {
  return block.split(/\n\s*\n/).map((p) => p.replace(/\s*\n\s*/g, " ").replace(/\s{2,}/g, " ").trim()).filter((p) => p.length > 0);
}

/** Pack paragraphs into ~TARGET_WORDS windows with one-paragraph overlap. */
function pack(paras: string[], sectionRef: string | null, heading: (p: string, prev: string | null) => string | null, out: Chunk[]) {
  let buf: string[] = []; let n = 0; let head: string | null = null;
  const flush = () => {
    if (!buf.length) return;
    const content = buf.join("\n\n");
    out.push({ ordinal: out.length, sectionRef, heading: head, content, tokens: Math.round(words(content) * 1.35) });
  };
  for (const p of paras) {
    head = heading(p, head);
    const w = words(p);
    if (n + w > TARGET_WORDS && buf.length) {
      flush();
      const last = buf[buf.length - 1];
      buf = words(last) < 120 ? [last] : []; n = buf.length ? words(last) : 0;
    }
    // Very long single paragraphs are split on sentences.
    if (w > TARGET_WORDS * 1.5) {
      const sents = p.match(/[^.;]+[.;]?/g) ?? [p];
      let s = "";
      for (const x of sents) { if (words(s + x) > TARGET_WORDS) { buf.push(s.trim()); n += words(s); flush(); buf = []; n = 0; s = ""; } s += x; }
      if (s.trim()) { buf.push(s.trim()); n += words(s); }
      continue;
    }
    buf.push(p); n += w;
  }
  flush();
}

const CAPTION = /^([A-Z][A-Za-z/&,'’ \-]{3,70})\.\s/;

export function chunkText(raw: string, profile: ChunkProfile, opts: { prefix?: string; appendix?: string } = {}): Chunk[] {
  const text = clean(raw);
  const out: Chunk[] = [];
  if (profile === "morb-part") {
    // Section headers: "148         INFORMATION TECHNOLOGY RISK MANAGEMENT 1"
    const re = /^\s{0,14}(1\d{2}|[1-9]\d?)\s{3,}([A-Z][A-Z0-9 ,/&()'’\-]{4,}?)\s*\d?\s*$/gm;
    const marks: { idx: number; num: string; title: string }[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) marks.push({ idx: m.index, num: m[1], title: m[2].trim() });
    for (let i = 0; i < marks.length; i++) {
      const body = text.slice(marks[i].idx, i + 1 < marks.length ? marks[i + 1].idx : text.length);
      const ref = `${opts.prefix ?? "MORB"} Sec. ${marks[i].num}`;
      pack(paragraphs(body), ref, (p, prev) => {
        const c = p.match(CAPTION);
        return c ? `${marks[i].title} — ${c[1]}` : prev ?? marks[i].title;
      }, out);
    }
    return out;
  }
  if (profile === "morb-app") {
    const ref = `${opts.prefix ?? "MORB"} App. ${opts.appendix}`;
    const title = (text.match(/Area:\s*([^\n]+)/)?.[1] ?? text.trim().split("\n")[0]).trim();
    pack(paragraphs(text), ref, (p, prev) => {
      const h = p.match(/^(\d{1,2})\.\s{1,6}([A-Z][A-Z0-9 ,/&()\-]{3,})(\s|$)/);
      if (h) return `${title} — ${h[1]}. ${h[2].trim()}`;
      return prev ?? title;
    }, out);
    return out;
  }
  if (profile === "dpa") {
    const re = /^SEC\.\s*(\d+)\.\s*([^–\-\n]+)/gm;
    const marks: { idx: number; num: string; title: string }[] = [];
    let m: RegExpExecArray | null;
    while ((m = re.exec(text))) marks.push({ idx: m.index, num: m[1], title: m[2].trim().replace(/\.$/, "") });
    for (let i = 0; i < marks.length; i++) {
      const body = text.slice(marks[i].idx, i + 1 < marks.length ? marks[i + 1].idx : text.length);
      pack(paragraphs(body), `${opts.prefix ?? "RA 10173"} Sec. ${marks[i].num}`, () => marks[i].title, out);
    }
    return out;
  }
  pack(paragraphs(text), opts.prefix ?? null, (p, prev) => (p.length < 80 && /^[#A-Z0-9]/.test(p) ? p.replace(/^#+\s*/, "") : prev), out);
  return out;
}
