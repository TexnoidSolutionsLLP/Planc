"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useFormState, useFormStatus } from "react-dom";
import { ArrowRight, KeyRound, ShieldCheck, Sparkles, Store } from "lucide-react";
import { Button, ThemeToggle } from "@sellly/ui";
import { signInWithGoogleAction } from "@/lib/actions";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.5l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.5 5.8c4.4-4.1 7.1-10.1 7.1-17.5z" />
      <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.5-5.8c-2.1 1.4-4.9 2.3-8.4 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
    </svg>
  );
}

function GoogleButton() {
  const { pending } = useFormStatus();
  return (
    <Button
      type="submit"
      className="admin-login-submit w-full"
      disabled={pending}
    >
      <GoogleIcon />
      {pending ? "Opening Google…" : "Continue with Google"}
    </Button>
  );
}

export function LoginForm({ notice }: { notice?: string }) {
  const [state, formAction] = useFormState(signInWithGoogleAction, undefined);
  const errorMessage = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (state?.error) errorMessage.current?.focus();
  }, [state?.error]);
  return (
    <div className="admin-login">
      <header className="admin-login-header">
        <Link href="/login" className="admin-brand" aria-label="Sellly admin">
          <span className="admin-brand-mark" aria-hidden="true">
            s<span />
          </span>
          <span>
            Sellly <small>Admin</small>
          </span>
        </Link>
        <ThemeToggle />
      </header>
      <main id="admin-main-content" tabIndex={-1} className="admin-login-grid">
        <section
          className="admin-login-story"
          aria-labelledby="admin-login-story-title"
        >
          <span className="login-workspace-label">
            <Sparkles size={15} aria-hidden="true" /> Your platform, beautifully
            together.
          </span>
          <h2 id="admin-login-story-title">
            Big ideas.
            <br />
            One workspace.
          </h2>
          <p>
            Look after your merchants, follow their progress and keep your
            platform moving.
          </p>
          <div className="login-orbit-scene" aria-hidden="true">
            <div className="promo-art">
              <span className="promo-orbit orbit-one" />
              <span className="promo-orbit orbit-two" />
              <span className="promo-orbit orbit-three" />
              <div className="promo-bag">
                <Store size={49} strokeWidth={1.2} aria-hidden="true" />
                <span>sellly</span>
              </div>
              <span className="promo-spark spark-one">✦</span>
              <span className="promo-spark spark-two">✦</span>
            </div>
          </div>
          <div className="login-access-note">
            <ShieldCheck size={20} aria-hidden="true" />
            <span>
              Thoughtful support.
              <small>Merchant data stays owner-approved.</small>
            </span>
          </div>
        </section>
        <section
          className="admin-login-form-panel"
          aria-labelledby="admin-login-title"
        >
          <span className="login-lock-icon">
            <KeyRound size={23} aria-hidden="true" />
          </span>
          <h1 id="admin-login-title">Welcome back</h1>
          <p>Sign in with the Google account your platform team added.</p>
          <form action={formAction} className="space-y-5">
            {notice && !state?.error && (
              <p role="status" className="login-notice text-warning">
                {notice}
              </p>
            )}
            {state?.error && (
              <p
                ref={errorMessage}
                id="admin-login-error"
                tabIndex={-1}
                role="alert"
                className="login-notice text-error"
              >
                {state.error}
              </p>
            )}
            <GoogleButton />
          </form>
          <div className="login-staff-note">
            <ShieldCheck size={16} aria-hidden="true" />
            <p>
              For Sellly staff only. A super admin adds your Google email;
              any other account is signed out.
            </p>
          </div>
          {process.env.NODE_ENV === "development" && (
            <Link href="/demo" className="login-demo-link">
              Preview with sample data{" "}
              <ArrowRight size={15} aria-hidden="true" />
            </Link>
          )}
        </section>
      </main>
      <footer className="admin-login-footer">
        Sellly · Platform administration
      </footer>
    </div>
  );
}
