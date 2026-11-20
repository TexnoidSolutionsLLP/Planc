import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";

/**
 * "Can just any Google account get into the admin app?" — answered against a
 * real Postgres by running the actual sign-in decision (resolveStaffUser) for
 * every kind of account. Skipped unless TEST_DATABASE_URL is set (throwaway DB only).
 */
const TEST_DB = process.env.TEST_DATABASE_URL;

describe.skipIf(!TEST_DB)("who can sign in to the admin app", () => {
  let auth: typeof import("./index");
  let prisma: typeof import("@sellly/database").prisma;
  const tag = randomUUID().slice(0, 8);
  const mail = (name: string) => `${name}-${tag}@test.local`;

  type AuthArg = Parameters<typeof import("./index").resolveStaffUser>[0];
  const google = (email: string, over: Record<string, unknown> = {}) =>
    ({
      id: `auth-${randomUUID()}`,
      email,
      email_confirmed_at: "2026-01-01T00:00:00Z",
      identities: [{ provider: "google", identity_data: { email, email_verified: true } }],
      ...over,
    }) as unknown as AuthArg;
  const passwordOnly = (email: string) =>
    ({
      id: `auth-${randomUUID()}`,
      email,
      email_confirmed_at: "2026-01-01T00:00:00Z",
      identities: [{ provider: "email", identity_data: { email, email_verified: true } }],
    }) as unknown as AuthArg;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_DB;
    // A super admin always exists here, so the bootstrap email below can never mint a new one.
    process.env.SUPER_ADMIN_EMAIL = mail("bootstrap");
    auth = await import("./index");
    ({ prisma } = await import("@sellly/database"));
    const mk = (name: string, data: Record<string, unknown> = {}) => prisma.user.create({ data: { email: mail(name), name, ...data } });
    await mk("existing-super", { platformRole: "PLATFORM_ADMIN", isSuperAdmin: true });
    await mk("pending-staff", { platformRole: "PLATFORM_ADMIN" });
    await mk("pending-staff-pw", { platformRole: "PLATFORM_ADMIN" });
    await mk("linked-elsewhere", { platformRole: "PLATFORM_ADMIN", authId: `auth-${randomUUID()}` });
    await mk("a-merchant");
    await mk("removed-staff"); // a former staff member, now a plain account
  });

  afterAll(async () => {
    if (!prisma) return;
    const users = await prisma.user.findMany({ where: { email: { endsWith: `-${tag}@test.local` } }, select: { id: true } });
    await prisma.auditLog.deleteMany({ where: { userId: { in: users.map((u) => u.id) } } });
    await prisma.user.deleteMany({ where: { email: { endsWith: `-${tag}@test.local` } } });
    await prisma.$disconnect();
  });

  it("a random Google account that isn't on the staff list is refused, and nothing is created for it", async () => {
    expect(await auth.resolveStaffUser(google(mail("stranger")), mail("stranger"))).toBeNull();
    expect(await prisma.user.findUnique({ where: { email: mail("stranger") } })).toBeNull();
  });

  it("a staff member added by email gets in, and their first Google sign-in links the account", async () => {
    const authUser = google(mail("pending-staff"));
    const user = await auth.resolveStaffUser(authUser, mail("pending-staff"));
    expect(user?.platformRole).toBe("PLATFORM_ADMIN");
    expect(user?.authId).toBe(authUser.id);
    // The same Google account keeps working on the next request.
    expect((await auth.resolveStaffUser(authUser, mail("pending-staff")))?.id).toBe(user?.id);
  });

  it("someone who signs up with a password using a staff email does NOT get that staff row", async () => {
    const attacker = passwordOnly(mail("pending-staff-pw"));
    expect(await auth.resolveStaffUser(attacker, mail("pending-staff-pw"))).toBeNull();
    const row = await prisma.user.findUniqueOrThrow({ where: { email: mail("pending-staff-pw") } });
    expect(row.authId).toBeNull();
  });

  it("a Google account can't take over a staff row that is already linked to someone else", async () => {
    expect(await auth.resolveStaffUser(google(mail("linked-elsewhere")), mail("linked-elsewhere"))).toBeNull();
  });

  it("a merchant's Google account is not admitted and not promoted", async () => {
    expect(await auth.resolveStaffUser(google(mail("a-merchant")), mail("a-merchant"))).toBeNull();
    const row = await prisma.user.findUniqueOrThrow({ where: { email: mail("a-merchant") } });
    expect(row.platformRole).toBe("MERCHANT");
    expect(row.authId).toBeNull();
  });

  it("a removed staff member's Google account is no longer admitted", async () => {
    expect(await auth.resolveStaffUser(google(mail("removed-staff")), mail("removed-staff"))).toBeNull();
  });

  it("the SUPER_ADMIN_EMAIL bootstrap does nothing once a super admin exists", async () => {
    expect(await auth.resolveStaffUser(google(mail("bootstrap")), mail("bootstrap"))).toBeNull();
    expect(await prisma.user.findUnique({ where: { email: mail("bootstrap") } })).toBeNull();
  });

  it("an unverified or missing Google identity is refused even for a listed address", async () => {
    await prisma.user.create({ data: { email: mail("listed"), platformRole: "PLATFORM_ADMIN" } });
    expect(await auth.resolveStaffUser(google(mail("listed"), { email_confirmed_at: undefined }), mail("listed"))).toBeNull();
    expect(await auth.resolveStaffUser(google(mail("listed"), { identities: [] }), mail("listed"))).toBeNull();
  });
});
