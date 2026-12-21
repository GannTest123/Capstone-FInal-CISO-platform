import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Notice } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { financials } from "@/server/investment";
import { php } from "@/lib/utils";

export default async function Investments() {
  await requirePage("investment:read");
  const invs = await prisma.investment.findMany({ orderBy: { code: "asc" } });
  const rows = invs.map((i) => { const f = financials(i); const b = f.cases?.find((c) => c.case === "base"); return { code: i.code, title: i.title, option: i.option, status: i.status, amount: Number(i.amountPhp), tco: f.tco, ale: b?.aleBefore ?? null, reduction: b?.riskReduction ?? null, rosi: b ? Math.round(b.rosi * 100) : null, missing: f.missing.length ? f.missing.length + " inputs missing" : "complete", gap: i.gapFindingCode, _href: `/management/investments/${i.code}` }; });
  return (
    <div className="space-y-3">
      <PageHeader title="Security Investments" description="Proposals with ALE, ROSI and three-year TCO in Philippine pesos. Missing inputs are shown as missing, never estimated."
        actions={<Link href={`/intelligence/agents/INVESTMENT?q=${encodeURIComponent("Which security investments should we prioritize? Evaluate existing tools before recommending procurement.")}`} className="rounded border border-ai/40 px-2 py-1 text-[13px] text-ai hover:bg-ai/10">Ask the Security Investment agent</Link>} />
      <StatGrid>
        <Stat label="Proposals" value={invs.length} />
        <Stat label="Requested (all)" value={php(invs.reduce((s, i) => s + Number(i.amountPhp), 0), { compact: true })} />
        <Stat label="Approved" value={invs.filter((i) => i.status === "APPROVED").length} tone="ok" />
        <Stat label="Awaiting decision" value={invs.filter((i) => ["PROPOSED", "IN_REVIEW"].includes(i.status)).length} tone="warn" />
        <Stat label="Missing financial inputs" value={rows.filter((r) => r.missing !== "complete").length} tone="info" />
        <Stat label="Optimise existing first" value={invs.filter((i) => i.option === "B_OPTIMIZE").length} sub="option B proposals" />
      </StatGrid>
      <Notice>Options compared for every proposal: A. maintain current state · B. optimise existing tools · C. improve staffing or processes · D. purchase new technology.</Notice>
      <Card title="Proposals"><DataTable exportName="investments" rows={rows} columns={[{ key: "code", label: "ID", type: "mono", link: "_href" }, { key: "title", label: "Proposal" }, { key: "option", label: "Option", type: "badge", filter: true }, { key: "status", label: "Status", type: "badge", filter: true }, { key: "amount", label: "Amount", type: "php" }, { key: "tco", label: "3-yr TCO", type: "php" }, { key: "ale", label: "ALE today", type: "php" }, { key: "reduction", label: "Risk reduction /yr", type: "php" }, { key: "rosi", label: "ROSI %", type: "number" }, { key: "missing", label: "Inputs", type: "badge" }, { key: "gap", label: "Gap", type: "mono" }]} /></Card>
    </div>
  );
}
