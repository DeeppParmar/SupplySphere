import { describe, expect, it } from "vitest";
import { hasPermission, ROLE_HIERARCHY } from "../src/lib/rbac";
import { signToken, verifyScryptPassword, verifyToken } from "../src/lib/auth";

describe("RBAC hierarchy, scopes, and auth primitives", () => {
  it("enforces distinct role hierarchy and approval limits", () => {
    expect(ROLE_HIERARCHY.finance_officer.tier).toBe(1);
    expect(ROLE_HIERARCHY.finance_officer.approvalLimitUsd).toBe(500000);
    expect(ROLE_HIERARCHY.procurement_officer.approvalLimitUsd).toBe(25000);
    expect(ROLE_HIERARCHY.supplier.approvalLimitUsd).toBe(0);

    expect(hasPermission("finance_officer", "billing:pay")).toBe(true);
    expect(hasPermission("procurement_officer", "billing:pay")).toBe(false);
    expect(hasPermission("supplier", "po:approve")).toBe(false);
    expect(hasPermission("warehouse_operator", "dispatch:write")).toBe(true);
    expect(hasPermission("quality_inspector", "quality:decide")).toBe(true);
  });

  it("signs and verifies JWT session tokens and rejects tampering", () => {
    const token = signToken({ sub: "user-1", sid: "sess-1" }, 300);
    const decoded = verifyToken(token);
    expect(decoded?.sub).toBe("user-1");

    const tampered = `${token.slice(0, -2)}xx`;
    expect(verifyToken(tampered)).toBeNull();
  });

  it("verifies scrypt password hashes", () => {
    const hash =
      "scrypt:supplysphere_salt_2026:71923bf6792c1d816a8c8caae19e791fa691c8937f81f484ec890d77cd13926c982b0c79aa83aa29781ef3a38e8ec747ab855672d3cec8a4bc0814d42c0505ea";
    expect(verifyScryptPassword("SupplySphere@2026", hash)).toBe(true);
    expect(verifyScryptPassword("WrongPassword", hash)).toBe(false);
  });
});
