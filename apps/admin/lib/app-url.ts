import { headers } from "next/headers";

/**
 * This app's public origin, for the Google sign-in return address. ADMIN_URL
 * wins when set (set it in production, e.g. https://admin.zelyfi.com);
 * otherwise it's derived from the request. Supabase only returns users to
 * addresses on its Redirect URLs allow-list, so a spoofed Host header can't
 * send anyone elsewhere.
 */
export function adminOrigin() {
  const configured = process.env.ADMIN_URL?.replace(/\/$/, "");
  if (configured) return configured;
  const h = headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3002";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
