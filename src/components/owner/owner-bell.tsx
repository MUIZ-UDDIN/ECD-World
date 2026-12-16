"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Bell,
  Check,
  CheckCheck,
  Circle,
  Trash2,
} from "lucide-react";
import {
  ownerDeleteActivityAction,
  ownerMarkActivitiesAction,
  ownerMarkAllActivityReadAction,
} from "@/lib/owner-actions";
import { cn } from "@/lib/utils";

type RecentActivity = {
  id: string;
  worker: string;
  action: string;
  summary: string;
  when: string;
  read: boolean;
};

export function OwnerBell({
  initialUnseen,
  activities,
}: {
  initialUnseen: number;
  activities: RecentActivity[];
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [unseen, setUnseen] = useState(initialUnseen);
  const [list, setList] = useState(activities);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<string | null>(null);

  const signature = activities.map((a) => `${a.id}:${a.read ? 1 : 0}`).join("|");

  useEffect(() => {
    setUnseen(initialUnseen);
  }, [initialUnseen]);

  useEffect(() => {
    setList(activities);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature]);

  useEffect(() => {
    if (pathname.startsWith("/owner/activity")) {
      setOpen(false);
      setUnseen(0);
      setList((current) => current.map((item) => ({ ...item, read: true })));
      void ownerMarkAllActivityReadAction().then(() => router.refresh());
    }
  }, [pathname, router]);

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

  const markAllRead = async () => {
    const unreadCount = list.filter((item) => !item.read).length;
    setList((current) => current.map((item) => ({ ...item, read: true })));
    setUnseen(0);
    setPending("all");
    try {
      await ownerMarkAllActivityReadAction();
      if (unreadCount === 0) setUnseen(0);
      router.refresh();
    } finally {
      setPending(null);
    }
  };

  const toggleRead = async (activity: RecentActivity) => {
    const nextRead = !activity.read;
    setList((current) =>
      current.map((item) => (item.id === activity.id ? { ...item, read: nextRead } : item)),
    );
    setUnseen((count) => (nextRead ? Math.max(0, count - 1) : count + 1));
    setPending(activity.id);
    try {
      await ownerMarkActivitiesAction([activity.id], nextRead);
      router.refresh();
    } finally {
      setPending(null);
    }
  };

  const removeActivity = async (id: string) => {
    const item = list.find((activity) => activity.id === id);
    setList((current) => current.filter((activity) => activity.id !== id));
    if (item && !item.read) setUnseen((count) => Math.max(0, count - 1));
    setPending(id);
    try {
      await ownerDeleteActivityAction(id);
      router.refresh();
    } finally {
      setPending(null);
    }
  };

  return (
    <div className="relative" data-owner-bell>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label={label}
        title={label}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          "relative inline-flex size-9 cursor-pointer items-center justify-center rounded-full border bg-white/70 transition-colors",
          open
            ? "border-forest/40 text-forest"
            : "border-line text-muted hover:border-forest/30 hover:text-forest",
        )}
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
          className="fixed top-16 right-3 left-3 z-50 overflow-hidden rounded-2xl border border-line bg-white/95 shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)] backdrop-blur-xl sm:absolute sm:top-full sm:right-0 sm:left-auto sm:mt-2 sm:w-[22rem]"
        >
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <p className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Notifications
            </p>
            {list.some((item) => !item.read) ? (
              <button
                type="button"
                onClick={() => void markAllRead()}
                disabled={pending === "all"}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-[0.66rem] font-medium text-forest transition-colors hover:bg-shell/70 disabled:opacity-50"
              >
                <CheckCheck className="size-3.5" aria-hidden />
                Mark all read
              </button>
            ) : (
              <span className="text-[0.64rem] text-muted">Recent activity</span>
            )}
          </div>

          {list.length === 0 ? (
            <p className="px-4 py-7 text-center text-[0.8rem] leading-relaxed text-muted">
              Nothing yet. Worker changes and website orders will show up here.
            </p>
          ) : (
            <ul className="max-h-[21rem] divide-y divide-line overflow-y-auto">
              {list.map((activity) => (
                <li
                  key={activity.id}
                  className={cn(
                    "flex gap-2.5 px-4 py-2.5",
                    !activity.read && "bg-clay/[0.045]",
                  )}
                >
                  <span className="relative mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-shell text-[0.55rem] font-semibold text-forest uppercase">
                    {activity.worker.slice(0, 2)}
                    {!activity.read && (
                      <span
                        className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-clay ring-2 ring-white"
                        aria-hidden
                      />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p
                      className={cn(
                        "text-[0.78rem] leading-snug",
                        activity.read ? "text-muted" : "font-medium text-ink",
                      )}
                    >
                      {activity.summary}
                    </p>
                    <p className="mt-0.5 text-[0.66rem] text-muted">
                      {activity.worker} · {activity.when}
                      {!activity.read && <span className="text-clay"> · Unread</span>}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-start">
                    <button
                      type="button"
                      onClick={() => void toggleRead(activity)}
                      disabled={pending === activity.id}
                      title={activity.read ? "Mark as unread" : "Mark as read"}
                      aria-label={activity.read ? "Mark as unread" : "Mark as read"}
                      className="cursor-pointer rounded-full p-1.5 text-muted transition-colors hover:bg-shell hover:text-forest disabled:opacity-40"
                    >
                      {activity.read ? (
                        <Circle className="size-3.5" aria-hidden />
                      ) : (
                        <Check className="size-3.5" aria-hidden />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeActivity(activity.id)}
                      disabled={pending === activity.id}
                      title="Delete notification"
                      aria-label="Delete notification"
                      className="cursor-pointer rounded-full p-1.5 text-muted transition-colors hover:bg-blush/50 hover:text-clay disabled:opacity-40"
                    >
                      <Trash2 className="size-3.5" aria-hidden />
                    </button>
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
