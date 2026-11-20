import { NextResponse, type NextRequest } from "next/server";
import { completeOAuthSignIn, createSupabaseServerClient, getCurrentUser, signOut } from "@sellly/auth";
import { isActiveStaff, writeAuditLog } from "@sellly/database";
import { checkRateLimit } from "@sellly/rate-limit";
import { adminOrigin } from "@/lib/app-url";

/**
 * Where Google sends staff back to. A valid Google login is not enough: the
 * signed-in address must be on the staff list and active. Anyone else is
 * signed out again here, and the attempt is logged.
 */
export async function GET(request: NextRequest) {
  const origin = adminOrigin();
  const params = request.nextUrl.searchParams;

  if (params.get("error")) return NextResponse.redirect(`${origin}/login?error=google`);
  if (!(await completeOAuthSignIn("admin", params))) return NextResponse.redirect(`${origin}/login?error=google`);

  const user = await getCurrentUser("admin");
  if (!user || !isActiveStaff(user)) {
    const attempted = (await createSupabaseServerClient("admin").auth.getUser()).data.user?.email?.toLowerCase();
    await signOut("admin");
    // Capped per IP so a stranger can't fill the audit history by retrying.
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (checkRateLimit(`admin-denied-log:${ip}`, 10, 15 * 60 * 1000).allowed) {
      await writeAuditLog({
        userId: user?.id,
        action: "staff.sign_in_denied",
        entity: "user",
        entityId: user?.id,
        metadata: { email: attempted ?? null, reason: user ? "not active staff" : "not on the staff list" },
      });
    }
    return NextResponse.redirect(`${origin}/login?error=denied`);
  }
  return NextResponse.redirect(`${origin}/`);
}
