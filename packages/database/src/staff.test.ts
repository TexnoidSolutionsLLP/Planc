import { describe, expect, it } from "vitest";
import { StaffError, isActiveStaff, isActiveSuperAdmin, normalizeStaffEmail, staffLevelOf } from "./staff";

describe("staff levels", () => {
  it("a merchant is never staff, even with the super-admin flag set", () => {
    const merchant = { platformRole: "MERCHANT", status: "ACTIVE", isSuperAdmin: true } as const;
    expect(staffLevelOf(merchant)).toBeNull();
    expect(isActiveStaff(merchant)).toBe(false);
    expect(isActiveSuperAdmin(merchant)).toBe(false);
  });

  it("tells platform admins and super admins apart", () => {
    expect(staffLevelOf({ platformRole: "PLATFORM_ADMIN", isSuperAdmin: false })).toBe("PLATFORM_ADMIN");
    expect(staffLevelOf({ platformRole: "PLATFORM_ADMIN", isSuperAdmin: true })).toBe("SUPER_ADMIN");
  });

  it("a platform admin is staff but cannot manage staff", () => {
    const admin = { platformRole: "PLATFORM_ADMIN", status: "ACTIVE", isSuperAdmin: false } as const;
    expect(isActiveStaff(admin)).toBe(true);
    expect(isActiveSuperAdmin(admin)).toBe(false);
  });

  it("a suspended staff member has no staff powers at either level", () => {
    const suspended = { platformRole: "PLATFORM_ADMIN", status: "SUSPENDED", isSuperAdmin: true } as const;
    expect(isActiveStaff(suspended)).toBe(false);
    expect(isActiveSuperAdmin(suspended)).toBe(false);
  });
});

describe("normalizeStaffEmail", () => {
  it("trims and lower-cases", () => {
    expect(normalizeStaffEmail("  Jane.Doe@Gmail.com ")).toBe("jane.doe@gmail.com");
  });

  it.each(["", "   ", "nope", "a@b", "a b@c.com", "@gmail.com", `${"a".repeat(250)}@x.com`])("rejects %j", (bad) => {
    expect(() => normalizeStaffEmail(bad)).toThrow(StaffError);
  });
});
