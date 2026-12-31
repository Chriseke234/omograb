"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CloseIcon } from "@/components/icons/Icons";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/components/ui/ToastProvider";
import {
  getSupabaseBrowserClient,
  isSupabaseConfigured,
} from "@/server/supabase/client";

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  userEmail: string | null;
  onAuthChange: (email: string | null) => void;
}

export function AuthModal({
  open,
  onClose,
  userEmail,
  onAuthChange,
}: AuthModalProps) {
  const { pushToast } = useToast();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const configured = isSupabaseConfigured();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const client = getSupabaseBrowserClient();
    if (!client) {
      setError("Account sign-in is currently unavailable.");
      return;
    }

    setBusy(true);
    try {
      if (mode === "signin") {
        const { data, error: signInErr } =
          await client.auth.signInWithPassword({
            email,
            password,
          });
        if (signInErr) throw signInErr;
        onAuthChange(data.user?.email ?? null);
        pushToast("Signed in", "success");
        onClose();
      } else {
        const redirectTo = `${window.location.origin}/auth/callback?next=/`;
        const { data, error: signUpErr } = await client.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: redirectTo,
          },
        });
        if (signUpErr) throw signUpErr;
        onAuthChange(data.user?.email ?? null);
        pushToast("Account created. Check your inbox to confirm.", "success");
        onClose();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    setBusy(true);
    await client.auth.signOut();
    onAuthChange(null);
    setBusy(false);
    pushToast("Signed out", "info");
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Account"
    >
      <div className="brutal-panel animate-enter w-full max-w-md p-6">
        <div className="flex items-start justify-between gap-4 pb-4 border-b-2 border-[var(--border-color)]">
          <div>
            <h2 className="text-xl font-bold">Account</h2>
            <p className="mt-1 text-sm text-[var(--ink-secondary)]">
              Save your studio projects and export history across devices.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] cursor-pointer"
          >
            <CloseIcon size={16} />
          </button>
        </div>

        {!configured ? (
          <div className="mt-4 brutal-well p-4 text-sm text-[var(--ink-secondary)]">
            Account sync is not enabled on this deployment yet. All media tools work immediately without an account.
          </div>
        ) : userEmail ? (
          <div className="mt-5 space-y-4">
            <div className="brutal-well p-4">
              <div className="text-xs font-bold text-[var(--ink-secondary)]">
                Signed in as
              </div>
              <div className="mt-1 font-bold text-sm tabular-nums-mono break-all">
                {userEmail}
              </div>
            </div>
            <Button
              variant="danger"
              fullWidth
              disabled={busy}
              onClick={handleSignOut}
            >
              Sign Out
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant={mode === "signin" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setMode("signin")}
              >
                Sign In
              </Button>
              <Button
                variant={mode === "signup" ? "primary" : "secondary"}
                size="sm"
                onClick={() => setMode("signup")}
              >
                Create Account
              </Button>
            </div>

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-bold mb-1.5"
              >
                Email
              </label>
              <input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full min-h-[42px] px-3 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-bold mb-1.5"
              >
                Password
              </label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full min-h-[42px] px-3 bg-[var(--bg-surface)] border-2 border-[var(--border-color)] rounded-[4px] text-sm"
              />
            </div>

            {error && (
              <div className="p-3 bg-[var(--accent-vermilion-tint)] border-2 border-[var(--accent-vermilion)] text-xs font-semibold text-[#a81810]">
                {error}
              </div>
            )}

            <Button type="submit" variant="primary" fullWidth disabled={busy}>
              {busy
                ? "Please wait..."
                : mode === "signin"
                  ? "Sign In"
                  : "Create Account"}
            </Button>

            <div className="flex items-center justify-between text-xs pt-1">
              <Link
                href="/forgot-password"
                onClick={onClose}
                className="font-bold text-[var(--accent-cobalt)] hover:underline"
              >
                Forgot password?
              </Link>
              <Link
                href={mode === "signin" ? "/signup" : "/login"}
                onClick={onClose}
                className="font-bold text-[var(--ink-primary)] underline"
              >
                {mode === "signin" ? "Full Sign Up Page" : "Full Sign In Page"}
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
