import { useEffect, useState } from "react";

export function useCancellationClock() {
  const [clockNow, setClockNow] = useState(() => Date.now());

  useEffect(() => {
    let timeoutId: number | undefined;

    const updateClock = () => {
      const now = Date.now();

      setClockNow(now);

      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }

      const delay = 60000 - (now % 60000) + 50;

      timeoutId = window.setTimeout(updateClock, delay);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        updateClock();
      }
    };

    updateClock();

    window.addEventListener("focus", updateClock);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (timeoutId !== undefined) {
        window.clearTimeout(timeoutId);
      }

      window.removeEventListener("focus", updateClock);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  return [clockNow, setClockNow] as const;
}
