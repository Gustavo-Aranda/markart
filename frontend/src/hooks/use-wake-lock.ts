"use client";

import { useEffect, useRef, useState } from "react";

interface WakeLockState {
  isSupported: boolean;
  isActive: boolean;
}

export function useWakeLock(enabled: boolean): WakeLockState {
  const sentinelRef = useRef<WakeLockSentinel | null>(null);
  const [isSupported] = useState(
    () => typeof navigator !== "undefined" && "wakeLock" in navigator,
  );
  const [isActive, setIsActive] = useState(false);

  useEffect(() => {
    if (!enabled || typeof navigator === "undefined" || !("wakeLock" in navigator)) {
      return;
    }

    let cancelled = false;

    async function acquireLock() {
      if (cancelled || document.visibilityState !== "visible") return;
      if (sentinelRef.current && !sentinelRef.current.released) return;

      try {
        const sentinel = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await sentinel.release();
          return;
        }
        sentinelRef.current = sentinel;
        setIsActive(true);
        sentinel.addEventListener("release", () => {
          if (!cancelled) {
            setIsActive(false);
          }
        });
      } catch {
        // Fallback silencioso caso o navegador ou economia de bateria bloqueie
        if (!cancelled) {
          setIsActive(false);
        }
      }
    }

    function handleVisibilityChange() {
      if (document.visibilityState === "visible") {
        void acquireLock();
      }
    }

    void acquireLock();
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      const current = sentinelRef.current;
      sentinelRef.current = null;
      setIsActive(false);
      if (current && !current.released) {
        void current.release().catch(() => undefined);
      }
    };
  }, [enabled]);

  return { isSupported, isActive: enabled && isActive };
}
