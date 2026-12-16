"use client";

import { cn } from "cn";
import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";

interface AnimatedIconSwapProps {
  stateKey: string | number;
  children: ReactNode;
  className?: string;
}

/**
 * Micro-interação #1 — Crossfade icon com blur (150ms).
 */
export function AnimatedIconSwap({
  stateKey,
  children,
  className,
}: AnimatedIconSwapProps) {
  return (
    <span
      className={cn(
        "relative inline-flex items-center justify-center",
        className,
      )}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={stateKey}
          initial={{ opacity: 0, filter: "blur(4px)", scale: 0.85 }}
          animate={{ opacity: 1, filter: "blur(0px)", scale: 1 }}
          exit={{ opacity: 0, filter: "blur(4px)", scale: 0.85 }}
          transition={{ duration: 0.15, ease: "easeOut" }}
          className="inline-flex items-center justify-center"
        >
          {children}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
