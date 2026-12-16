"use client";

import { cn } from "cn";
import { motion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";

interface RubberBandRailProps {
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  ariaLabel?: string;
}

/**
 * Micro-interação #7 — Rubber band past the edge (resistência elástica dragElastic={0.2} nos limites).
 */
export function RubberBandRail({
  children,
  className,
  contentClassName,
  ariaLabel,
}: RubberBandRailProps) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [maxScroll, setMaxScroll] = useState(0);

  useEffect(() => {
    const viewport = viewportRef.current;
    const track = trackRef.current;
    if (!viewport || !track) return;

    const measure = () => {
      const overflow = Math.max(0, track.scrollWidth - viewport.clientWidth);
      setMaxScroll(overflow);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(track);
    return () => observer.disconnect();
  }, [children]);

  return (
    <div
      ref={viewportRef}
      aria-label={ariaLabel}
      className={cn("overflow-hidden py-0.5", className)}
    >
      <motion.div
        ref={trackRef}
        drag="x"
        dragConstraints={{ left: -maxScroll, right: 0 }}
        dragElastic={0.2}
        dragTransition={{ bounceStiffness: 420, bounceDamping: 32 }}
        className={cn(
          "inline-flex min-w-full cursor-grab items-center gap-2 active:cursor-grabbing",
          contentClassName,
        )}
      >
        {children}
      </motion.div>
    </div>
  );
}
