import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, KV, input } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { updateSetting } from "@/app/actions/admin";
import { can } from "@/lib/rbac";
import { getProvider } from "@/server/ai/providers";
import { embeddingProvider } from "@/server/rag/embed";
import { oidcConfig } from "@/server/auth/oidc";

const EDITABLE = ["riskMatrix", "retention", "ai"];

export default async function Settings() {
  const user = await requirePage("admin:read");
  const settings = await prisma.systemSetting.findMany({ orderBy: { key: "asc" } });
  const prov = getProvider();
  return (
    <div className="space-y-3">
      <PageHeader title="System Settings" description="Platform configuration. Secrets are read from environment variables or a secrets manager and are never shown here." synthetic={false} />
      <Card title="Runtime (from environment, read-only)">
        <KV cols={4} items={[["AI provider in use", `${prov.name} (${prov.model})`], ["Embedding provider", embeddingProvider()], ["SSO (OIDC)", oidcConfig() ? "configured, flow not implemented" : "not configured"], ["Rate limiter", "in-memory (single instance)"], ["Node environment", process.env.NODE_ENV], ["Database", "PostgreSQL + pgvector"], ["API keys exposed to browser", "none"], ["Demo data", "synthetic"]]} />
      </Card>
      {settings.map((s) => (
        <Card key={s.key} title={s.key} subtitle={EDITABLE.includes(s.key) ? "Validated against a schema on save" : "Read-only"}>
          {can(user, "admin:write") && EDITABLE.includes(s.key) ? (
            <ActionForm action={updateSetting} submit="Save">
              <input type="hidden" name="key" value={s.key} />
              <textarea name="value" defaultValue={JSON.stringify(s.value, null, 2)} rows={6} className={`${input} font-mono`} aria-label={`${s.key} value`} />
            </ActionForm>
          ) : <pre className="font-mono text-[11px]">{JSON.stringify(s.value, null, 2)}</pre>}
        </Card>
      ))}
    </div>
  );
}
