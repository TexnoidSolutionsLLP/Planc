import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";

/**
 * Real Postgres, all migrations applied (including the super-admin CHECK).
 * Skipped unless TEST_DATABASE_URL is set — never point it at data you care about.
 */
const TEST_DB = process.env.TEST_DATABASE_URL;

describe.skipIf(!TEST_DB)("staff management", () => {
  let db: typeof import("./index");
  const tag = randomUUID().slice(0, 8);
  const mail = (name: string) => `${name}-${tag}@test.local`;
  const ids = { superA: "", superB: "", admin: "", merchant: "", owner: "" };

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DB;
    db = await import("./index");
    const { prisma } = db;
    const mk = (name: string, data: Record<string, unknown> = {}) => prisma.user.create({ data: { email: mail(name), name, ...data } });
    ids.superA = (await mk("supera", { platformRole: "PLATFORM_ADMIN", isSuperAdmin: true })).id;
    ids.superB = (await mk("superb", { platformRole: "PLATFORM_ADMIN", isSuperAdmin: true })).id;
    ids.admin = (await mk("admin", { platformRole: "PLATFORM_ADMIN" })).id;
    ids.merchant = (await mk("merchant")).id;
    ids.owner = (await mk("owner")).id;
    await prisma.store.create({ data: { name: "T", slug: `staff-test-${tag}`, members: { create: { userId: ids.owner, role: "OWNER" } } } });
  });

  afterAll(async () => {
    if (!db) return;
    const { prisma } = db;
    await prisma.store.deleteMany({ where: { slug: `staff-test-${tag}` } });
    const users = await prisma.user.findMany({ where: { email: { endsWith: `-${tag}@test.local` } }, select: { id: true } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `-${tag}@test.local` } } });
    await prisma.$disconnect();
  });

  const code = (p: Promise<unknown>) =>
    p.then(
      () => "ok",
      (e) => (e as { code?: string }).code ?? "error",
    );

  it("a platform admin cannot add, change or remove staff", async () => {
    const { addStaff, setStaffLevel, removeStaff } = db;
    expect(await code(addStaff({ actorId: ids.admin, email: mail("x"), level: "PLATFORM_ADMIN" }))).toBe("NOT_SUPER_ADMIN");
    expect(await code(setStaffLevel({ actorId: ids.admin, targetId: ids.superB, level: "PLATFORM_ADMIN" }))).toBe("NOT_SUPER_ADMIN");
    expect(await code(removeStaff({ actorId: ids.admin, targetId: ids.superB }))).toBe("NOT_SUPER_ADMIN");
  });

  it("a merchant cannot manage staff, and the database refuses a non-staff super admin", async () => {
    expect(await code(db.addStaff({ actorId: ids.merchant, email: mail("y"), level: "SUPER_ADMIN" }))).toBe("NOT_SUPER_ADMIN");
    await expect(db.prisma.user.update({ where: { id: ids.merchant }, data: { isSuperAdmin: true } })).rejects.toThrow();
  });

  it("a super admin can add staff by email; the row waits, unlinked, for the first Google sign-in", async () => {
    const user = await db.addStaff({ actorId: ids.superA, email: ` ${mail("NewPerson")} `, name: "New", level: "PLATFORM_ADMIN" });
    expect(user.email).toBe(mail("newperson"));
    expect(user.authId).toBeNull();
    expect(user.platformRole).toBe("PLATFORM_ADMIN");
    expect(user.isSuperAdmin).toBe(false);
    expect(await code(db.addStaff({ actorId: ids.superA, email: mail("newperson"), level: "PLATFORM_ADMIN" }))).toBe("DUPLICATE");
    const log = await db.prisma.auditLog.findFirst({ where: { userId: ids.superA, action: "staff.added", entityId: user.id } });
    expect(log).not.toBeNull();
  });

  it("refuses an email that belongs to a store", async () => {
    expect(await code(db.addStaff({ actorId: ids.superA, email: mail("owner"), level: "PLATFORM_ADMIN" }))).toBe("OWNS_STORE");
  });

  it("can't change or remove yourself", async () => {
    expect(await code(db.setStaffLevel({ actorId: ids.superA, targetId: ids.superA, level: "PLATFORM_ADMIN" }))).toBe("SELF");
    expect(await code(db.removeStaff({ actorId: ids.superA, targetId: ids.superA }))).toBe("SELF");
  });

  it("removal makes the person a plain account at once and is audited", async () => {
    const added = await db.addStaff({ actorId: ids.superA, email: mail("temp"), level: "SUPER_ADMIN" });
    await db.removeStaff({ actorId: ids.superA, targetId: added.id });
    const after = await db.prisma.user.findUniqueOrThrow({ where: { id: added.id } });
    expect(after.platformRole).toBe("MERCHANT");
    expect(after.isSuperAdmin).toBe(false);
    expect(db.isActiveStaff(after)).toBe(false);
    expect(await db.prisma.auditLog.findFirst({ where: { userId: ids.superA, action: "staff.removed", entityId: added.id } })).not.toBeNull();
  });

  it("there is always another super admin: the last one can't be demoted or removed", async () => {
    // Demote B; A is now the only one, so B can't be the actor any more — use A to try to demote the only other.
    await db.setStaffLevel({ actorId: ids.superA, targetId: ids.superB, level: "PLATFORM_ADMIN" });
    // Now only A is a super admin. B (now plain staff) can't act, and A can't touch themselves.
    expect(await code(db.setStaffLevel({ actorId: ids.admin, targetId: ids.superA, level: "PLATFORM_ADMIN" }))).toBe("NOT_SUPER_ADMIN");
    // Promote B back, then demote A through B: allowed, because B remains a super admin.
    await db.setStaffLevel({ actorId: ids.superA, targetId: ids.superB, level: "SUPER_ADMIN" });
    await db.setStaffLevel({ actorId: ids.superB, targetId: ids.superA, level: "PLATFORM_ADMIN" });
    // Now only B is a super admin; A (plain staff) cannot remove B, and B cannot remove themself.
    expect(await code(db.removeStaff({ actorId: ids.superA, targetId: ids.superB }))).toBe("NOT_SUPER_ADMIN");
    expect(await code(db.removeStaff({ actorId: ids.superB, targetId: ids.superB }))).toBe("SELF");
    const supers = await db.prisma.user.count({ where: { id: { in: [ids.superA, ids.superB] }, isSuperAdmin: true } });
    expect(supers).toBe(1);
  });
});
