"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { StaffError, addStaff, prisma, removeStaff, setStaffLevel, type StaffLevel } from "@sellly/database";
import { requireSuperAdmin } from "@/lib/require-admin";

const RETURN_TO = "/staff";

function back(query: string): never {
  revalidatePath(RETURN_TO);
  redirect(`${RETURN_TO}?${query}`);
}

function fail(err: unknown): never {
  if (err instanceof StaffError) back(`error=${encodeURIComponent(err.message)}`);
  throw err;
}

function levelFrom(formData: FormData): StaffLevel {
  return formData.get("level") === "SUPER_ADMIN" ? "SUPER_ADMIN" : "PLATFORM_ADMIN";
}

export async function addStaffAction(formData: FormData) {
  const actor = await requireSuperAdmin();
  try {
    await addStaff({ actorId: actor.id, email: String(formData.get("email") ?? ""), name: String(formData.get("name") ?? ""), level: levelFrom(formData) });
  } catch (err) {
    fail(err);
  }
  back("done=added");
}

export async function setStaffLevelAction(targetId: string, formData: FormData) {
  const actor = await requireSuperAdmin();
  try {
    await setStaffLevel({ actorId: actor.id, targetId, level: levelFrom(formData) });
  } catch (err) {
    fail(err);
  }
  back("done=level");
}

/** Removing someone also needs their email retyped, like other consequential actions in this app. */
export async function removeStaffAction(targetId: string, formData: FormData) {
  const actor = await requireSuperAdmin();
  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { email: true } });
  if (!target) back("error=That%20person%20isn't%20staff.");
  if (String(formData.get("confirmText") ?? "").trim().toLowerCase() !== target.email.toLowerCase()) {
    back(`error=${encodeURIComponent(`Type "${target.email}" to confirm.`)}`);
  }
  try {
    await removeStaff({ actorId: actor.id, targetId });
  } catch (err) {
    fail(err);
  }
  back("done=removed");
}
