"use client";

import React from "react";
import { Loader2 } from "lucide-react";

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "ghost"
  | "danger"
  | "amber"
  | "water"
  | "violet";

export type ButtonSize = "xs" | "sm" | "md" | "lg";

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--color-foret)] text-white hover:bg-[var(--color-foret-dark)] border-transparent shadow-xs",
  secondary:
    "bg-[var(--color-surface-card)] text-[var(--color-ink)] border-[var(--color-border)] hover:bg-[var(--color-foret-light)] hover:border-[var(--color-foret)]/30",
  ghost:
    "bg-transparent text-[var(--color-ink-muted)] border-transparent hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]",
  danger:
    "bg-red-600 text-white hover:bg-red-700 border-transparent shadow-xs",
  amber:
    "bg-[var(--color-ambre)] text-white hover:bg-[#BE7520] border-transparent shadow-xs",
  water:
    "bg-[var(--color-eau)] text-white hover:bg-[#176E89] border-transparent shadow-xs",
  violet:
    "bg-[var(--color-graine)] text-white hover:bg-[#7445E0] border-transparent shadow-xs",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  xs: "min-h-7 px-2 py-1 text-xs gap-1 rounded-lg",
  sm: "min-h-8 px-3 py-1.5 text-xs sm:text-sm gap-1.5 rounded-lg",
  md: "min-h-10 px-4 py-2 text-sm gap-2 rounded-xl",
  lg: "min-h-12 px-5 py-2.5 text-base gap-2 rounded-xl",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      variant = "primary",
      size = "md",
      loading = false,
      icon,
      disabled,
      className = "",
      children,
      type = "button",
      ...props
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        disabled={disabled || loading}
        className={`inline-flex items-center justify-center border font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-foret)] disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
        {...props}
      >
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
        ) : icon ? (
          <span className="shrink-0" aria-hidden="true">
            {icon}
          </span>
        ) : null}
        {children}
      </button>
    );
  },
);
