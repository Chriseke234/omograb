"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import {
  ArrowRightIcon,
  CheckIcon,
  MailIcon,
} from "@/components/icons/Icons";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/server/supabase/client";

export default function ForgotPasswordPage() {
  const { pushToast } = useToast();
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Password recovery is currently unavailable.");
      return;
    }

    setBusy(true);
    try {
      const redirectTo = `${window.location.origin}/auth/callback?next=/reset-password`;
      const { error: resetErr } = await client.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo }
      );
      if (resetErr) throw resetErr;

      setSent(true);
      pushToast("Password reset link sent", "success");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not send password reset email."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthSplitShell
      badgeText="Account Recovery"
      title="Reset your password"
      subtitle="Enter your email address and we will send you a secure reset link."
      visualImageUrl="https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=1400&q=85"
    >
      {!configured ? (
        <div className="brutal-well p-4 text-sm text-[var(--ink-secondary)]">
          Supabase authentication is not configured on this deployment yet.
        </div>
      ) : sent ? (
        <div className="space-y-5">
          <div className="brutal-well p-4 space-y-2">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[#16A34A]">
              <CheckIcon size={17} />
              <span>Reset link sent</span>
            </div>
            <p className="text-sm text-[var(--ink-secondary)] leading-relaxed">
              Check{" "}
              <strong className="text-[var(--ink-primary)] break-all">
                {email}
              </strong>{" "}
              for a password recovery link. Opening it will bring you directly to the password update screen.
            </p>
          </div>
          <Link
            href="/login"
            className="brutal-btn bg-[var(--accent-lime)] text-[var(--ink-primary)] no-underline text-sm w-full"
          >
            <span>Return to Sign In</span>
            <ArrowRightIcon size={15} />
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="forgot-email"
              className="block text-xs font-bold uppercase tracking-wide"
            >
              Email Address
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] pointer-events-none">
                <MailIcon size={16} />
              </span>
              <input
                id="forgot-email"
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
            <span>{busy ? "Sending Link..." : "Send Reset Link"}</span>
            {!busy && <ArrowRightIcon size={17} />}
          </Button>

          <p className="text-center text-xs sm:text-sm text-[var(--ink-secondary)] pt-1">
            Remembered your password?{" "}
            <Link
              href="/login"
              className="font-bold text-[var(--ink-primary)] underline underline-offset-2"
            >
              Back to Sign In
            </Link>
          </p>
        </form>
      )}
    </AuthSplitShell>
  );
}
