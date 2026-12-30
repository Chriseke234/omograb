"use client";

import React from "react";

type ButtonVariant = "primary" | "secondary" | "ink" | "danger" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--accent-lime)] text-[var(--ink-primary)] hover:bg-[var(--accent-lime-hover)]",
  secondary:
    "bg-[var(--bg-surface)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]",
  ink: "bg-[var(--ink-primary)] text-[var(--ink-inverse)] hover:bg-[#262522]",
  danger:
    "bg-[var(--accent-vermilion)] text-white hover:bg-[#e12d23]",
  ghost:
    "bg-transparent border-transparent shadow-none hover:bg-[var(--bg-subtle)]",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[36px] px-3 py-1.5 text-xs",
  md: "min-h-[42px] px-4 py-2 text-sm",
  lg: "min-h-[48px] px-5 py-2.5 text-base",
};

export function Button({
  variant = "secondary",
  size = "md",
  fullWidth = false,
  className = "",
  type = "button",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={[
        "brutal-btn",
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? "w-full" : "",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      {...props}
    >
      {children}
    </button>
  );
}
