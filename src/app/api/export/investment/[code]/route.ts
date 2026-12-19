import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/server/db";
import { requireUser, audit, AuthzError } from "@/server/guard";
import { buildProposal } from "@/server/investment";
import { render, MIME, type Format } from "@/server/export";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/export/investment/[code]">) {
  let user;
  try { user = await requireUser("investment:read"); } catch (e) { return NextResponse.json({ error: (e as AuthzError).message }, { status: 403 }); }
  const { code } = await ctx.params;
  const format = (req.nextUrl.searchParams.get("format") ?? "pdf") as Format;
  if (!["pdf", "docx"].includes(format)) return NextResponse.json({ error: "format must be pdf or docx" }, { status: 400 });
  const exists = await prisma.investment.findUnique({ where: { code } });
  if (!exists) return NextResponse.json({ error: "not found" }, { status: 404 });
  const p = await buildProposal(prisma, code);
  const doc = {
    title: `Security investment proposal: ${p.inv.title}`, subtitle: `${p.inv.code} · ${p.optionLabel} · generated ${new Date().toISOString().slice(0, 10)} by ${user.name}`, status: p.inv.status,
    sections: p.sections.map((s) => ({ title: s.title, body: s.body + (s.refs.length ? `\nReferences: ${s.refs.join(", ")}` : "") })),
  };
  const bytes = await render(doc, format);
  await audit(user.id, "export.investment", "Investment", p.inv.id, { format });
  return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": MIME[format], "Content-Disposition": `attachment; filename="${code}-proposal.${format}"`, "Cache-Control": "no-store" } });
}
