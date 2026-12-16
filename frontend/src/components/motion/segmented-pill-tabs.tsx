"use client";

import { cn } from "cn";
import { motion } from "motion/react";
import type { ReactNode } from "react";

export interface PillTabOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  count?: number;
}

interface SegmentedPillTabsProps<T extends string> {
  options: PillTabOption<T>[];
  value: T;
  onChange: (nextValue: T) => void;
  layoutId: string;
  pillTone?: "primary" | "surface";
  className?: string;
}

/**
 * Micro-interação #5 — Tap pill glide (pílula deslizante com layoutId em Ciano #0D6073 ou Bege #D9CAB0).
 */
export function SegmentedPillTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  pillTone = "primary",
  className,
}: SegmentedPillTabsProps<T>) {
  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-2xl border border-border/80 bg-card/65 p-1",
        className,
      )}
    >
      {options.map((option) => {
        const isSelected = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={isSelected}
            onClick={() => onChange(option.value)}
            className={cn(
              "relative inline-flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 font-sans text-sm font-bold whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/35",
              isSelected
                ? pillTone === "primary"
                  ? "text-primary-foreground"
                  : "text-foreground"
                : "text-foreground/80 hover:text-foreground",
            )}
          >
            {isSelected && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", stiffness: 460, damping: 34 }}
                className={cn(
                  "absolute inset-0 rounded-xl shadow-xs",
                  pillTone === "primary" ? "bg-primary" : "bg-card",
                )}
              />
            )}

            <span className="relative z-10 inline-flex items-center gap-1.5">
              {option.icon}
              <span>{option.label}</span>
              {typeof option.count === "number" && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-xs font-bold tabular-nums",
                    isSelected
                      ? pillTone === "primary"
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-foreground/10 text-foreground"
                      : "bg-background/75 text-muted-foreground",
                  )}
                >
                  {option.count}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
