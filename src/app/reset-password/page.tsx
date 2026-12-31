"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AuthSplitShell } from "@/components/auth/AuthSplitShell";
import {
  ArrowRightIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
} from "@/components/icons/Icons";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/server/supabase/client";

export default function ResetPasswordPage() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const configured = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (password.length < 6) {
      setError("New password must be at least 6 characters.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Authentication service is unavailable.");
      return;
    }

    setBusy(true);
    try {
      const { error: updateErr } = await client.auth.updateUser({
        password,
      });
      if (updateErr) throw updateErr;

      pushToast("Password updated successfully", "success");
      router.push("/");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not update password. Your reset link may have expired."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthSplitShell
      badgeText="New Password"
      title="Choose a new password"
      subtitle="Set a strong password for your OMOGRAB account."
      visualImageUrl="https://images.unsplash.com/photo-1535016120720-40c646be5580?auto=format&fit=crop&w=1400&q=85"
    >
      {!configured ? (
        <div className="brutal-well p-4 text-sm text-[var(--ink-secondary)]">
          Supabase authentication is not configured on this deployment yet.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="reset-password"
              className="block text-xs font-bold uppercase tracking-wide"
            >
              New Password
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] pointer-events-none">
                <LockIcon size={16} />
              </span>
              <input
                id="reset-password"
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
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="reset-confirm"
              className="block text-xs font-bold uppercase tracking-wide"
            >
              Confirm New Password
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-secondary)] pointer-events-none">
                <LockIcon size={16} />
              </span>
              <input
                id="reset-confirm"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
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
            <span>{busy ? "Updating..." : "Update Password"}</span>
            {!busy && <ArrowRightIcon size={17} />}
          </Button>

          <p className="text-center text-xs sm:text-sm text-[var(--ink-secondary)] pt-1">
            Need a new link?{" "}
            <Link
              href="/forgot-password"
              className="font-bold text-[var(--ink-primary)] underline underline-offset-2"
            >
              Request Password Reset
            </Link>
          </p>
        </form>
      )}
    </AuthSplitShell>
  );
}
