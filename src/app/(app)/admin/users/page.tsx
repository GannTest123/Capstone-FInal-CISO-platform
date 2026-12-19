import { requirePage } from "@/server/guard";
import { prisma } from "@/server/db";
import { Card, PageHeader, Stat, StatGrid, input, label } from "@/components/ui/primitives";
import { DataTable } from "@/components/ui/data-table";
import { ActionForm } from "@/components/ui/action-form";
import { createUser, updateUser } from "@/app/actions/admin";
import { can } from "@/lib/rbac";

export default async function Users() {
  const user = await requirePage("admin:read");
  const [users, roles, depts] = await Promise.all([prisma.user.findMany({ include: { role: true, department: true }, orderBy: { name: "asc" } }), prisma.role.findMany({ orderBy: { name: "asc" } }), prisma.department.findMany({ orderBy: { name: "asc" } })]);
  return (
    <div className="space-y-3">
      <PageHeader title="User Management" description="Local demo accounts. With SSO enabled (Phase 5), users are provisioned from Entra ID and roles map from groups." />
      <StatGrid>
        <Stat label="Users" value={users.length} /><Stat label="Active" value={users.filter((u) => u.active).length} tone="ok" /><Stat label="Inactive" value={users.filter((u) => !u.active).length} />
        <Stat label="Roles in use" value={new Set(users.map((u) => u.roleId)).size} /><Stat label="SSO-linked" value={users.filter((u) => u.externalId).length} /><Stat label="Never signed in" value={users.filter((u) => !u.lastLoginAt).length} />
      </StatGrid>
      <Card title="Users"><DataTable exportName="users" rows={users.map((u) => ({ name: u.name, email: u.email, role: u.role.name, dept: u.department.code, active: u.active, last: u.lastLoginAt?.toISOString() ?? null }))} columns={[{ key: "name", label: "Name" }, { key: "email", label: "Email", type: "mono" }, { key: "role", label: "Role", filter: true }, { key: "dept", label: "Dept", filter: true }, { key: "active", label: "Active", type: "bool" }, { key: "last", label: "Last sign-in", type: "date" }]} /></Card>
      {can(user, "admin:write") && (
        <div className="grid gap-3 lg:grid-cols-2">
          <Card title="Create user">
            <ActionForm action={createUser} submit="Create user">
              <div className="grid gap-2 md:grid-cols-2">
                <div><label className={label} htmlFor="name">Name</label><input id="name" name="name" required className={input} /></div>
                <div><label className={label} htmlFor="email">Email</label><input id="email" name="email" type="email" required className={input} /></div>
                <div><label className={label} htmlFor="roleKey">Role</label><select id="roleKey" name="roleKey" className={input}>{roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></div>
                <div><label className={label} htmlFor="departmentCode">Department</label><select id="departmentCode" name="departmentCode" className={input}>{depts.map((d) => <option key={d.code} value={d.code}>{d.name}</option>)}</select></div>
                <div className="md:col-span-2"><label className={label} htmlFor="password">Initial password (min 12 characters)</label><input id="password" name="password" type="password" minLength={12} required autoComplete="new-password" className={input} /></div>
              </div>
            </ActionForm>
          </Card>
          <Card title="Change role or deactivate">
            <ActionForm action={updateUser}>
              <div className="grid gap-2 md:grid-cols-3">
                <div><label className={label} htmlFor="id">User</label><select id="id" name="id" className={input}>{users.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.role.name})</option>)}</select></div>
                <div><label className={label} htmlFor="roleKey2">Role</label><select id="roleKey2" name="roleKey" className={input}>{roles.map((r) => <option key={r.key} value={r.key}>{r.name}</option>)}</select></div>
                <div><label className={label} htmlFor="active">Status</label><select id="active" name="active" className={input}><option value="true">Active</option><option value="false">Inactive</option></select></div>
              </div>
            </ActionForm>
          </Card>
        </div>
      )}
    </div>
  );
}
