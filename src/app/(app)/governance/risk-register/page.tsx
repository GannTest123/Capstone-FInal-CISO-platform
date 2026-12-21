import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, btnPrimary } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { RiskHeatmap } from "@/components/dash/heatmap";
import { can, departmentScope } from "@/lib/rbac";
import { rating } from "@/lib/riskmath";

export default async function RiskRegister({ searchParams }: PageProps<"/governance/risk-register">) {
  const user = await requirePage("risk:read");
  const sp = await searchParams;
  const all = await prisma.risk.findMany({ where: departmentScope(user), include: { owner: true, department: true, businessService: true }, orderBy: { residualScore: "desc" } });
  let rows = all;
  const filters: string[] = [];
  if (sp.l && sp.i) { rows = rows.filter((r) => r.residualLikelihood === Number(sp.l) && r.residualImpact === Number(sp.i)); filters.push(`L${sp.l}×I${sp.i}`); }
  if (sp.minResidual) { rows = rows.filter((r) => r.residualScore >= Number(sp.minResidual)); filters.push(`residual ≥ ${sp.minResidual}`); }
  if (typeof sp.category === "string") { rows = rows.filter((r) => r.category === sp.category); filters.push(`category ${sp.category}`); }
  const heat: number[][] = Array.from({ length: 5 }, () => Array(5).fill(0));
  for (const r of all.filter((x) => x.status !== "CLOSED")) heat[r.residualLikelihood - 1][r.residualImpact - 1]++;
  const open = all.filter((r) => r.status !== "CLOSED");
  const overdueReview = open.filter((r) => r.reviewDate < new Date());
  return (
    <div className="space-y-3">
      <PageHeader title={sp.category === "AI" ? "AI Risk Assessment" : "Risk Register"} description="Inherent → residual → target, with owner, treatment and review date" actions={can(user, "risk:write") ? <Link className={btnPrimary} href="/governance/risk-register/new">New risk</Link> : null} />
      <StatGrid>
        <Stat label="Open risks" value={open.length} />
        <Stat label="Critical residual (≥20)" value={open.filter((r) => r.residualScore >= 20).length} tone="bad" href="/governance/risk-register?minResidual=20" />
        <Stat label="High residual (12–19)" value={open.filter((r) => r.residualScore >= 12 && r.residualScore < 20).length} tone="warn" />
        <Stat label="Above target" value={open.filter((r) => r.residualScore > r.targetScore).length} />
        <Stat label="Review overdue" value={overdueReview.length} tone={overdueReview.length ? "warn" : undefined} />
        <Stat label="Accepted" value={open.filter((r) => r.treatment === "ACCEPT").length} href="/governance/risk-acceptance" />
      </StatGrid>
      <div className="grid gap-3 lg:grid-cols-3">
        <Card title="Residual risk matrix (5×5)" subtitle="Click a cell to filter"><RiskHeatmap heat={heat} /></Card>
        <Card className="lg:col-span-2" title={`Risks${filters.length ? ` · ${filters.join(", ")}` : ""}`} actions={filters.length ? <Link className="text-[13px] text-accent" href="/governance/risk-register">Clear filter</Link> : null}>
          <DataTable exportName="risk-register" rows={rows.map((r) => ({ code: r.code, title: r.title, category: r.category, inherent: r.inherentScore, effectiveness: r.controlEffectiveness, residual: r.residualScore, rating: rating(r.residualScore), target: r.targetScore, appetite: r.appetite, treatment: r.treatment, status: r.status, owner: r.owner.name, dept: r.department.code, service: r.businessService?.name ?? null, review: r.reviewDate.toISOString(), _href: `/governance/risk-register/${r.code}` }))}
            columns={[{ key: "code", label: "ID", type: "mono", link: "_href" }, { key: "title", label: "Title" }, { key: "category", label: "Category", filter: true }, { key: "inherent", label: "Inh.", type: "number" }, { key: "effectiveness", label: "Controls", type: "badge" }, { key: "residual", label: "Res.", type: "number" }, { key: "rating", label: "Rating", type: "badge", filter: true }, { key: "target", label: "Tgt", type: "number" }, { key: "treatment", label: "Treatment", type: "badge", filter: true }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "owner", label: "Owner", filter: true }, { key: "dept", label: "Dept", filter: true }, { key: "review", label: "Review", type: "date" }]} />
        </Card>
      </div>
    </div>
  );
}
