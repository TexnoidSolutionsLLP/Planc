import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["error", "warn"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

export * from "@prisma/client";
export { getTenantDb } from "./tenant";
export { validateDiscountCode, recordDiscountUsage } from "./discounts";
export type { DiscountApplication, DiscountValidationResult } from "./discounts";
export { writeAuditLog } from "./audit";
export { encryptSecret, decryptSecret } from "./crypto";
export {
  ACCESS_SCOPES,
  ACCESS_DURATIONS_HOURS,
  MAX_ACCESS_DURATION_HOURS,
  AccessError,
  assertStaffAccess,
  cancelAccessRequest,
  decideAccessRequest,
  displayStatus,
  findActiveGrant,
  getStaffAccessState,
  isGrantActive,
  isStoreOwner,
  requestAccess,
  revokeAccess,
  scopeSupports,
  storesWithActiveGrant,
} from "./access";
export type { AccessLevel, AccessState, DisplayStatus } from "./access";
export {
  StaffError,
  addStaff,
  isActiveStaff,
  isActiveSuperAdmin,
  listStaff,
  normalizeStaffEmail,
  removeStaff,
  setStaffLevel,
  staffLevelOf,
} from "./staff";
export type { StaffLevel } from "./staff";
