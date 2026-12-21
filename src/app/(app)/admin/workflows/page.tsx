import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, input } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { updateWorkflow } from "@/app/actions/admin";
import { can } from "@/lib/rbac";
import { fmtDateTime } from "@/lib/utils";

export default async function Workflows() {
  const user = await requirePage("admin:read");
  const wfs = await prisma.workflowConfig.findMany({ orderBy: { key: "asc" } });
  return (
    <div className="space-y-3">
      <PageHeader title="Workflow Configuration" description="Approval workflows and their rules. Separation-of-duties and human-approval rules are locked on." synthetic={false} />
      {wfs.map((w) => (
        <Card key={w.id} title={w.name} subtitle={`${w.key} · updated ${fmtDateTime(w.updatedAt)}`}>
          <div className="mb-2 flex flex-wrap items-center gap-1 text-[12px]">{w.stages.map((s, i) => <span key={s} className="flex items-center gap-1"><span className="rounded border px-1.5 py-0.5">{s.replaceAll("_", " ")}</span>{i < w.stages.length - 1 && <span className="text-muted">→</span>}</span>)}</div>
          {can(user, "admin:write") ? (
            <ActionForm action={updateWorkflow} submit="Save rules">
              <input type="hidden" name="key" value={w.key} />
              <textarea name="rules" defaultValue={JSON.stringify(w.rules, null, 2)} rows={5} className={`${input} font-mono`} aria-label={`${w.name} rules`} />
            </ActionForm>
          ) : <pre className="font-mono text-[12px]">{JSON.stringify(w.rules, null, 2)}</pre>}
        </Card>
      ))}
    </div>
  );
}
