"use client";

import React, { useEffect, useState } from "react";
import { CloseIcon, DownloadIcon } from "@/components/icons/Icons";
import { trackClientEvent } from "@/services/analytics";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function isStandaloneMode(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    Boolean(nav.standalone)
  );
}

function isAppleMobileDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}

/**
 * Non-intrusive, device-aware PWA Install button:
 * - On Google Android / Chrome / Edge: triggers the native one-tap install dialog.
 * - On Apple iOS / iPadOS Safari: opens a clean 2-step "Add to Home Screen" sheet on click.
 * - Automatically hides when already running as an installed app.
 */
export function PwaInstallButton({ compact = false }: { compact?: boolean }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(true);
  const [isApple, setIsApple] = useState(false);
  const [showAppleGuide, setShowAppleGuide] = useState(false);
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setInstalled(isStandaloneMode());
    setIsApple(isAppleMobileDevice());

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
      setInstalled(false);
    };

    const handleAppInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
      trackClientEvent({
        eventType: "pwa_install",
        category: "pwa",
        status: "success",
        metadata: { method: "browser_prompt" },
      });
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  if (installed) return null;
  if (!deferredPrompt && !isApple) return null;

  async function handleInstallClick() {
    if (deferredPrompt) {
      setInstalling(true);
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setInstalled(true);
        }
        setDeferredPrompt(null);
      } finally {
        setInstalling(false);
      }
      return;
    }

    if (isApple) {
      setShowAppleGuide(true);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleInstallClick}
        disabled={installing}
        aria-label="Install OMOGRAB app"
        className={[
          "brutal-btn bg-[var(--bg-surface)] hover:bg-[var(--accent-lime)] text-[var(--ink-primary)] text-xs font-bold cursor-pointer",
          compact ? "min-h-[34px] px-2.5 py-1" : "w-full min-h-[38px] px-3 py-1.5",
        ].join(" ")}
      >
        <DownloadIcon size={14} />
        <span>{installing ? "Installing..." : "Install App"}</span>
      </button>

      {showAppleGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/55 flex items-end sm:items-center justify-center p-3 sm:p-4"
          onClick={() => setShowAppleGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install OMOGRAB on Apple device"
        >
          <div
            className="w-full max-w-md brutal-panel p-5 space-y-4 bg-[var(--bg-surface)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b-2 border-[var(--border-color)]">
              <h2 className="text-base font-bold">Install OMOGRAB on iPhone / iPad</h2>
              <button
                type="button"
                onClick={() => setShowAppleGuide(false)}
                aria-label="Close install guide"
                className="p-1.5 border-2 border-[var(--border-color)] bg-[var(--bg-subtle)] cursor-pointer"
              >
                <CloseIcon size={15} />
              </button>
            </div>

            <ol className="space-y-3 text-sm text-[var(--ink-primary)]">
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 shrink-0 bg-[var(--accent-lime)] border-2 border-[var(--border-color)] font-bold text-xs flex items-center justify-center">
                  1
                </span>
                <span>
                  Tap the <strong>Share</strong> icon in Safari&apos;s toolbar (square with upward arrow).
                </span>
              </li>
              <li className="flex items-start gap-3">
                <span className="w-6 h-6 shrink-0 bg-[var(--accent-lime)] border-2 border-[var(--border-color)] font-bold text-xs flex items-center justify-center">
                  2
                </span>
                <span>
                  Scroll down and tap <strong>Add to Home Screen</strong>, then tap <strong>Add</strong>.
                </span>
              </li>
            </ol>

            <p className="text-xs text-[var(--ink-secondary)]">
              OMOGRAB will launch full-screen like a native app with no browser address bar.
            </p>
          </div>
        </div>
      )}
    </>
  );
}
