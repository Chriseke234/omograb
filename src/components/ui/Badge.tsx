import React from "react";

type BadgeTone = "neutral" | "lime" | "cobalt" | "mint" | "amber" | "vermilion";

interface BadgeProps {
  tone?: BadgeTone;
  children: React.ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-[var(--bg-subtle)] text-[var(--ink-primary)]",
  lime: "bg-[var(--accent-lime)] text-[var(--ink-primary)]",
  cobalt: "bg-[var(--accent-cobalt-tint)] text-[#1636b0]",
  mint: "bg-[var(--accent-mint-tint)] text-[#116932]",
  amber: "bg-[var(--accent-amber-tint)] text-[#784f00]",
  vermilion: "bg-[var(--accent-vermilion-tint)] text-[#a81810]",
};

export function Badge({
  tone = "neutral",
  children,
  className = "",
}: BadgeProps) {
  return (
    <span
      className={[
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-bold border-2 border-[var(--border-color)] rounded-[3px] tabular-nums-mono whitespace-nowrap",
        TONE_CLASSES[tone],
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {children}
    </span>
  );
}
