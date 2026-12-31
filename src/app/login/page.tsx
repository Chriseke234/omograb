"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import {
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
} from "@/components/icons/Icons";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/server/supabase/client";

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { pushToast } = useToast();

  const urlError = searchParams.get("error");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(urlError);

  const configured = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Account sign-in is currently unavailable on this deployment.");
      return;
    }

    setBusy(true);
    try {
      const { error: signInErr } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInErr) throw signInErr;

      pushToast("Signed in successfully", "success");
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Invalid email or password."
      );
    } finally {
      setBusy(false);
    }
  }

  if (!configured) {
    return (
      <div className="brutal-well p-4 space-y-3 text-sm text-[var(--ink-secondary)]">
        <p className="font-semibold text-[var(--ink-primary)]">
          Supabase authentication is not configured yet.
        </p>
        <p>
          All media tools work immediately without signing in.
        </p>
        <Link
          href="/"
          className="brutal-btn bg-[var(--accent-lime)] text-[var(--ink-primary)] no-underline text-xs inline-flex"
        >
          <span>Go to Media Hub</span>
          <ArrowRightIcon size={15} />
        </Link>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label
          htmlFor="login-email"
          className="block text-xs font-bold uppercase tracking-wide"
        >
          Email Address
        </label>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] pointer-events-none">
            <MailIcon size={16} />
          </span>
          <input
            id="login-email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="w-full min-h-[44px] pl-10 pr-3.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm font-medium"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="login-password"
            className="block text-xs font-bold uppercase tracking-wide"
          >
            Password
          </label>
          <Link
            href="/forgot-password"
            className="text-xs font-bold text-[var(--accent-cobalt)] hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <div className="relative">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] pointer-events-none">
            <LockIcon size={16} />
          </span>
          <input
            id="login-password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            minLength={6}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Enter your password"
            className="w-full min-h-[44px] pl-10 pr-11 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm font-medium"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
          >
            {showPassword ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 bg-[var(--accent-vermilion-tint)] border-2 border-[var(--accent-vermilion)] text-xs font-semibold text-[#a81810]"
        >
          {error}
        </div>
      )}

      <Button
        type="submit"
        variant="primary"
        size="lg"
        fullWidth
        disabled={busy}
      >
        <span>{busy ? "Signing In..." : "Sign In"}</span>
        {!busy && <ArrowRightIcon size={17} />}
      </Button>

      <p className="text-center text-xs sm:text-sm text-[var(--ink-secondary)] pt-1">
        New to OMOGRAB?{" "}
        <Link
          href="/signup"
          className="font-bold text-[var(--ink-primary)] underline underline-offset-2"
        >
          Create an account
        </Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <AuthSplitShell
      badgeText="Sign In"
      title="Welcome back"
      subtitle="Sign in to access your saved studio projects and media history."
      visualImageUrl="https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=1400&q=85"
    >
      <Suspense
        fallback={
          <div className="py-6 text-center text-xs font-bold text-[var(--ink-secondary)]">
            Loading sign-in form...
          </div>
        }
      >
        <LoginFormContent />
      </Suspense>
    </AuthSplitShell>
  );
}
