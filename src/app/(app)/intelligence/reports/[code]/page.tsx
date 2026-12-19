import { notFound } from "next/navigation";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Badge, Notice, btn, input } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { editSection, reportTransition } from "@/app/actions/reports";
import type { ReportContent } from "@/server/reports";
import { can } from "@/lib/rbac";
import { FileDown } from "lucide-react";
import { fmtDateTime } from "@/lib/utils";

export default async function ReportPage({ params }: PageProps<"/intelligence/reports/[code]">) {
  const user = await requirePage("report:read");
  const { code } = await params;
  const r = await prisma.report.findUnique({ where: { code }, include: { createdBy: true, approvedBy: true } });
  if (!r) notFound();
  const c = r.content as unknown as ReportContent;
  const editable = can(user, "report:write") && r.status !== "APPROVED";
  return (
    <div className="space-y-3">
      <PageHeader title={r.title} description={`${r.code} · by ${r.createdBy.name} · ${fmtDateTime(r.createdAt)}${r.approvedBy ? ` · approved by ${r.approvedBy.name} ${fmtDateTime(r.approvedAt)}` : ""}`}
        actions={<><Badge value={r.status} />{(["pdf", "docx", "xlsx", "pptx"] as const).map((f) => <a key={f} className={btn} href={`/api/export/report/${code}?format=${f}`}><FileDown className="h-3.5 w-3.5" />{f.toUpperCase()}</a>)}</>} />
      {r.status !== "APPROVED" && <Notice tone="warn">Not approved for distribution. Exports are marked as drafts until an approver (not the author) approves the report.</Notice>}
      <Card title="Workflow" subtitle="DRAFT → IN_REVIEW → APPROVED">
        <div className="flex flex-wrap gap-2">
          {r.status === "DRAFT" && can(user, "report:write") && <ActionForm action={reportTransition} submit="Submit for review"><input type="hidden" name="code" value={code} /><input type="hidden" name="to" value="IN_REVIEW" /></ActionForm>}
          {r.status === "IN_REVIEW" && can(user, "report:approve") && <ActionForm action={reportTransition} submit="Approve for distribution"><input type="hidden" name="code" value={code} /><input type="hidden" name="to" value="APPROVED" /></ActionForm>}
          {r.status !== "DRAFT" && (can(user, "report:approve") || r.createdById === user.id) && <ActionForm action={reportTransition} submit="Return to draft"><input type="hidden" name="code" value={code} /><input type="hidden" name="to" value="DRAFT" /></ActionForm>}
        </div>
        <p className="mt-1 text-[11px] text-muted">{c.method}</p>
      </Card>
      {c.sections.map((s, i) => (
        <Card key={i} title={s.title}>
          {editable ? (
            <ActionForm action={editSection} submit="Save section">
              <input type="hidden" name="code" value={code} /><input type="hidden" name="index" value={i} />
              <textarea name="body" defaultValue={s.body} rows={Math.min(14, Math.max(3, s.body.split("\n").length + 1))} className={`${input} font-[inherit]`} aria-label={`Edit ${s.title}`} />
            </ActionForm>
          ) : <p className="whitespace-pre-line text-[12.5px]">{s.body}</p>}
        </Card>
      ))}
      {c.tables.map((t) => (
        <Card key={t.title} title={t.title}>
          <div className="overflow-x-auto"><table className="w-full text-[12px]"><thead className="text-[10.5px] uppercase text-muted"><tr>{t.columns.map((h) => <th key={h} className="py-1 text-left font-medium">{h}</th>)}</tr></thead>
            <tbody>{t.rows.map((row, j) => <tr key={j} className="border-t">{row.map((v, k) => <td key={k} className="py-0.5 pr-2">{String(v)}</td>)}</tr>)}</tbody></table></div>
        </Card>
      ))}
    </div>
  );
}
