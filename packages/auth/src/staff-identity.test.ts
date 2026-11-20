import { afterEach, describe, expect, it } from "vitest";
import { hasVerifiedGoogleIdentity } from "./staff-identity";
import { superAdminEmail } from "./env";

type AuthLike = Parameters<typeof hasVerifiedGoogleIdentity>[0];

const googleIdentity = (email: string, verified: unknown = true) => ({
  id: "g1",
  user_id: "u1",
  identity_id: "i1",
  provider: "google",
  identity_data: { email, email_verified: verified },
});

const user = (over: Partial<AuthLike>): AuthLike => ({
  email: "boss@gmail.com",
  email_confirmed_at: "2026-01-01T00:00:00Z",
  identities: [googleIdentity("boss@gmail.com")] as AuthLike["identities"],
  ...over,
});

describe("hasVerifiedGoogleIdentity — the only way into the admin app", () => {
  it("accepts a Google account whose email Google verified", () => {
    expect(hasVerifiedGoogleIdentity(user({}))).toBe(true);
  });

  it("is case-insensitive about the address", () => {
    expect(hasVerifiedGoogleIdentity(user({ email: "Boss@Gmail.com" }))).toBe(true);
  });

  it("rejects an email + password account, even with a confirmed email", () => {
    const emailOnly = { ...googleIdentity("boss@gmail.com"), provider: "email" };
    expect(hasVerifiedGoogleIdentity(user({ identities: [emailOnly] as AuthLike["identities"] }))).toBe(false);
  });

  it("rejects a user with no identities", () => {
    expect(hasVerifiedGoogleIdentity(user({ identities: [] }))).toBe(false);
    expect(hasVerifiedGoogleIdentity(user({ identities: undefined }))).toBe(false);
  });

  it("rejects when Google did not verify the email", () => {
    expect(hasVerifiedGoogleIdentity(user({ identities: [googleIdentity("boss@gmail.com", false)] as AuthLike["identities"] }))).toBe(false);
    expect(hasVerifiedGoogleIdentity(user({ identities: [googleIdentity("boss@gmail.com", "true")] as AuthLike["identities"] }))).toBe(false);
  });

  it("rejects when the Google identity is for a different address than the account's", () => {
    expect(hasVerifiedGoogleIdentity(user({ identities: [googleIdentity("someone-else@gmail.com")] as AuthLike["identities"] }))).toBe(false);
  });

  it("rejects an unconfirmed Supabase email", () => {
    expect(hasVerifiedGoogleIdentity(user({ email_confirmed_at: undefined }))).toBe(false);
  });

  it("rejects a user with no email", () => {
    expect(hasVerifiedGoogleIdentity(user({ email: undefined }))).toBe(false);
  });
});

describe("superAdminEmail", () => {
  const original = process.env.SUPER_ADMIN_EMAIL;
  afterEach(() => {
    if (original === undefined) delete process.env.SUPER_ADMIN_EMAIL;
    else process.env.SUPER_ADMIN_EMAIL = original;
  });

  it("is null when unset or not an email, so nobody is bootstrapped by accident", () => {
    delete process.env.SUPER_ADMIN_EMAIL;
    expect(superAdminEmail()).toBeNull();
    process.env.SUPER_ADMIN_EMAIL = "   ";
    expect(superAdminEmail()).toBeNull();
    process.env.SUPER_ADMIN_EMAIL = "not-an-email";
    expect(superAdminEmail()).toBeNull();
  });

  it("is trimmed and lower-cased", () => {
    process.env.SUPER_ADMIN_EMAIL = "  Boss@Gmail.com ";
    expect(superAdminEmail()).toBe("boss@gmail.com");
  });
});
