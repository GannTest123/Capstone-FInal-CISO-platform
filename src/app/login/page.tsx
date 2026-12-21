import { LoginForm } from "./form";
import { oidcConfig } from "@/server/auth/oidc";
import { ShieldHalf } from "lucide-react";

const DEMO = [
  ["ciso@demo.bank", "CISO"], ["deputy@demo.bank", "Deputy CISO"], ["grc@demo.bank", "GRC Officer"], ["dpo@demo.bank", "Data Protection Officer"],
  ["vulnmgr@demo.bank", "Vulnerability Manager"], ["analyst@demo.bank", "SOC Analyst"], ["auditor@demo.bank", "Internal Auditor (read-only)"],
  ["bizowner@demo.bank", "Business Risk Owner"], ["board@demo.bank", "Executive Viewer"], ["admin@demo.bank", "System Administrator"],
];

export const dynamic = "force-dynamic";

export default function LoginPage() {
  // Demo accounts are listed only on a local install that still uses the default password.
  const showDemo = !process.env.VERCEL && !process.env.DEMO_PASSWORD;
  const sso = oidcConfig();
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className={showDemo ? "grid w-full max-w-3xl gap-4 md:grid-cols-2" : "w-full max-w-sm"}>
        <div className="glass rounded-[20px] p-6">
          <div className="mb-5 flex items-center gap-2.5"><span className="icon-box h-9 w-9"><ShieldHalf className="h-5 w-5" /></span><span className="text-[15px] font-bold uppercase tracking-[0.12em]">CISO Command Center</span></div>
          <LoginForm />
          <div className="mt-4 rounded border border-dashed p-2 text-[12px] text-muted">
            Enterprise SSO (Microsoft Entra ID, OIDC): {sso ? "configured, but the sign-in flow is not implemented yet (Phase 5)." : "not configured. Sign-in flow is planned for Phase 5."}
          </div>
        </div>
        {showDemo && <div className="glass rounded-[20px] p-6 text-[13px]">
          <div className="mb-1 font-semibold">Demo accounts (synthetic)</div>
          <p className="mb-2 text-muted">Password for every demo account: <span className="font-mono">Demo!2026</span>. Each role sees only what its permissions allow.</p>
          <ul className="space-y-0.5">{DEMO.map(([e, r]) => <li key={e} className="flex justify-between gap-2"><span className="font-mono">{e}</span><span className="text-muted">{r}</span></li>)}</ul>
          <p className="mt-3 text-[12px] text-muted">Bangko Demo Digital Bank is fictional. All data in this environment is synthetic.</p>
        </div>}
      </div>
    </main>
  );
}
