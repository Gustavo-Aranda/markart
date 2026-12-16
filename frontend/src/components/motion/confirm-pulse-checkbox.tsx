"use client";

import { cn } from "cn";
import { Check } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState, type MouseEvent } from "react";

interface ConfirmPulseCheckboxProps {
  checked: boolean;
  onCheckedChange: (nextChecked: boolean) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}

/**
 * Micro-interação #4 — Pulse de confirmar (scale [1, 1.18, 1] + onda sutil em Ciano #0D6073, >= 48x48px).
 */
export function ConfirmPulseCheckbox({
  checked,
  onCheckedChange,
  ariaLabel,
  disabled = false,
  className,
}: ConfirmPulseCheckboxProps) {
  const [pulseId, setPulseId] = useState(0);

  function handleClick(e: MouseEvent<HTMLButtonElement>) {
    e.stopPropagation();
    if (disabled) return;
    const next = !checked;
    if (next) {
      setPulseId((id) => id + 1);
    }
    onCheckedChange(next);
  }

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={handleClick}
      className={cn(
        "relative flex h-12 w-12 min-h-12 min-w-12 shrink-0 items-center justify-center rounded-xl outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/35 disabled:pointer-events-none disabled:opacity-50",
        className,
      )}
    >
      <AnimatePresence>
        {pulseId > 0 && checked && (
          <motion.span
            key={pulseId}
            aria-hidden="true"
            initial={{ scale: 0.75, opacity: 0.6 }}
            animate={{ scale: 1.75, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: "easeOut" }}
            className="pointer-events-none absolute h-7 w-7 rounded-lg border-2 border-primary bg-primary/20"
          />
        )}
      </AnimatePresence>

      <motion.span
        key={checked ? `checked-${pulseId}` : "unchecked"}
        animate={checked ? { scale: [1, 1.18, 1] } : { scale: 1 }}
        transition={{ duration: 0.22, ease: "easeOut" }}
        className={cn(
          "flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-colors",
          checked
            ? "border-primary bg-primary text-primary-foreground"
            : "border-foreground/45 bg-surface-elevated",
        )}
      >
        {checked && <Check className="h-4 w-4 stroke-[3]" />}
      </motion.span>
    </button>
  );
}
