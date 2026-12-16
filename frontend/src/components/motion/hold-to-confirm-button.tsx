"use client";

import { cn } from "cn";
import { Trash2 } from "lucide-react";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";

interface HoldToConfirmButtonProps {
  onConfirm: () => void;
  ariaLabel: string;
  label?: string;
  holdingLabel?: string;
  holdDurationMs?: number;
  disabled?: boolean;
  icon?: ReactNode;
  className?: string;
}

/**
 * Micro-interação #3 — Segurar para confirmar (preenchimento progressivo em Caqui #D95829 + vibração háptica).
 */
export function HoldToConfirmButton({
  onConfirm,
  ariaLabel,
  label,
  holdingLabel = "Segurando...",
  holdDurationMs = 700,
  disabled = false,
  icon,
  className,
}: HoldToConfirmButtonProps) {
  const [progress, setProgress] = useState(0);
  const [isHolding, setIsHolding] = useState(false);
  const [showTapHint, setShowTapHint] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const completedRef = useRef(false);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopAnimation = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopAnimation();
      if (hintTimerRef.current) {
        clearTimeout(hintTimerRef.current);
      }
    };
  }, [stopAnimation]);

  const beginHold = useCallback(() => {
    if (disabled) return;
    stopAnimation();
    completedRef.current = false;
    setShowTapHint(false);
    setIsHolding(true);
    startTimeRef.current = performance.now();

    const step = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const ratio = Math.min(1, elapsed / holdDurationMs);
      setProgress(ratio);

      if (ratio >= 1) {
        completedRef.current = true;
        setIsHolding(false);
        setProgress(0);
        if (typeof navigator !== "undefined" && "vibrate" in navigator) {
          try {
            navigator.vibrate(15);
          } catch {
            // Ignora ambientes sem permissão de vibração
          }
        }
        onConfirm();
        return;
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
  }, [disabled, holdDurationMs, onConfirm, stopAnimation]);

  const cancelHold = useCallback(
    (showHintIfShortTap: boolean) => {
      const elapsed = performance.now() - startTimeRef.current;
      const wasHolding = isHolding;
      stopAnimation();
      setIsHolding(false);
      setProgress(0);

      if (
        showHintIfShortTap &&
        wasHolding &&
        !completedRef.current &&
        elapsed < holdDurationMs * 0.85
      ) {
        setShowTapHint(true);
        if (hintTimerRef.current) clearTimeout(hintTimerRef.current);
        hintTimerRef.current = setTimeout(() => setShowTapHint(false), 1600);
      }
    },
    [holdDurationMs, isHolding, stopAnimation],
  );

  function handlePointerDown(e: PointerEvent<HTMLButtonElement>) {
    if (e.button !== 0 || disabled) return;
    e.stopPropagation();
    beginHold();
  }

  function handlePointerEnd(e: PointerEvent<HTMLButtonElement>) {
    e.stopPropagation();
    cancelHold(true);
  }

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
      e.preventDefault();
      e.stopPropagation();
      beginHold();
    }
  }

  function handleKeyUp(e: KeyboardEvent<HTMLButtonElement>) {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      cancelHold(true);
    }
  }

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        title="Segure para confirmar exclusão"
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerEnd}
        onPointerLeave={() => cancelHold(false)}
        onPointerCancel={() => cancelHold(false)}
        onKeyDown={handleKeyDown}
        onKeyUp={handleKeyUp}
        className={cn(
          "relative inline-flex min-h-12 min-w-12 touch-none items-center justify-center gap-2 overflow-hidden rounded-xl border border-destructive/30 bg-destructive/10 px-3 font-sans text-sm font-bold text-destructive select-none transition-colors outline-none hover:bg-destructive/15 focus-visible:ring-3 focus-visible:ring-destructive/35 disabled:pointer-events-none disabled:opacity-45",
          !label && "px-0",
          className,
        )}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 origin-left bg-destructive transition-none"
          style={{ transform: `scaleX(${progress})` }}
        />

        <span
          className={cn(
            "relative z-10 inline-flex items-center gap-1.5 transition-colors",
            progress > 0.35 && "text-destructive-foreground",
          )}
        >
          {icon ?? <Trash2 className="h-4 w-4 shrink-0" />}
          {label && <span>{isHolding ? holdingLabel : label}</span>}
        </span>
      </button>

      {showTapHint && (
        <span
          role="status"
          className="pointer-events-none absolute right-0 -top-8 z-30 whitespace-nowrap rounded-lg bg-foreground px-2.5 py-1 text-[11px] font-semibold text-background shadow-md"
        >
          Segure para excluir
        </span>
      )}
    </div>
  );
}
