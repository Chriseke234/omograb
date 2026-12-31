"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import {
  ArrowRightIcon,
  CheckIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  MailIcon,
  UserIcon,
} from "@/components/icons/Icons";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/server/supabase/client";

function evaluatePasswordStrength(password: string): {
  score: number;
  label: string;
  barColor: string;
} {
  if (!password) {
    return { score: 0, label: "", barColor: "bg-[var(--bg-subtle)]" };
  }
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 10) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/[0-9]/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) {
    return { score: 1, label: "Weak", barColor: "bg-[var(--accent-vermilion)]" };
  }
  if (score === 2) {
    return { score: 2, label: "Fair", barColor: "bg-[#FFB800]" };
  }
  if (score === 3) {
    return { score: 3, label: "Good", barColor: "bg-[var(--accent-cobalt)]" };
  }
  return { score: 4, label: "Strong", barColor: "bg-[#16A34A]" };
}

export default function SignupPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmationSent, setConfirmationSent] = useState(false);

  const configured = isSupabaseConfigured();
  const strength = useMemo(() => evaluatePasswordStrength(password), [password]);
  const passwordsMatch =
    confirmPassword.length > 0 && password === confirmPassword;
  const passwordsMismatch =
    confirmPassword.length > 0 && password !== confirmPassword;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (fullName.trim().length < 2) {
      setError("Please enter your full name.");
      return;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Account signup is currently unavailable on this deployment.");
      return;
    }

    setBusy(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=/`;
      const { data, error: signUpErr } = await client.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: redirectTo,
          data: {
            full_name: fullName.trim(),
            display_name: fullName.trim(),
          },
        },
      });

      if (signUpErr) throw signUpErr;

      // If email confirmation is disabled in Supabase, session is active immediately
      if (data.session) {
        pushToast("Welcome to OMOGRAB!", "success");
        router.push("/");
        router.refresh();
        return;
      }

      setConfirmationSent(true);
      pushToast("Confirmation link sent to your email", "success");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not create your account."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthSplitShell
      badgeText="Create Account"
      title="Join OMOGRAB"
      subtitle="Create your free account to sync studio projects and download history."
      visualImageUrl="https://images.unsplash.com/photo-1492691527719-9d1e07e534b4?auto=format&fit=crop&w=1400&q=85"
      visualCaption="Cinema-grade tools · Built for fast mobile & desktop workflows"
    >
      {!configured ? (
        <div className="brutal-well p-4 space-y-3 text-sm text-[var(--ink-secondary)]">
          <p className="font-semibold text-[var(--ink-primary)]">
            Supabase authentication is not configured yet.
          </p>
          <p>
            You can still use Media Hub, Quick Tools, and Creative Studio immediately without an account.
          </p>
          <Link
            href="/"
            className="brutal-btn bg-[var(--accent-lime)] text-[var(--ink-primary)] no-underline text-xs inline-flex"
          >
            <span>Go to Media Hub</span>
            <ArrowRightIcon size={15} />
          </Link>
        </div>
      ) : confirmationSent ? (
        <div className="space-y-5">
          <div className="brutal-well p-4 space-y-2.5 bg-[var(--bg-subtle)]">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#16A34A]">
              <CheckIcon size={17} />
              <span>Check your inbox</span>
            </div>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              We sent a verification link to{" "}
              <strong className="text-[var(--ink-primary)] break-all">
                {email}
              </strong>
              . Click the link in your email to activate your account and sign in automatically.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <Link
              href="/login"
              className="brutal-btn bg-[var(--accent-lime)] text-[var(--ink-primary)] no-underline text-sm flex-1"
            >
              <span>Go to Sign In</span>
              <ArrowRightIcon size={15} />
            </Link>
            <Button
              variant="secondary"
              onClick={() => {
                setConfirmationSent(false);
                setError(null);
              }}
            >
              Use Different Email
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          {/* Full Name */}
          <div className="space-y-1.5">
            <label
              htmlFor="signup-name"
              className="block text-xs font-bold uppercase tracking-wide"
            >
              Full Name
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] pointer-events-none">
                <UserIcon size={16} />
              </span>
              <input
                id="signup-name"
                type="text"
                autoComplete="name"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Chris Okafor"
                className="w-full min-h-[44px] pl-10 pr-3.5 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm font-medium"
              />
            </div>
          </div>

          {/* Email */}
          <div className="space-y-1.5">
            <label
              htmlFor="signup-email"
              className="block text-xs font-bold uppercase tracking-wide"
            >
              Email Address
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] pointer-events-none">
                <MailIcon size={16} />
              </span>
              <input
                id="signup-email"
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

          {/* Password + Strength Meter */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="signup-password"
                className="block text-xs font-bold uppercase tracking-wide"
              >
                Password
              </label>
              {strength.label && (
                <span className="text-[11px] font-bold tabular-nums-mono text-[var(--ink-secondary)]">
                  Strength: {strength.label}
                </span>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] pointer-events-none">
                <LockIcon size={16} />
              </span>
              <input
                id="signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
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

            {/* 4-segment strength bar */}
            <div className="grid grid-cols-4 gap-1.5 pt-0.5" aria-hidden="true">
              {[1, 2, 3, 4].map((level) => (
                <div
                  key={level}
                  className={[
                    "h-1.5 border border-[var(--border-color)] transition-colors",
                    strength.score >= level
                      ? strength.barColor
                      : "bg-[var(--bg-subtle)]",
                  ].join(" ")}
                />
              ))}
            </div>
          </div>

          {/* Confirm Password */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="signup-confirm-password"
                className="block text-xs font-bold uppercase tracking-wide"
              >
                Confirm Password
              </label>
              {passwordsMatch && (
                <span className="text-[11px] font-bold text-[#16A34A]">
                  Passwords match
                </span>
              )}
              {passwordsMismatch && (
                <span className="text-[11px] font-bold text-[#a81810]">
                  Does not match
                </span>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] pointer-events-none">
                <LockIcon size={16} />
              </span>
              <input
                id="signup-confirm-password"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your password"
                className="w-full min-h-[44px] pl-10 pr-11 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm font-medium"
              />
              <button
                type="button"
                onClick={() => setShowConfirm((prev) => !prev)}
                aria-label={
                  showConfirm ? "Hide confirm password" : "Show confirm password"
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
              >
                {showConfirm ? <EyeOffIcon size={16} /> : <EyeIcon size={16} />}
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
            <span>{busy ? "Creating Account..." : "Create Account"}</span>
            {!busy && <ArrowRightIcon size={17} />}
          </Button>

          <p className="text-center text-xs sm:text-sm text-[var(--ink-secondary)] pt-1">
            Already have an account?{" "}
            <Link
              href="/login"
              className="font-bold text-[var(--ink-primary)] underline underline-offset-2"
            >
              Sign In
            </Link>
          </p>
        </form>
      )}
    </AuthSplitShell>
  );
}
