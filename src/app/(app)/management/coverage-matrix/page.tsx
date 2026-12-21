import Link from "next/link";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, Badge, KV, Notice } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";
import { departmentScope } from "@/lib/rbac";

const TYPES: [string, string][] = [["BUSINESS_SERVICE", "Business services"], ["APPLICATION", "Applications"], ["AWS_ACCOUNT", "AWS accounts"], ["ENDPOINT", "Endpoints"], ["API", "APIs"], ["DATABASE", "Databases"], ["INFRASTRUCTURE", "Infrastructure"], ["AI_WORKLOAD", "AI workloads"]];
const CELL: Record<string, string> = { GREEN: "bg-ok/70", AMBER: "bg-warn/70", RED: "bg-bad/75", GRAY: "bg-gray/25", BLUE: "bg-info/60" };
const LABEL: Record<string, string> = { GREEN: "Verified effective", AMBER: "Partial", RED: "Missing or ineffective", GRAY: "Not applicable", BLUE: "Unknown / awaiting evidence" };
const PAGE = 40;

export default async function CoverageMatrix({ searchParams }: PageProps<"/management/coverage-matrix">) {
  const user = await requirePage("coverage:read");
  const sp = await searchParams;
  const type = typeof sp.type === "string" && TYPES.some(([t]) => t === sp.type) ? sp.type : (typeof sp.asset === "string" ? "ASSET" : "BUSINESS_SERVICE");
  const page = Math.max(0, Number(sp.page ?? 0) || 0);
  const statusFilter = typeof sp.status === "string" ? sp.status : null;
  const capFilter = typeof sp.cap === "string" ? sp.cap : null;
  const caps = await prisma.securityCapability.findMany({ orderBy: { ordinal: "asc" } });
  const scope = departmentScope(user);
  const totals = await prisma.coverageCell.groupBy({ by: ["status"], where: { asset: scope }, _count: { _all: true } });
  const t = (s: string) => totals.find((x) => x.status === s)?._count._all ?? 0;
  const applicable = t("GREEN") + t("AMBER") + t("RED") + t("BLUE");
  const qs = (o: Record<string, string | number | null>) => { const p = new URLSearchParams(); const base = { type, page, status: statusFilter, cap: capFilter, ...o }; for (const [k, v] of Object.entries(base)) if (v !== null && v !== undefined && v !== "" && !(k === "page" && v === 0)) p.set(k, String(v)); return `?${p}`; };

  // Rows
  let rows: { key: string; label: string; sub: string; cells: Record<string, { status: string; pct?: string; assetCode?: string }> }[] = [];
  let total = 0;
  if (type === "BUSINESS_SERVICE") {
    const services = await prisma.businessService.findMany({ orderBy: [{ criticality: "desc" }, { name: "asc" }] });
    const agg = await prisma.$queryRaw<{ sid: string; cap: string; status: string; n: bigint }[]>`
      SELECT a."businessServiceId" AS sid, c."capabilityId" AS cap, c.status, count(*) AS n FROM "CoverageCell" c JOIN "Asset" a ON a.id = c."assetId"
      WHERE a."businessServiceId" IS NOT NULL ${scope.departmentId ? prismaSqlDept(scope.departmentId) : emptySql()} GROUP BY 1, 2, 3`;
    total = services.length;
    rows = services.map((s) => ({
      key: s.code, label: s.name, sub: `criticality ${s.criticality}`,
      cells: Object.fromEntries(caps.map((c) => {
        const g = agg.filter((x) => x.sid === s.id && x.cap === c.id); const n = (st: string) => Number(g.find((x) => x.status === st)?.n ?? 0);
        const appl = n("GREEN") + n("AMBER") + n("RED") + n("BLUE");
        // Worst status wins for the service roll-up; percentage = verified share of applicable assets.
        const status = appl === 0 ? "GRAY" : n("RED") ? "RED" : n("BLUE") ? "BLUE" : n("AMBER") ? "AMBER" : "GREEN";
        return [c.key, { status, pct: appl ? `${Math.round((n("GREEN") / appl) * 100)}%` : "n/a" }];
      })),
    }));
  } else {
    const where = {
      ...(type === "ASSET" ? { code: String(sp.asset) } : { assetType: type }), ...scope,
      ...(statusFilter ? { coverage: { some: { status: statusFilter, ...(capFilter ? { capability: { key: capFilter } } : {}) } } } : {}),
    };
    total = await prisma.asset.count({ where });
    const assets = await prisma.asset.findMany({ where, include: { coverage: { select: { status: true, capabilityId: true } } }, orderBy: [{ criticality: "desc" }, { code: "asc" }], skip: page * PAGE, take: PAGE });
    rows = assets.map((a) => ({ key: a.code, label: a.name, sub: `${a.code} · crit ${a.criticality}${a.inInventory ? "" : " · not in inventory"}`, cells: Object.fromEntries(caps.map((c) => [c.key, { status: a.coverage.find((x) => x.capabilityId === c.id)?.status ?? "BLUE", assetCode: a.code }])) }));
  }

  // Cell drill-down
  let detail: React.ReactNode = null;
  if (typeof sp.cell === "string") {
    const [assetCode, capKey] = sp.cell.split(":");
    const cell = await prisma.coverageCell.findFirst({ where: { asset: { code: assetCode, ...scope }, capability: { key: capKey } }, include: { asset: { include: { businessService: true } }, capability: { include: { controls: true } }, product: true, evidence: true } });
    if (cell) {
      const findings = await prisma.finding.findMany({ where: { assets: { some: { assetId: cell.assetId } }, status: { in: ["OPEN", "IN_PROGRESS"] } }, take: 5 });
      const risks = cell.asset.businessServiceId ? await prisma.risk.findMany({ where: { businessServiceId: cell.asset.businessServiceId, status: { not: "CLOSED" } }, orderBy: { residualScore: "desc" }, take: 3 }) : [];
      const remediation = { RED: `Deploy or fix ${cell.capability.name.toLowerCase()} for this asset; check whether an existing product already supports it before buying.`, AMBER: "Extend deployment or configuration to full coverage and collect verification evidence.", BLUE: "Collect evidence (configuration export or test result) to confirm coverage.", GREEN: "Keep evidence current; re-verify before expiry.", GRAY: "Documented as not applicable; excluded from coverage calculations." }[cell.status];
      detail = (
        <Card title={`${cell.asset.name} × ${cell.capability.name}`} actions={<Link href={qs({ cell: null })} className="text-[13px] text-accent">Close</Link>}>
          <KV cols={4} items={[
            ["Status", <Badge key="s" value={cell.status} title={LABEL[cell.status]} />], ["Applicable control", cell.capability.controls.map((c) => `${c.code} ${c.name}`).join("; ") || "No control mapped"],
            ["Existing security product", cell.product ? <Link key="p" className="text-accent" href={`/management/tools/${cell.product.code}`}>{cell.product.name}</Link> : "None recorded"],
            ["Supporting evidence", cell.evidence ? `${cell.evidence.code} · ${cell.evidence.title}${cell.evidence.expiresAt && cell.evidence.expiresAt < new Date() ? " (expired)" : ""}` : "None"],
            ["Assigned owner", cell.ownerName ?? cell.asset.ownerName], ["Business service", cell.asset.businessService?.name], ["Note", cell.note], ["N/A justification", cell.naJustification],
            ["Associated findings", findings.length ? findings.map((f) => f.code).join(", ") : "None open"], ["Risk implications", risks.length ? risks.map((r) => `${r.code} (residual ${r.residualScore})`).join(", ") : "No open risks on this service"],
            ["Recommended remediation", remediation],
          ]} />
        </Card>
      );
    }
  }

  return (
    <div className="space-y-3">
      <PageHeader title="Security Control Coverage" description="Rows: business services or assets. Columns: security capabilities. Click a cell for control, product, evidence, findings, risk and remediation." />
      <StatGrid>
        <Stat label="Verified coverage" value={applicable ? `${((t("GREEN") / applicable) * 100).toFixed(1)}%` : "—"} sub="GREEN / applicable (N/A excluded)" tone="ok" />
        <Stat label="Partial" value={t("AMBER").toLocaleString()} tone="warn" href={qs({ type: type === "BUSINESS_SERVICE" ? "APPLICATION" : type, status: "AMBER", page: 0 })} />
        <Stat label="Missing / ineffective" value={t("RED").toLocaleString()} tone="bad" href={qs({ type: type === "BUSINESS_SERVICE" ? "APPLICATION" : type, status: "RED", page: 0 })} />
        <Stat label="Unknown (shown separately)" value={t("BLUE").toLocaleString()} tone="info" sub="excluded from verified %" />
        <Stat label="Not applicable" value={t("GRAY").toLocaleString()} sub="documented, excluded" />
        <Stat label="Applicable cells" value={applicable.toLocaleString()} />
      </StatGrid>
      <div className="flex flex-wrap items-center gap-1">
        {TYPES.map(([k, l]) => <Link key={k} href={qs({ type: k, page: 0, cell: null })} className={cn("rounded border px-2 py-0.5 text-[13px]", type === k ? "border-accent bg-accent/10 font-medium" : "text-muted hover:text-fg")}>{l}</Link>)}
        <span className="ml-2 text-[12px] text-muted">Status filter:</span>
        {["RED", "AMBER", "BLUE"].map((s) => <Link key={s} href={qs({ status: statusFilter === s ? null : s, page: 0 })} className={cn("rounded border px-1.5 py-0.5 text-[12px]", statusFilter === s && "border-accent")}><Badge value={s} /></Link>)}
        {capFilter && <span className="text-[12px] text-muted">capability: {capFilter} <Link className="text-accent" href={qs({ cap: null })}>×</Link></span>}
      </div>
      {type === "BUSINESS_SERVICE" && <Notice>Service rows roll up all assets in the service: the cell shows the worst status and the verified share of applicable assets. Open an asset type for per-asset cells.</Notice>}
      {detail}
      <Card title={`${TYPES.find(([k]) => k === type)?.[1] ?? "Asset"} · ${total.toLocaleString()} rows`} actions={type !== "BUSINESS_SERVICE" && total > PAGE ? (
        <div className="flex items-center gap-2 text-[12px]">
          {page > 0 && <Link className="text-accent" href={qs({ page: page - 1 })}>Prev</Link>}
          <span className="tabular text-muted">{page * PAGE + 1}–{Math.min(total, (page + 1) * PAGE)}</span>
          {(page + 1) * PAGE < total && <Link className="text-accent" href={qs({ page: page + 1 })}>Next</Link>}
        </div>) : null}>
        <div className="overflow-x-auto">
          <table className="border-separate border-spacing-[2px] text-[12px]">
            <thead><tr><th className="min-w-56 text-left font-medium text-muted">Row</th>{caps.map((c) => <th key={c.key} className={cn("w-16 align-bottom font-medium text-muted", capFilter === c.key && "text-accent")}><div className="mx-auto w-16 leading-tight">{c.name}</div></th>)}</tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td className="pr-2"><div className="truncate font-medium" title={r.label}>{r.label}</div><div className="truncate text-[11px] text-muted">{r.sub}</div></td>
                  {caps.map((c) => {
                    const cell = r.cells[c.key];
                    const href = cell.assetCode ? qs({ cell: `${cell.assetCode}:${c.key}` }) : qs({ type: "APPLICATION", page: 0, cap: c.key });
                    return <td key={c.key}><Link href={href} title={`${r.label} × ${c.name}: ${LABEL[cell.status]}${cell.pct ? ` (${cell.pct} verified)` : ""}`} className={cn("flex h-7 w-16 items-center justify-center rounded-sm font-medium text-[11px] hover:ring-2 hover:ring-accent", CELL[cell.status], cell.status === "GRAY" ? "text-muted" : "text-white")}>{cell.pct ?? cell.status[0]}</Link></td>;
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-[12px] text-muted">{Object.entries(LABEL).map(([k, l]) => <span key={k} className="flex items-center gap-1"><span className={cn("inline-block h-3 w-3 rounded-sm", CELL[k])} />{k[0]} = {l}</span>)}</div>
      </Card>
    </div>
  );
}

import { Prisma } from "@/generated/prisma/client";
function prismaSqlDept(id: string) { return Prisma.sql`AND a."departmentId" = ${id}`; }
function emptySql() { return Prisma.empty; }
