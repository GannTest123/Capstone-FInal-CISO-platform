import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/server/db";
import { requireUser, audit, AuthzError } from "@/server/guard";
import { toExportDoc } from "@/server/reports";
import { render, MIME, type Format } from "@/server/export";

export async function GET(req: NextRequest, ctx: RouteContext<"/api/export/report/[code]">) {
  let user;
  try { user = await requireUser("report:read"); } catch (e) { return NextResponse.json({ error: (e as AuthzError).message }, { status: 403 }); }
  const { code } = await ctx.params;
  const format = (req.nextUrl.searchParams.get("format") ?? "pdf") as Format;
  if (!(format in MIME)) return NextResponse.json({ error: "format must be pdf, docx, xlsx or pptx" }, { status: 400 });
  const r = await prisma.report.findUnique({ where: { code }, include: { createdBy: true, approvedBy: true } });
  if (!r) return NextResponse.json({ error: "not found" }, { status: 404 });
  const bytes = await render(toExportDoc(r), format);
  await audit(user.id, "export.report", "Report", r.id, { format, status: r.status });
  return new NextResponse(Buffer.from(bytes), { headers: { "Content-Type": MIME[format], "Content-Disposition": `attachment; filename="${code}${r.status === "APPROVED" ? "" : "-DRAFT"}.${format}"`, "Cache-Control": "no-store" } });
}
