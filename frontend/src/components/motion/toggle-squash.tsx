"use client";

import { cn } from "cn";
import { motion, type HTMLMotionProps } from "motion/react";

export interface ToggleSquashButtonProps
  extends Omit<HTMLMotionProps<"button">, "whileTap" | "transition"> {
  active?: boolean;
}

/**
 * Micro-interação #2 — Toggle squash (whileTap scale 0.92 + spring tátil, >= 48x48px).
 */
export function ToggleSquashButton({
  active = false,
  className,
  type = "button",
  children,
  ...props
}: ToggleSquashButtonProps) {
  return (
    <motion.button
      type={type}
      data-active={active ? "true" : "false"}
      whileTap={{ scale: 0.92 }}
      transition={{ type: "spring", stiffness: 500, damping: 25 }}
      className={cn(
        "inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-xl border px-3.5 py-2 font-sans text-sm font-semibold select-none transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/35 disabled:pointer-events-none disabled:opacity-50",
        active
          ? "border-primary bg-primary text-primary-foreground"
          : "border-border bg-surface-elevated text-foreground hover:bg-card/65",
        className,
      )}
      {...props}
    >
      {children}
    </motion.button>
  );
}
