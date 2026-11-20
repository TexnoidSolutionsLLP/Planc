import { LoginForm } from "./login-form";

const NOTICES: Record<string, string> = {
  denied: "That Google account isn't on the Sellly staff list. Sign in with the exact address a super admin added, or ask them to add you.",
  google: "Google sign-in didn't finish. Please try again.",
};

export default function LoginPage({ searchParams }: { searchParams: { error?: string } }) {
  return <LoginForm notice={searchParams.error ? NOTICES[searchParams.error] : undefined} />;
}
