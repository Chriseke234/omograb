"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeftIcon,
  CheckIcon,
  ShieldIcon,
} from "@/components/icons/Icons";

interface AuthSplitShellProps {
  title: string;
  subtitle: string;
  badgeText: string;
  visualImageUrl?: string;
  visualCaption?: string;
  children: React.ReactNode;
}

const DEFAULT_UNSPLASH_HERO =
  "https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=1400&q=85";

const HIGHLIGHTS = [
  "Download 480p, 720p, and 1080p social videos directly to your device",
  "Save Creative Studio projects and timelines to your Supabase account",
  "Access export history and quick media tools across phone and desktop",
];

/**
 * Shared responsive split-screen layout for /signup, /login, /forgot-password, and /reset-password.
 * Keeps all auth pages visually cohesive without duplicating layout code.
 */
export function AuthSplitShell({
  title,
  subtitle,
  badgeText,
  visualImageUrl = DEFAULT_UNSPLASH_HERO,
  visualCaption = "OMOGRAB Studio · Media Hub, Timeline Editor & Fast Downloads",
  children,
}: AuthSplitShellProps) {
  return (
    <div className="min-h-dvh bg-[var(--bg-canvas)] text-[var(--ink-primary)] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Visual Showcase Panel (Desktop & Tablet wide) */}
      <aside className="hidden lg:flex lg:col-span-5 xl:col-span-6 relative flex-col justify-between p-8 xl:p-12 border-r-2 border-[var(--border-color)] bg-[#111111] text-[var(--ink-inverse)] overflow-hidden">
        <img
          src={visualImageUrl}
          alt="OMOGRAB creative production workspace"
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#111111] via-[#111111]/75 to-[#111111]/55"
        />

        {/* Top Brand Bar */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 no-underline text-[var(--ink-inverse)]"
          >
            <span className="w-10 h-10 bg-[var(--accent-lime)] text-[var(--ink-primary)] border-2 border-[var(--border-color)] shadow-[3px_3px_0_#000000] flex items-center justify-center font-black text-base tracking-tighter">
              OG
            </span>
            <div>
              <div className="font-bold text-xl leading-none tracking-tight font-[var(--font-display)]">
                OMOGRAB
              </div>
              <div className="text-[11px] font-bold text-[#c7c2b6] mt-0.5 tabular-nums-mono">
                CHRISBUILDS
              </div>
            </div>
          </Link>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold uppercase tracking-wide bg-[var(--accent-lime)] text-[var(--ink-primary)] border-2 border-[var(--border-color)] rounded-[3px]">
            <ShieldIcon size={13} />
            <span>{badgeText}</span>
          </span>
        </div>

        {/* Center Editorial Copy */}
        <div className="relative z-10 space-y-6 my-auto py-10 max-w-lg">
          <h2 className="text-3xl xl:text-4xl font-bold leading-tight tracking-tight font-[var(--font-display)]">
            Fetch, edit, and ship media from one crisp workspace.
          </h2>

          <ul className="space-y-3.5 text-sm text-[#e7e2d7]">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-3">
                <span className="mt-0.5 w-5 h-5 shrink-0 bg-[var(--accent-lime)] text-[var(--ink-primary)] border-2 border-[#111111] flex items-center justify-center">
                  <CheckIcon size={13} />
                </span>
                <span className="leading-snug font-medium">{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Bottom Caption */}
        <div className="relative z-10 pt-5 border-t border-white/20 flex items-center justify-between gap-4 text-xs text-[#c7c2b6] font-medium">
          <span>{visualCaption}</span>
          <span className="tabular-nums-mono uppercase">Supabase Auth</span>
        </div>
      </aside>

      {/* Right Form Panel */}
      <div className="lg:col-span-7 xl:col-span-6 flex flex-col justify-between p-4 sm:p-8 lg:p-12">
        {/* Top Mobile/Desktop Back Link */}
        <div className="flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--ink-primary)] no-underline hover:underline"
          >
            <ArrowLeftIcon size={16} />
            <span>Back to Media Hub</span>
          </Link>

          <Link
            href="/"
            className="lg:hidden inline-flex items-center gap-2 no-underline text-[var(--ink-primary)]"
          >
            <span className="w-8 h-8 bg-[var(--accent-lime)] border-2 border-[var(--border-color)] shadow-[2px_2px_0_#111111] flex items-center justify-center font-black text-xs">
              OG
            </span>
            <span className="font-bold text-sm font-[var(--font-display)]">
              OMOGRAB
            </span>
          </Link>
        </div>

        {/* Centered Form Card */}
        <div className="w-full max-w-[460px] mx-auto my-8 sm:my-10">
          <div className="brutal-panel p-5 sm:p-7 space-y-6">
            <div className="space-y-1.5 pb-4 border-b-2 border-[var(--border-color)]">
              <div className="lg:hidden inline-flex items-center gap-1.5 px-2 py-0.5 mb-1 text-[11px] font-bold uppercase tracking-wide bg-[var(--accent-lime)] border-2 border-[var(--border-color)] rounded-[3px]">
                <ShieldIcon size={12} />
                <span>{badgeText}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
                {title}
              </h1>
              <p className="text-sm text-[var(--ink-secondary)]">{subtitle}</p>
            </div>

            {children}
          </div>
        </div>

        {/* Footer */}
        <div className="text-center text-xs text-[var(--ink-secondary)]">
          Protected with Supabase Auth · OMOGRAB by ChrisBuilds
        </div>
      </div>
    </div>
  );
}
