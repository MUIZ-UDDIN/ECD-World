"use client";

import { useCallback, useLayoutEffect, useRef, useState } from "react";

export type DropdownPlacement = "down" | "up";

/**
 * Positions a dropdown panel so it never hides behind the fixed bottom Owner
 * navigation: opens downward when there is enough visible space, otherwise
 * flips upward. Caps the panel height to the available space and re-checks on
 * scroll / resize while open.
 */
export function useDropdownPlacement<T extends HTMLElement = HTMLDivElement>(open: boolean) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<T>(null);
  const [placement, setPlacement] = useState<DropdownPlacement>("down");
  const [maxHeight, setMaxHeight] = useState<number | null>(null);

  const update = useCallback(() => {
    const root = rootRef.current;
    const panel = panelRef.current;
    if (!root || !panel) return;
    const rect = root.getBoundingClientRect();
    const nav = document.querySelector('nav[aria-label="Owner"]');
    const navRect = nav ? nav.getBoundingClientRect() : null;
    const bottomBoundary =
      navRect && navRect.top > 0
        ? Math.min(window.innerHeight - 8, navRect.top - 8)
        : window.innerHeight - 8;
    const topBoundary = 8;
    const gap = 8;
    const spaceBelow = Math.max(0, bottomBoundary - rect.bottom - gap);
    const spaceAbove = Math.max(0, rect.top - topBoundary - gap);
    const naturalHeight = Math.max(120, panel.scrollHeight);
    let next: DropdownPlacement = "down";
    if (naturalHeight <= spaceBelow) next = "down";
    else if (naturalHeight <= spaceAbove) next = "up";
    else next = spaceAbove > spaceBelow ? "up" : "down";
    const available = next === "down" ? spaceBelow : spaceAbove;
    setPlacement(next);
    setMaxHeight(Math.max(120, Math.floor(available)));
  }, []);

  useLayoutEffect(() => {
    if (!open) {
      setPlacement("down");
      setMaxHeight(null);
      return;
    }
    update();
    const raf = requestAnimationFrame(update);
    const onScroll = (event: Event) => {
      const panel = panelRef.current;
      if (panel && event.target instanceof Node && panel.contains(event.target)) return;
      update();
    };
    window.addEventListener("resize", update);
    window.addEventListener("scroll", onScroll, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", onScroll, true);
    };
  }, [open, update]);

  return { rootRef, panelRef, placement, maxHeight };
}
