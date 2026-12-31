"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BoltIcon,
  CloseIcon,
  LayersIcon,
  LinkPlugIcon,
  MenuIcon,
  QueueIcon,
  ScissorsIcon,
  ShieldIcon,
  UserIcon,
} from "@/components/icons/Icons";
import { Button } from "@/components/ui/Button";
import { AuthModal } from "@/components/layout/AuthModal";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import { getSupabaseBrowserClient } from "@/server/supabase/client";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ size?: number; className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Media Hub",
    shortLabel: "Media",
    icon: LinkPlugIcon,
  },
  {
    href: "/tools",
    label: "Quick Tools",
    shortLabel: "Tools",
    icon: BoltIcon,
  },
  {
    href: "/ai-clipper",
    label: "Auto Clipper",
    shortLabel: "Clipper",
    icon: ScissorsIcon,
  },
  {
    href: "/studio",
    label: "Creative Studio",
    shortLabel: "Studio",
    icon: LayersIcon,
  },
  {
    href: "/library",
    label: "History",
    shortLabel: "History",
    icon: QueueIcon,
  },
];

const AUTH_ROUTES = new Set([
  "/signup",
  "/login",
  "/forgot-password",
  "/reset-password",
]);

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;

    client.auth.getUser().then(({ data }) => {
      setUserEmail(data.user?.email ?? null);
    });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((_event, session) => {
      setUserEmail(session?.user?.email ?? null);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!userEmail) {
      setIsAdmin(false);
      return;
    }

    let cancelled = false;
    fetch("/api/admin/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : { isAdmin: false }))
      .then((data: { isAdmin?: boolean }) => {
        if (!cancelled) setIsAdmin(Boolean(data.isAdmin));
      })
      .catch(() => {
        if (!cancelled) setIsAdmin(false);
      });

    return () => {
      cancelled = true;
    };
  }, [userEmail]);

  const visibleNavItems: NavItem[] = isAdmin
    ? [
        ...NAV_ITEMS,
        {
          href: "/admin",
          label: "Admin Analytics",
          shortLabel: "Admin",
          icon: ShieldIcon,
        },
      ]
    : NAV_ITEMS;

  // Auth routes render their own full-viewport split-screen layout
  if (AUTH_ROUTES.has(pathname)) {
    return <>{children}</>;
  }

  return (
    <div className="min-h-dvh flex flex-col lg:flex-row bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Desktop Left Navigation Rail (>= 1024px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 border-r-2 border-[var(--border-color)] bg-[var(--bg-surface)] sticky top-0 h-dvh">
        <div className="p-5 border-b-2 border-[var(--border-color)] flex items-center justify-between gap-2">
          <Link href="/" className="flex items-center gap-2.5 no-underline text-inherit">
            <span className="w-9 h-9 bg-[var(--accent-lime)] border-2 border-[var(--border-color)] shadow-[2px_2px_0_#111111] flex items-center justify-center font-black text-base tracking-tighter">
              OG
            </span>
            <div>
              <div className="font-bold text-lg leading-none tracking-tight font-[var(--font-display)]">
                OMOGRAB
              </div>
              <div className="text-[11px] font-bold text-[var(--ink-secondary)] mt-0.5 tabular-nums-mono">
                CHRISBUILDS
              </div>
            </div>
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 p-3 flex flex-col gap-1.5 overflow-y-auto"
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);

            return (
              <Link
                key={item.href}
                href={item.href}
                className={[
                  "flex items-center gap-3 px-3.5 py-2.5 text-sm font-bold border-2 rounded-[4px] no-underline transition-[background-color,transform] duration-[120ms] ease-[var(--ease-out)]",
                  active
                    ? "bg-[var(--accent-lime)] text-[var(--ink-primary)] border-[var(--border-color)] shadow-[2px_2px_0_#111111]"
                    : "bg-transparent text-[var(--ink-primary)] border-transparent hover:bg-[var(--bg-subtle)] hover:border-[var(--border-color)]",
                ].join(" ")}
              >
                <Icon size={18} className="shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t-2 border-[var(--border-color)] bg-[var(--bg-subtle)] space-y-2">
          <PwaInstallButton />
          {userEmail ? (
            <Button
              variant="secondary"
              size="sm"
              fullWidth
              onClick={() => setAuthOpen(true)}
            >
              <UserIcon size={15} />
              <span className="truncate">{userEmail}</span>
            </Button>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <Link
                href="/login"
                className="brutal-btn bg-[var(--bg-surface)] text-[var(--ink-primary)] no-underline text-xs min-h-[36px] px-2.5 py-1.5"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="brutal-btn bg-[var(--accent-lime)] text-[var(--ink-primary)] no-underline text-xs min-h-[36px] px-2.5 py-1.5"
              >
                Sign Up
              </Link>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile & Tablet Top Header (< 1024px) */}
      <header className="lg:hidden sticky top-0 z-40 h-14 px-3 sm:px-5 bg-[var(--bg-surface)] border-b-2 border-[var(--border-color)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open navigation menu"
            className="hidden sm:inline-flex lg:hidden items-center justify-center w-9 h-9 border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] rounded-[4px] cursor-pointer"
          >
            <MenuIcon size={18} />
          </button>
          <Link href="/" className="flex items-center gap-2 no-underline text-inherit">
            <span className="w-8 h-8 bg-[var(--accent-lime)] border-2 border-[var(--border-color)] shadow-[2px_2px_0_#111111] flex items-center justify-center font-black text-sm">
              OG
            </span>
            <span className="font-bold text-base tracking-tight font-[var(--font-display)]">
              OMOGRAB
            </span>
          </Link>
        </div>

        <div className="flex items-center gap-2">
          <PwaInstallButton compact />
          {userEmail ? (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAuthOpen(true)}
              aria-label="Account"
            >
              <UserIcon size={15} />
              <span className="hidden sm:inline">Account</span>
            </Button>
          ) : (
            <>
              <Link
                href="/login"
                className="brutal-btn bg-[var(--bg-surface)] text-[var(--ink-primary)] no-underline text-xs min-h-[34px] px-2.5 py-1"
              >
                Sign In
              </Link>
              <Link
                href="/signup"
                className="brutal-btn bg-[var(--accent-lime)] text-[var(--ink-primary)] no-underline text-xs min-h-[34px] px-2.5 py-1"
              >
                Sign Up
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Tablet Slide-Over Drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex bg-black/50"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="w-72 max-w-[85vw] bg-[var(--bg-surface)] border-r-2 border-[var(--border-color)] h-full flex flex-col p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b-2 border-[var(--border-color)]">
              <span className="font-bold text-base">OMOGRAB</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close menu"
                className="p-1.5 border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] cursor-pointer"
              >
                <CloseIcon size={16} />
              </button>
            </div>
            <nav className="mt-3 flex flex-col gap-1.5">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname.startsWith(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setDrawerOpen(false)}
                    className={[
                      "flex items-center gap-3 px-3.5 py-2.5 text-sm font-bold border-2 rounded-[4px] no-underline",
                      active
                        ? "bg-[var(--accent-lime)] border-[var(--border-color)] shadow-[2px_2px_0_#111111]"
                        : "border-transparent hover:bg-[var(--bg-subtle)]",
                    ].join(" ")}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-20 sm:pb-8 lg:pb-10">
        <div className="max-w-[1360px] mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-6 lg:py-8">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar (< 640px) */}
      <nav
        aria-label="Mobile navigation"
        className={[
          "sm:hidden fixed bottom-0 inset-x-0 z-40 bg-[var(--bg-surface)] border-t-2 border-[var(--border-color)] grid",
          isAdmin ? "grid-cols-6" : "grid-cols-5",
        ].join(" ")}
      >
        {visibleNavItems.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              className={[
                "flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-bold no-underline min-h-[56px]",
                active
                  ? "bg-[var(--accent-lime)] text-[var(--ink-primary)]"
                  : "text-[var(--ink-secondary)]",
              ].join(" ")}
            >
              <Icon size={18} />
              <span>{item.shortLabel}</span>
            </Link>
          );
        })}
      </nav>

      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        userEmail={userEmail}
        onAuthChange={setUserEmail}
      />
    </div>
  );
}
