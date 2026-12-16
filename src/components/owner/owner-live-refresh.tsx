"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

/**
 * Keeps an open owner dashboard fresh: polls the tiny revision endpoint and
 * soft-refreshes the server components the moment anything changes.
 */
export function OwnerLiveRefresh({ initialRevision }: { initialRevision: string }) {
  const router = useRouter();
  const revisionRef = useRef(initialRevision);
  const refreshingUntil = useRef(0);

  useEffect(() => {
    let stopped = false;
    let timer: number | null = null;
    let busy = false;

    const check = async () => {
      if (busy || document.visibilityState === "hidden") return;
      if (Date.now() < refreshingUntil.current) return;
      const active = document.activeElement;
      if (active && ["INPUT", "SELECT", "TEXTAREA"].includes(active.tagName)) return;
      busy = true;
      try {
        const response = await fetch("/api/owner/revision", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { revision?: string };
        if (!stopped && data.revision && data.revision !== revisionRef.current) {
          revisionRef.current = data.revision;
          refreshingUntil.current = Date.now() + 2000;
          router.refresh();
        }
      } catch {
        // offline — try again on the next tick
      } finally {
        busy = false;
      }
    };

    const schedule = () => {
      if (stopped) return;
      const delay = document.visibilityState === "visible" ? 5000 : 20000;
      timer = window.setTimeout(async () => {
        await check();
        schedule();
      }, delay);
    };

    const onWake = () => {
      if (document.visibilityState === "visible") void check();
    };

    schedule();
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [router]);

  return null;
}
