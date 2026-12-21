import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Badge, Notice } from "@/components/ui/primitives";
import { ActionForm } from "@/components/ui/action-form";
import { updateRolePermissions } from "@/app/actions/admin";
import { PERMISSIONS, can } from "@/lib/rbac";

export default async function Roles({ searchParams }: PageProps<"/admin/roles">) {
  const user = await requirePage("admin:read");
  const sp = await searchParams;
  const roles = await prisma.role.findMany({ include: { _count: { select: { users: true } } }, orderBy: { name: "asc" } });
  const sel = roles.find((r) => r.key === sp.role) ?? roles[0];
  const groups = [...new Set(PERMISSIONS.map((p) => p.split(":")[0]))];
  return (
    <div className="space-y-3">
      <PageHeader title="Roles and Permissions" description="16 configurable roles. Permissions are enforced on the server for every page, action and API route." synthetic={false} />
      <Card title="Permission matrix" subtitle="Rows: permissions. Columns: roles. ● = granted">
        <div className="overflow-x-auto">
          <table className="text-[11.5px]">
            <thead><tr><th className="min-w-44 text-left font-medium text-muted">Permission</th>{roles.map((r) => <th key={r.key} className="w-9 align-bottom font-medium text-muted"><a href={`?role=${r.key}`} className="block h-28 w-6 [writing-mode:vertical-rl] rotate-180 whitespace-nowrap text-left hover:text-fg">{r.name}</a></th>)}</tr></thead>
            <tbody>{PERMISSIONS.map((p) => <tr key={p} className="border-t"><td className="font-mono">{p}</td>{roles.map((r) => <td key={r.key} className="text-center">{r.permissions.includes(p) ? <span className="text-ok">●</span> : <span className="text-border">·</span>}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </Card>
      <Card title={`Edit role: ${sel.name}`} subtitle={`${sel.description ?? ""} · ${sel._count.users} users${sel.readOnly ? " · read-only role" : ""}`} actions={sel.readOnly ? <Badge value="READ ONLY" /> : null}>
        {can(user, "admin:write") ? (
          <ActionForm action={updateRolePermissions} submit="Save permissions">
            <input type="hidden" name="key" value={sel.key} />
            <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-5">
              {groups.map((g) => (
                <fieldset key={g} className="rounded border p-2"><legend className="px-1 text-[12px] font-semibold uppercase text-muted">{g}</legend>
                  {PERMISSIONS.filter((p) => p.startsWith(g + ":")).map((p) => <label key={p} className="flex items-center gap-1.5 text-[12.5px]"><input type="checkbox" name="perm" value={p} defaultChecked={sel.permissions.includes(p)} /><span className="font-mono">{p.split(":").slice(1).join(":")}</span></label>)}
                </fieldset>
              ))}
            </div>
            <Notice>Guards: read-only roles cannot receive write or approval permissions; the administrator role cannot hold security approval permissions and must keep admin:write.</Notice>
          </ActionForm>
        ) : <p className="text-[13px] text-muted">{sel.permissions.join(", ")}</p>}
      </Card>
    </div>
  );
}
