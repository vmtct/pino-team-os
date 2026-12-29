"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { recoverInvalidStaffPasswordSession } from "@/lib/staff-session-recovery";

const SESSION_RECHECK_COOLDOWN_MS = 2 * 60 * 1000;

export function BoSessionBoundary() {
  const pathname = usePathname();
  const lastCheckAtRef = useRef(0);
  const inFlightRef = useRef(false);

  useEffect(() => {
    let active = true;

    async function verifySession(force = false) {
      const now = Date.now();
      if (inFlightRef.current) return;
      if (!force && now - lastCheckAtRef.current < SESSION_RECHECK_COOLDOWN_MS) return;
      inFlightRef.current = true;
      lastCheckAtRef.current = now;
      try {
        const response = await fetch("/api/bo/context", { cache: "no-store" });
        if (active && response.status === 401) {
          await recoverInvalidStaffPasswordSession();
        }
      } catch {
        // Availability failure is not proof that authentication expired.
      } finally {
        inFlightRef.current = false;
      }
    }

    void verifySession(false);
    function onFocus() { void verifySession(false); }
    function onVisibility() {
      if (document.visibilityState === "visible") void verifySession(false);
    }
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      active = false;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [pathname]);

  return null;
}
