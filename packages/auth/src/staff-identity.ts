import type { User as AuthUser } from "@supabase/supabase-js";

/**
 * True only when Google itself vouches for this email: the Supabase user's
 * email is confirmed AND it has a Google identity for that same address that
 * Google marked verified. A password sign-up with someone else's email never
 * has this, so it can't be turned into staff access.
 */
export function hasVerifiedGoogleIdentity(authUser: Pick<AuthUser, "email" | "email_confirmed_at" | "identities">) {
  const email = authUser.email?.toLowerCase();
  if (!email || !authUser.email_confirmed_at) return false;
  return (authUser.identities ?? []).some((identity) => {
    if (identity.provider !== "google") return false;
    const data = (identity.identity_data ?? {}) as { email?: unknown; email_verified?: unknown };
    return typeof data.email === "string" && data.email.toLowerCase() === email && data.email_verified === true;
  });
}
