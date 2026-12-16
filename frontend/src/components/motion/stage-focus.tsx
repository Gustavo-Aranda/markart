"use client";

import { cn } from "cn";
import type { ReactNode } from "react";

export const STAGE_BACKDROP_COLOR = "rgba(31, 29, 14, 0.55)";

export function StageFocusShell({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      data-stage-shell
      className={cn("flex min-h-full flex-1 flex-col", className)}
    >
      {children}
    </div>
  );
}
