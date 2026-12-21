import { ActionForm } from "@/components/ui/action-form";
import { saveRisk } from "@/app/actions/governance";
import { input, label } from "@/components/ui/primitives";

type R = Partial<{ code: string; title: string; description: string; category: string; inherentLikelihood: number; inherentImpact: number; existingControls: string; controlEffectiveness: string; targetScore: number; appetite: string; treatment: string; status: string; ownerEmail: string; departmentCode: string; serviceCode: string; reviewDate: string }>;

export function RiskForm({ r = {}, owners, departments, services }: { r?: R; owners: { email: string; name: string }[]; departments: { code: string; name: string }[]; services: { code: string; name: string }[] }) {
  const sel = (name: keyof R, opts: (string | [string, string])[], def?: string) => (
    <select id={name} name={name} defaultValue={(r[name] as string) ?? def} className={input}>{opts.map((o) => Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o}>{o}</option>)}</select>
  );
  return (
    <ActionForm action={saveRisk} submit={r.code ? "Save changes" : "Create risk"}>
      {r.code && <input type="hidden" name="code" value={r.code} />}
      <div className="grid gap-2 md:grid-cols-3">
        <div className="md:col-span-2"><label className={label} htmlFor="title">Title</label><input id="title" name="title" required minLength={5} defaultValue={r.title} className={input} /></div>
        <div><label className={label} htmlFor="category">Category</label>{sel("category", ["Cyber", "Technology", "Data Privacy", "Third-Party", "Resilience", "Compliance", "AI"], "Cyber")}</div>
        <div className="md:col-span-3"><label className={label} htmlFor="description">Description</label><textarea id="description" name="description" required rows={2} defaultValue={r.description} className={input} /></div>
        <div><label className={label} htmlFor="inherentLikelihood">Inherent likelihood (1–5)</label>{sel("inherentLikelihood", ["1", "2", "3", "4", "5"], "3")}</div>
        <div><label className={label} htmlFor="inherentImpact">Inherent impact (1–5)</label>{sel("inherentImpact", ["1", "2", "3", "4", "5"], "3")}</div>
        <div><label className={label} htmlFor="controlEffectiveness">Control effectiveness</label>{sel("controlEffectiveness", ["EFFECTIVE", "PARTIALLY_EFFECTIVE", "INEFFECTIVE"], "PARTIALLY_EFFECTIVE")}</div>
        <div className="md:col-span-3"><label className={label} htmlFor="existingControls">Existing controls</label><textarea id="existingControls" name="existingControls" required rows={2} defaultValue={r.existingControls} className={input} /></div>
        <div><label className={label} htmlFor="targetScore">Target risk (1–25)</label><input id="targetScore" name="targetScore" type="number" min={1} max={25} required defaultValue={r.targetScore ?? 6} className={input} /></div>
        <div><label className={label} htmlFor="appetite">Risk appetite</label>{sel("appetite", ["LOW", "MODERATE", "HIGH"], "LOW")}</div>
        <div><label className={label} htmlFor="treatment">Treatment</label>{sel("treatment", ["MITIGATE", "ACCEPT", "TRANSFER", "AVOID"], "MITIGATE")}</div>
        <div><label className={label} htmlFor="ownerEmail">Risk owner</label>{sel("ownerEmail", owners.map((o) => [o.email, o.name]))}</div>
        <div><label className={label} htmlFor="departmentCode">Department</label>{sel("departmentCode", departments.map((d) => [d.code, d.name]))}</div>
        <div><label className={label} htmlFor="serviceCode">Business service</label>{sel("serviceCode", [["", "—"], ...services.map((s) => [s.code, s.name] as [string, string])])}</div>
        <div><label className={label} htmlFor="status">Status</label>{sel("status", ["OPEN", "MONITORING", "CLOSED"], "OPEN")}</div>
        <div><label className={label} htmlFor="reviewDate">Review date</label><input id="reviewDate" name="reviewDate" type="date" required defaultValue={r.reviewDate} className={input} /></div>
        <div><label className={label} htmlFor="note">Change note</label><input id="note" name="note" className={input} placeholder="Why this changed" /></div>
      </div>
      <p className="text-[12px] text-muted">Residual likelihood, impact and score are calculated on the server from inherent values and control effectiveness (5×5 matrix).</p>
    </ActionForm>
  );
}
