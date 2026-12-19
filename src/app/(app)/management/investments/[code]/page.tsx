import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Badge, Notice, input, label, btn } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { saveInvestmentInputs, setInvestmentStatus } from "@/app/actions/investments";
import { buildProposal } from "@/server/investment";
import { can } from "@/lib/rbac";
import { php } from "@/lib/utils";
import { FileDown } from "lucide-react";

export default async function Investment({ params }: PageProps<"/management/investments/[code]">) {
  const user = await requirePage("investment:read");
  const { code } = await params;
  if (!(await prisma.investment.findUnique({ where: { code } }))) notFound();
  const p = await buildProposal(prisma, code);
  const r = p.ranges;
  const opt = r.options;
  const n = (v: number | null | undefined) => (v === null || v === undefined ? "" : String(v));
  const tri = (prefix: string, rg: { low: number | null; base: number | null; high: number | null }, step: string) => (["Low", "Base", "High"] as const).map((k) => (
    <div key={k}><label className={label} htmlFor={`${prefix}${k}`}>{k}</label><input id={`${prefix}${k}`} name={`${prefix}${k}`} type="number" step={step} min={0} defaultValue={n(rg[k.toLowerCase() as "low"])} className={input} /></div>
  ));
  return (
    <div className="space-y-3">
      <PageHeader title={`${p.inv.code} · ${p.inv.title}`} description={`${p.optionLabel} · requested ${php(Number(p.inv.amountPhp))}`} actions={<><Badge value={p.inv.status} />
        <a className={btn} href={`/api/export/investment/${code}?format=pdf`}><FileDown className="h-3.5 w-3.5" />PDF</a><a className={btn} href={`/api/export/investment/${code}?format=docx`}><FileDown className="h-3.5 w-3.5" />DOCX</a></>} />
      {p.fin.missing.length > 0 && <Notice tone="warn">Financial inputs missing: {p.fin.missing.join(", ")}. ALE and ROSI are not calculated until a person supplies them.</Notice>}
      {p.fin.cases && (
        <Card title="Scenario analysis" subtitle="ALE = SLE × ARO; ROSI = (ALE before − ALE after − annual cost) / annual cost; annual cost = TCO / 3">
          <table className="w-full text-[12px]"><thead className="text-[10.5px] uppercase text-muted"><tr><th className="py-1 text-left">Case</th><th className="text-right">ALE before</th><th className="text-right">ALE after</th><th className="text-right">Risk reduction /yr</th><th className="text-right">Annual cost</th><th className="text-right">ROSI</th></tr></thead>
            <tbody>{p.fin.cases.map((c) => <tr key={c.case} className="border-t"><td className="py-1 capitalize">{c.case}</td><td className="tabular text-right">{php(c.aleBefore)}</td><td className="tabular text-right">{php(c.aleAfter)}</td><td className="tabular text-right">{php(c.riskReduction)}</td><td className="tabular text-right">{php(p.fin.annualCost)}</td><td className={`tabular text-right font-semibold ${c.rosi >= 0 ? "text-ok" : "text-bad"}`}>{(c.rosi * 100).toFixed(0)}%</td></tr>)}</tbody></table>
          {p.fin.cases.length < 3 && <p className="mt-1 text-[11px] text-muted">Low and high cases appear once their inputs are entered.</p>}
        </Card>
      )}
      <Card title="Management proposal" subtitle="Generated from linked records; references are record IDs. Review before distribution.">
        <div className="grid gap-3 md:grid-cols-2">
          {p.sections.map((s) => (
            <div key={s.key}>
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-muted">{s.title}</h3>
              <p className={`whitespace-pre-line text-[12.5px] ${s.body.includes("INPUT REQUIRED") ? "text-warn" : ""}`}>{s.body}</p>
              {s.refs.length > 0 && <div className="mt-0.5">{s.refs.map((ref) => <span key={ref} className="mr-1 rounded bg-panel-2 px-1 font-mono text-[10.5px]">{ref.startsWith("FND") ? <Link className="text-accent" href={`/management/gap-analysis/${ref}`}>{ref}</Link> : ref}</span>)}</div>}
            </div>
          ))}
        </div>
      </Card>
      {can(user, "investment:write") && (
        <div className="grid gap-3 lg:grid-cols-3">
          <Card className="lg:col-span-2" title="Financial inputs (entered by a person)" subtitle="Leave blank if unknown. PHP for money; ARO as events per year.">
            <ActionForm action={saveInvestmentInputs} submit="Save inputs">
              <input type="hidden" name="code" value={code} />
              <div><label className={label} htmlFor="tco3y">Three-year TCO (PHP)</label><input id="tco3y" name="tco3y" type="number" min={0} defaultValue={n(p.fin.tco)} className={input} /></div>
              <p className="text-[11px] font-semibold text-muted">Single loss expectancy (PHP)</p><div className="grid grid-cols-3 gap-2">{tri("sle", r.sle, "1")}</div>
              <p className="text-[11px] font-semibold text-muted">ARO before</p><div className="grid grid-cols-3 gap-2">{tri("aroB", r.aroBefore, "0.01")}</div>
              <p className="text-[11px] font-semibold text-muted">ARO after</p><div className="grid grid-cols-3 gap-2">{tri("aroA", r.aroAfter, "0.01")}</div>
              <p className="text-[11px] font-semibold text-muted">Alternatives: 3-year cost (PHP) and note</p>
              {(["A", "B", "C", "D"] as const).map((k) => (
                <div key={k} className="grid grid-cols-3 gap-2"><input aria-label={`Option ${k} cost`} name={`opt${k}`} type="number" min={0} placeholder={`Option ${k} cost`} defaultValue={n(opt?.[k]?.cost3y)} className={input} /><input aria-label={`Option ${k} note`} name={`note${k}`} placeholder={`Option ${k} note`} defaultValue={opt?.[k]?.note ?? ""} className={`${input} col-span-2`} /></div>
              ))}
            </ActionForm>
          </Card>
          <Card title="Decision">
            <ActionForm action={setInvestmentStatus} submit="Update status">
              <input type="hidden" name="code" value={code} />
              <select name="status" defaultValue={p.inv.status} className={input} aria-label="Status">{["PROPOSED", "IN_REVIEW", "APPROVED", "REJECTED"].map((s) => <option key={s}>{s}</option>)}</select>
              <p className="text-[11px] text-muted">Only the CISO can approve. AI agents cannot make financial commitments.</p>
            </ActionForm>
          </Card>
        </div>
      )}
    </div>
  );
}
