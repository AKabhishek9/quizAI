"use client";

import { useCallback, useEffect, useRef } from "react";

// Count time in the visible player only. Performance.now is monotonic across clock changes.
export function useActiveTime(running: boolean, initial = 0) {
  const accrued = useRef(initial);
  const start = useRef<number | null>(null);

  useEffect(() => {
    if (!running) return;
    const stop = () => {
      if (start.current !== null) accrued.current += performance.now() - start.current;
      start.current = null;
    };
    const sync = () => {
      stop();
      if (!document.hidden) start.current = performance.now();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", sync);
    };
  }, [running]);

  return useCallback(() => Math.min(7 * 86400000, Math.round(accrued.current +
    (start.current === null ? 0 : performance.now() - start.current))), []);
}
