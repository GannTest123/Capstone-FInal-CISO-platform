import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, input, label } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { ActionForm } from "@/components/ui/action-form";
import { createReport } from "@/app/actions/reports";
import { REPORT_TYPES } from "@/server/reports";
import { can } from "@/lib/rbac";

export default async function Reports() {
  const user = await requirePage("report:read");
  const reports = await prisma.report.findMany({ include: { createdBy: true, approvedBy: true }, orderBy: { createdAt: "desc" } });
  return (
    <div className="space-y-3">
      <PageHeader title="Reports" description="Generate executive reports from live records, review and edit them, approve (by someone other than the author), then export to PDF, DOCX, XLSX or PowerPoint." />
      {can(user, "report:write") && (
        <Card title="Generate a report">
          <ActionForm action={createReport} submit="Generate draft">
            <label className={label} htmlFor="type">Report type</label>
            <select id="type" name="type" className={input}>{Object.entries(REPORT_TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          </ActionForm>
        </Card>
      )}
      <Card title="Reports">
        <DataTable exportName="reports" rows={reports.map((r) => ({ code: r.code, title: r.title, type: REPORT_TYPES[r.reportType] ?? r.reportType, status: r.status, author: r.createdBy.name, approver: r.approvedBy?.name ?? null, created: r.createdAt.toISOString(), _href: `/intelligence/reports/${r.code}` }))}
          columns={[{ key: "code", label: "ID", type: "mono", link: "_href" }, { key: "title", label: "Title", link: "_href" }, { key: "type", label: "Type", filter: true }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "author", label: "Author" }, { key: "approver", label: "Approved by" }, { key: "created", label: "Created", type: "date" }]} />
      </Card>
    </div>
  );
}
