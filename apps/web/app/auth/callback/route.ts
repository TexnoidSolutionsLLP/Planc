import { NextResponse, type NextRequest } from "next/server";
import { completeEmailLink, getCurrentUser, safeRedirectPath, signOut } from "@sellly/auth";
import { appOrigin } from "@/lib/app-url";

/**
 * Landing point for Supabase links back into the merchant app: sign-up
 * confirmation, password reset, and "Continue with Google". A signed-in session
 * is only kept for an active merchant: staff accounts (they use the admin app)
 * and suspended accounts are signed out again here.
 */
export async function GET(request: NextRequest) {
  const origin = appOrigin();
  const params = request.nextUrl.searchParams;

  // The person cancelled on Google's screen, or Google/Supabase reported a problem.
  if (params.get("error")) return NextResponse.redirect(`${origin}/login?error=google`);

  const next = safeRedirectPath(params.get("next"), "/");
  if (!(await completeEmailLink("web", params))) return NextResponse.redirect(`${origin}/login?error=link`);

  const user = await getCurrentUser("web");
  if (!user) {
    await signOut("web");
    return NextResponse.redirect(`${origin}/login?error=google`);
  }
  if (user.platformRole !== "MERCHANT" || user.status !== "ACTIVE") {
    await signOut("web");
    return NextResponse.redirect(`${origin}/login?error=${user.platformRole !== "MERCHANT" ? "staff" : "suspended"}`);
  }
  return NextResponse.redirect(`${origin}${next}`);
}
