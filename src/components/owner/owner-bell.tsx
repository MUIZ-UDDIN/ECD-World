"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Bell } from "lucide-react";
import { ownerMarkActivitySeenAction } from "@/lib/owner-actions";

type RecentActivity = {
  id: string;
  worker: string;
  action: string;
  summary: string;
  when: string;
};

export function OwnerBell({
  initialUnseen,
  activities,
}: {
  initialUnseen: number;
  activities: RecentActivity[];
}) {
  const pathname = usePathname();
  const [unseen, setUnseen] = useState(initialUnseen);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setUnseen(initialUnseen);
  }, [initialUnseen]);

  useEffect(() => {
    if (pathname.startsWith("/owner/activity")) {
      setOpen(false);
      setUnseen(0);
      void ownerMarkActivitySeenAction();
    }
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onDown = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (target && !target.closest("[data-owner-bell]")) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const label =
    unseen > 0
      ? `Activity notifications, ${unseen} unseen`
      : "Activity notifications";

  const toggle = () => {
    if (!open) {
      if (unseen > 0) {
        setUnseen(0);
        void ownerMarkActivitySeenAction();
      }
      setOpen(true);
      return;
    }
    setOpen(false);
  };

  return (
    <div className="relative" data-owner-bell>
      <button
        type="button"
        onClick={toggle}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`relative inline-flex size-9 items-center justify-center rounded-full border bg-white/70 transition-colors ${
          open
            ? "border-forest/40 text-forest"
            : "border-line text-muted hover:border-forest/30 hover:text-forest"
        }`}
      >
        <Bell className="size-4" aria-hidden />
        {unseen > 0 && (
          <span className="absolute -top-1 -right-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-clay px-1 text-[0.6rem] leading-none font-semibold text-cream ring-2 ring-cream">
            {unseen > 99 ? "99+" : unseen}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Recent activity"
          className="fixed top-16 right-3 left-3 z-50 overflow-hidden rounded-2xl border border-line bg-white/95 shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)] backdrop-blur-xl sm:absolute sm:top-full sm:right-0 sm:left-auto sm:mt-2 sm:w-80"
        >
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <p className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Notifications
            </p>
            <span className="text-[0.64rem] text-muted">Recent activity</span>
          </div>

          {activities.length === 0 ? (
            <p className="px-4 py-7 text-center text-[0.8rem] leading-relaxed text-muted">
              Nothing yet. Worker changes and website orders will show up here.
            </p>
          ) : (
            <ul className="max-h-[21rem] divide-y divide-line overflow-y-auto">
              {activities.map((activity) => (
                <li key={activity.id} className="flex gap-2.5 px-4 py-2.5">
                  <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-shell text-[0.55rem] font-semibold text-forest uppercase">
                    {activity.worker.slice(0, 2)}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[0.78rem] leading-snug text-ink">{activity.summary}</p>
                    <p className="mt-0.5 text-[0.66rem] text-muted">
                      {activity.worker} · {activity.when}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}

          <div className="border-t border-line p-2">
            <Link
              href="/owner/activity"
              onClick={() => setOpen(false)}
              className="flex items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2 text-[0.76rem] font-medium text-cream transition-colors hover:bg-pine"
            >
              See more
              <ArrowUpRight className="size-3.5" aria-hidden />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
