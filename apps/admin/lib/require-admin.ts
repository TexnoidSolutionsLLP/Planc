import { redirect } from "next/navigation";
import { getCurrentUser } from "@sellly/auth";
import { isActiveStaff, isActiveSuperAdmin } from "@sellly/database";

/**
 * Every admin page and server action starts here. Being staff only unlocks
 * platform-level pages; a store's protected data additionally needs an
 * owner-approved grant (see lib/staff-access.ts).
 */
export async function requireAdmin() {
  const user = await getCurrentUser("admin");
  if (!user) redirect("/login");
  if (!isActiveStaff(user)) redirect("/login?error=denied");
  return user;
}

/** Managing the staff list is for super admins only; ordinary staff are sent home. */
export async function requireSuperAdmin() {
  const user = await requireAdmin();
  if (!isActiveSuperAdmin(user)) redirect("/");
  return user;
}
