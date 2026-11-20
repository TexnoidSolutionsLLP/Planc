import { Prisma, type User } from "@prisma/client";
import { prisma } from "./index";

/**
 * Who is Sellly staff, and who can change that. Two levels:
 *
 *   platform admin — sees every merchant and store (private data still needs
 *                    an owner's approval, see access.ts)
 *   super admin    — the same, plus adds/removes staff and changes levels
 *
 * Both are `platformRole = PLATFORM_ADMIN`; a super admin also has
 * `isSuperAdmin`. Every function here re-checks the actor against the database,
 * so a stale session or a forged form can't skip the rules, and every change
 * writes an audit row in the same transaction.
 */

export type StaffLevel = "PLATFORM_ADMIN" | "SUPER_ADMIN";

export class StaffError extends Error {
  constructor(
    public code: "NOT_SUPER_ADMIN" | "INVALID" | "NOT_FOUND" | "DUPLICATE" | "OWNS_STORE" | "SELF" | "LAST_SUPER_ADMIN" | "BUSY",
    message: string,
  ) {
    super(message);
    this.name = "StaffError";
  }
}

export function staffLevelOf(user: Pick<User, "platformRole" | "isSuperAdmin">): StaffLevel | null {
  if (user.platformRole !== "PLATFORM_ADMIN") return null;
  return user.isSuperAdmin ? "SUPER_ADMIN" : "PLATFORM_ADMIN";
}

export function isActiveStaff(user: Pick<User, "platformRole" | "status">) {
  return user.platformRole === "PLATFORM_ADMIN" && user.status === "ACTIVE";
}

export function isActiveSuperAdmin(user: Pick<User, "platformRole" | "status" | "isSuperAdmin">) {
  return isActiveStaff(user) && user.isSuperAdmin;
}

// Deliberately simple: Google decides which addresses are real. This only
// rejects obvious typos before they reach the staff list.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeStaffEmail(input: string) {
  const email = input.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new StaffError("INVALID", "Enter a valid email address");
  }
  return email;
}

type Tx = Prisma.TransactionClient;

async function requireSuperAdmin(tx: Tx, actorId: string) {
  const actor = await tx.user.findUnique({ where: { id: actorId } });
  if (!actor || !isActiveSuperAdmin(actor)) {
    throw new StaffError("NOT_SUPER_ADMIN", "Only a super admin can manage staff");
  }
  return actor;
}

async function activeSuperAdminCountExcluding(tx: Tx, userId: string) {
  return tx.user.count({
    where: { id: { not: userId }, platformRole: "PLATFORM_ADMIN", isSuperAdmin: true, status: "ACTIVE" },
  });
}

/**
 * Serializable, so two super admins removing each other at the same moment
 * can't both pass the "someone else is still a super admin" check.
 */
async function staffTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  try {
    return await prisma.$transaction(fn, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (err) {
    if ((err as { code?: string }).code === "P2034") {
      throw new StaffError("BUSY", "Another change was happening at the same time. Try again.");
    }
    throw err;
  }
}

export async function listStaff() {
  return prisma.user.findMany({
    where: { platformRole: "PLATFORM_ADMIN" },
    select: { id: true, email: true, name: true, status: true, isSuperAdmin: true, authId: true, lastActiveAt: true, createdAt: true },
    orderBy: [{ isSuperAdmin: "desc" }, { createdAt: "asc" }],
  });
}

/**
 * Adds an email to the staff list. The person isn't signed in yet: they
 * sign in with Google using exactly this address, and the first sign-in links
 * their Google account to this row.
 */
export async function addStaff(input: { actorId: string; email: string; name?: string; level: StaffLevel }) {
  const email = normalizeStaffEmail(input.email);
  const name = input.name?.trim().slice(0, 120) || null;
  if (input.level !== "PLATFORM_ADMIN" && input.level !== "SUPER_ADMIN") throw new StaffError("INVALID", "Pick a staff level");

  return staffTransaction(async (tx) => {
    const actor = await requireSuperAdmin(tx, input.actorId);
    const existing = await tx.user.findUnique({ where: { email }, include: { memberships: { select: { id: true } } } });

    if (existing?.platformRole === "PLATFORM_ADMIN") throw new StaffError("DUPLICATE", `${email} is already staff`);
    // Staff and merchant identities stay separate: an account that belongs to any store can't
    // be staff, or one person could sit on both sides of an access request.
    if (existing && existing.memberships.length > 0) {
      throw new StaffError("OWNS_STORE", `${email} belongs to a store. Staff need an email that isn't used on a merchant account.`);
    }

    const data = { platformRole: "PLATFORM_ADMIN" as const, isSuperAdmin: input.level === "SUPER_ADMIN", status: "ACTIVE" as const };
    const user = existing
      ? await tx.user.update({ where: { id: existing.id }, data: { ...data, ...(name ? { name } : {}) } })
      : await tx.user.create({ data: { email, name, ...data } });

    await tx.auditLog.create({
      data: { userId: actor.id, action: "staff.added", entity: "user", entityId: user.id, metadata: { email, level: input.level } },
    });
    return user;
  });
}

export async function setStaffLevel(input: { actorId: string; targetId: string; level: StaffLevel }) {
  if (input.level !== "PLATFORM_ADMIN" && input.level !== "SUPER_ADMIN") throw new StaffError("INVALID", "Pick a staff level");

  return staffTransaction(async (tx) => {
    const actor = await requireSuperAdmin(tx, input.actorId);
    if (input.targetId === actor.id) throw new StaffError("SELF", "You can't change your own level");

    const target = await tx.user.findUnique({ where: { id: input.targetId } });
    if (!target || target.platformRole !== "PLATFORM_ADMIN") throw new StaffError("NOT_FOUND", "That person isn't staff");

    const from = staffLevelOf(target);
    if (from === input.level) throw new StaffError("INVALID", `They're already a ${input.level === "SUPER_ADMIN" ? "super admin" : "platform admin"}`);
    if (input.level === "PLATFORM_ADMIN" && (await activeSuperAdminCountExcluding(tx, target.id)) === 0) {
      throw new StaffError("LAST_SUPER_ADMIN", "There must always be at least one other super admin");
    }

    const user = await tx.user.update({ where: { id: target.id }, data: { isSuperAdmin: input.level === "SUPER_ADMIN" } });
    await tx.auditLog.create({
      data: { userId: actor.id, action: "staff.level_changed", entity: "user", entityId: target.id, metadata: { email: target.email, from, to: input.level } },
    });
    return user;
  });
}

/**
 * Takes staff access away at once: the person stays a plain account (so
 * their history is kept), and every staff check reads the role from this row.
 * Their existing store-access grants stop working with it.
 */
export async function removeStaff(input: { actorId: string; targetId: string }) {
  return staffTransaction(async (tx) => {
    const actor = await requireSuperAdmin(tx, input.actorId);
    if (input.targetId === actor.id) throw new StaffError("SELF", "You can't remove yourself. Ask another super admin.");

    const target = await tx.user.findUnique({ where: { id: input.targetId } });
    if (!target || target.platformRole !== "PLATFORM_ADMIN") throw new StaffError("NOT_FOUND", "That person isn't staff");
    if (target.isSuperAdmin && (await activeSuperAdminCountExcluding(tx, target.id)) === 0) {
      throw new StaffError("LAST_SUPER_ADMIN", "There must always be at least one other super admin");
    }

    await tx.user.update({ where: { id: target.id }, data: { platformRole: "MERCHANT", isSuperAdmin: false } });
    await tx.auditLog.create({
      data: { userId: actor.id, action: "staff.removed", entity: "user", entityId: target.id, metadata: { email: target.email, level: staffLevelOf(target) } },
    });
  });
}
