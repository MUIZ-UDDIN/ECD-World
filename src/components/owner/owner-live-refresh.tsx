"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

const POLL_VISIBLE_MS = 5000;
const POLL_HIDDEN_MS = 20000;

/**
 * Keeps an open owner dashboard fresh: seeds the current revision then polls
 * the tiny revision endpoint and soft-refreshes when data changes.
 */
export function OwnerLiveRefresh({ initialRevision }: { initialRevision?: string }) {
  const router = useRouter();
  const revisionRef = useRef(initialRevision ?? "");
  const refreshingUntil = useRef(0);

  useEffect(() => {
    let stopped = false;
    let timer: number | null = null;
    let busy = false;

    const poll = async () => {
      if (busy || document.visibilityState === "hidden") return;
      if (Date.now() < refreshingUntil.current) return;
      const active = document.activeElement;
      if (active && ["INPUT", "SELECT", "TEXTAREA"].includes(active.tagName)) return;
      busy = true;
      try {
        const response = await fetch("/api/owner/revision", { cache: "no-store" });
        if (!response.ok) return;
        const data = (await response.json()) as { revision?: string };
        if (!data.revision) return;
        if (!revisionRef.current) {
          // First poll seeds the baseline without triggering a refresh.
          revisionRef.current = data.revision;
          return;
        }
        if (!stopped && data.revision !== revisionRef.current) {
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

    const loop = async () => {
      if (stopped) return;
      await poll();
      if (stopped) return;
      timer = window.setTimeout(
        () => void loop(),
        document.visibilityState === "visible" ? POLL_VISIBLE_MS : POLL_HIDDEN_MS,
      );
    };

    timer = window.setTimeout(() => void loop(), initialRevision ? POLL_VISIBLE_MS : 350);

    const onWake = () => {
      if (document.visibilityState === "visible") void poll();
    };
    window.addEventListener("focus", onWake);
    document.addEventListener("visibilitychange", onWake);
    return () => {
      stopped = true;
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("focus", onWake);
      document.removeEventListener("visibilitychange", onWake);
    };
  }, [router, initialRevision]);

  return null;
}
