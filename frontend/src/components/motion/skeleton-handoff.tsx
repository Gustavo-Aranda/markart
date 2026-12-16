"use client";

import { cn } from "cn";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

interface MarkartSkeletonProps {
  rows?: number;
  rowClassName?: string;
  className?: string;
}

export function MarkartSkeleton({
  rows = 3,
  rowClassName,
  className,
}: MarkartSkeletonProps) {
  return (
    <div
      aria-busy="true"
      aria-live="polite"
      className={cn("space-y-2.5", className)}
    >
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className={cn(
            "min-h-14 w-full animate-pulse rounded-2xl border border-border/50 bg-card/55 px-4 py-3",
            rowClassName,
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="h-4 w-2/5 rounded-md bg-foreground/15" />
            <div className="h-4 w-14 rounded-md bg-primary/20" />
          </div>
        </div>
      ))}
    </div>
  );
}

interface SkeletonHandoffProps {
  isLoading: boolean;
  skeleton?: ReactNode;
  rows?: number;
  rowClassName?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Micro-interação #6 — Skeleton handoff (placeholders em Bege #D9CAB0 com crossfade suave para dados reais).
 */
export function SkeletonHandoff({
  isLoading,
  skeleton,
  rows = 3,
  rowClassName,
  children,
  className,
}: SkeletonHandoffProps) {
  return (
    <div className={className}>
      <AnimatePresence mode="wait" initial={false}>
        {isLoading ? (
          <motion.div
            key="skeleton"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
          >
            {skeleton ?? (
              <MarkartSkeleton rows={rows} rowClassName={rowClassName} />
            )}
          </motion.div>
        ) : (
          <motion.div
            key="content"
            initial={{ opacity: 0, y: 3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
