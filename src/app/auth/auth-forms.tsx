"use client";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { Notice } from "@/components/ui/page";
import { authClient } from "@/lib/auth/client";

const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password do not match an account.",
  USER_ALREADY_EXISTS: "An account with this email already exists. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "An account with this email already exists. Sign in instead.",
  PASSWORD_TOO_SHORT: "Use a password of at least 8 characters.",
  INVALID_OTP: "That code is wrong. Check the newest email.",
  OTP_EXPIRED: "That code has expired. Ask for a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong codes. Ask for a new one.",
};

type AuthResult = { error?: { code?: string; status?: number } | null };

function useSubmit() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function submit(call: () => Promise<AuthResult>, onSuccess: () => void) {
    setPending(true);
    setError(null);
    let failure: string | null = null;
    try {
      const { error } = await call();
      if (error?.status === 429) failure = "Too many attempts. Wait a minute, then try again.";
      else if (error) failure = MESSAGES[error.code ?? ""] ?? "That did not work. Check the details and try again.";
    } catch {
      failure = "Could not reach the server. Check your connection and try again.";
    }
    setPending(false);
    if (failure) setError(failure);
    else onSuccess();
  }
  return { pending, error, submit };
}

const value = (form: HTMLFormElement, name: string) => String(new FormData(form).get(name) ?? "");
// A full load, so pages rendered while signed out are not reused.
const go = (path: string) => () => window.location.assign(path);

export function SignInForm() {
  const { pending, error, submit } = useSubmit();
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        void submit(() => authClient.signIn.email({ email: value(form, "email"), password: value(form, "password") }), go("/dashboard"));
      }}
    >
      <h1 className="font-title text-2xl font-semibold">Sign in</h1>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
      <p className="flex flex-wrap justify-between gap-2 text-sm">
        <Link className="py-2 font-semibold text-accent-strong underline" href="/auth/sign-up">
          Create an account
        </Link>
        <Link className="py-2 text-accent-strong underline" href="/auth/reset-password">
          Forgot password
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const { pending, error, submit } = useSubmit();
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        void submit(
          () => authClient.signUp.email({ name: value(form, "name"), email: value(form, "email"), password: value(form, "password") }),
          go("/onboarding"),
        );
      }}
    >
      <h1 className="font-title text-2xl font-semibold">Create your account</h1>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Full name">
        <Input name="name" autoComplete="name" maxLength={120} required />
      </Field>
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Password" hint="At least 8 characters.">
        <Input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <p className="text-sm">
        Already have an account?{" "}
        <Link className="font-semibold text-accent-strong underline" href="/auth/sign-in">
          Sign in
        </Link>
      </p>
    </form>
  );
}

export function ResetPasswordForm() {
  const { pending, error, submit } = useSubmit();
  const [email, setEmail] = useState<string | null>(null);
  if (email === null) {
    return (
      <form
        key="request"
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          const address = value(e.currentTarget, "email");
          void submit(
            () => authClient.emailOtp.requestPasswordReset({ email: address }),
            () => setEmail(address),
          );
        }}
      >
        <h1 className="font-title text-2xl font-semibold">Reset your password</h1>
        {error && <Notice tone="danger">{error}</Notice>}
        <Field label="Email" hint="We will email you a code.">
          <Input name="email" type="email" autoComplete="email" required />
        </Field>
        <Button type="submit" pending={pending}>
          {pending ? "Sending…" : "Email me a code"}
        </Button>
        <Link className="py-2 text-sm text-accent-strong underline" href="/auth/sign-in">
          Back to sign in
        </Link>
      </form>
    );
  }
  return (
    <form
      key="reset"
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        void submit(
          () => authClient.emailOtp.resetPassword({ email, otp: value(form, "otp").trim(), password: value(form, "password") }),
          go("/auth/sign-in"),
        );
      }}
    >
      <h1 className="font-title text-2xl font-semibold">Enter your code</h1>
      <p className="text-sm text-text-muted">If {email} has an account, a code is on its way. It can take a few minutes, and may land in spam.</p>
      {error && <Notice tone="danger">{error}</Notice>}
      <Field label="Code">
        <Input name="otp" inputMode="numeric" autoComplete="one-time-code" required />
      </Field>
      <Field label="New password" hint="At least 8 characters.">
        <Input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required />
      </Field>
      <Button type="submit" pending={pending}>
        {pending ? "Saving…" : "Save new password"}
      </Button>
      <Button variant="ghost" onClick={() => setEmail(null)}>
        Use another email
      </Button>
    </form>
  );
}
