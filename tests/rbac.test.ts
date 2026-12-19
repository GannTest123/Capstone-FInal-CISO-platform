import { describe, it, expect } from "vitest";
import { ROLE_DEFS, can, canTransitionAcceptance, allowedClassifications, departmentScope, type SessionUser } from "@/lib/rbac";

const user = (id: string, roleKey: string, extra: string[] = []): SessionUser => {
  const role = ROLE_DEFS.find((r) => r.key === roleKey)!;
  return { id, email: `${id}@demo.bank`, name: id, roleKey, roleName: role.name, departmentId: "d1", departmentCode: "SEC", permissions: [...role.permissions, ...extra] };
};

describe("role definitions", () => {
  it("defines 16 roles", () => expect(ROLE_DEFS.length).toBe(16));
  it("read-only roles hold no write, approve or submit permissions", () => {
    for (const r of ROLE_DEFS.filter((x) => x.readOnly))
      expect(r.permissions.filter((p) => /:(write|approve|submit|upload|configure|use|security_review|risk_review|business_approve)$/.test(p))).toEqual([]);
  });
  it("the system administrator holds no security approval permission", () => {
    const admin = ROLE_DEFS.find((r) => r.key === "SYSTEM_ADMIN")!;
    expect(admin.permissions.some((p) => p.startsWith("acceptance:") || p === "board:approve" || p === "report:approve")).toBe(false);
  });
  it("can() denies a null user", () => expect(can(null, "dashboard:read")).toBe(false));
});

describe("risk acceptance separation of duties", () => {
  const ciso = user("ciso", "CISO");
  const grc = user("grc", "GRC_OFFICER");
  const biz = user("biz", "BUSINESS_RISK_OWNER");
  const otherBiz = user("biz2", "BUSINESS_RISK_OWNER");

  it("blocks reviewing or approving your own request", () => {
    const r = canTransitionAcceptance(ciso, { status: "SECURITY_REVIEW", requesterId: "ciso", businessOwnerId: "biz" }, "APPROVE");
    expect(r.ok).toBe(false);
    expect(r.reason).toMatch(/Separation of duties/);
  });
  it("requires the stage permission", () => {
    expect(canTransitionAcceptance(biz, { status: "SECURITY_REVIEW", requesterId: "grc", businessOwnerId: "biz" }, "APPROVE").ok).toBe(false);
    expect(canTransitionAcceptance(ciso, { status: "SECURITY_REVIEW", requesterId: "grc", businessOwnerId: "biz" }, "APPROVE").ok).toBe(true);
  });
  it("only the named business owner gives business approval", () => {
    const acc = { status: "BUSINESS_APPROVAL", requesterId: "grc", businessOwnerId: "biz" };
    expect(canTransitionAcceptance(otherBiz, acc, "APPROVE").ok).toBe(false);
    expect(canTransitionAcceptance(biz, acc, "APPROVE").ok).toBe(true);
  });
  it("rejects unknown stages", () => {
    expect(canTransitionAcceptance(grc, { status: "DRAFT", requesterId: "x", businessOwnerId: "biz" }, "APPROVE").ok).toBe(false);
  });
});

describe("data scope", () => {
  it("department scope applies unless the user has scope:all", () => {
    expect(departmentScope(user("a", "SOC_ANALYST"))).toEqual({ departmentId: "d1" });
    expect(departmentScope(user("c", "CISO"))).toEqual({});
  });
  it("classification access follows kb:class permissions", () => {
    expect(allowedClassifications(user("a", "SOC_ANALYST"))).not.toContain("RESTRICTED");
  });
});
