// PDF text in pure JavaScript, for hosts without poppler's pdftotext (for example Vercel).
import { getDocumentProxy } from "unpdf";

export async function pdfTextJs(buf: Buffer): Promise<string> {
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const pages: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const { items } = await (await pdf.getPage(n)).getTextContent();
    let text = "", lastY: number | null = null, lineHeight = 0;
    for (const it of items) {
      if (!("str" in it)) continue;
      const y = it.transform[5] as number;
      // A vertical gap clearly larger than one line marks a new paragraph, which the chunker relies on.
      if (lastY !== null && text.endsWith("\n") && lineHeight && lastY - y > lineHeight * 1.8) text += "\n";
      text += it.str + (it.hasEOL ? "\n" : "");
      if (it.str.trim()) { lastY = y; lineHeight = it.height || lineHeight; }
    }
    pages.push(text);
  }
  return pages.join("\n\f");
}
