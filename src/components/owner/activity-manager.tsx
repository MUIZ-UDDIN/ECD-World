"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Circle, Trash2, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ownerDeleteActivitiesAction,
  ownerDeleteActivityAction,
  ownerMarkActivitiesAction,
} from "@/lib/owner-actions";

export type ActivityItem = {
  id: string;
  worker: string;
  action: string;
  summary: string;
  when: string;
  read: boolean;
};

const ACTION_STYLES: Record<string, string> = {
  "product.created": "bg-moss/15 text-pine border-moss/30",
  "product.updated": "bg-forest/8 text-forest border-forest/15",
  "product.deleted": "bg-blush/40 text-clay border-clay/25",
  "order.created": "bg-clay/10 text-clay border-clay/20",
  "order.updated": "bg-shell text-forest border-line",
};

const ACTION_LABELS: Record<string, string> = {
  "product.created": "Added",
  "product.updated": "Edited",
  "product.deleted": "Deleted",
  "order.created": "Order",
  "order.updated": "Order",
};

const chip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-forest transition-colors hover:border-forest/30 disabled:cursor-not-allowed disabled:opacity-40";
const dangerChip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-clay/25 bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-clay transition-colors hover:bg-blush/40 disabled:cursor-not-allowed disabled:opacity-40";

export function ActivityManager({
  items,
  filter,
  filterLabel,
  total,
}: {
  items: ActivityItem[];
  filter: string;
  filterLabel: string;
  total: number;
}) {
  const router = useRouter();
  const [list, setList] = useState(items);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<
    { kind: "selected" | "all" | "one"; id?: string; title: string; body: string } | null
  >(null);

  const signature = items.map((item) => `${item.id}:${item.read ? 1 : 0}`).join("|");
  const itemsKey = items.map((item) => item.id).join("|");

  // Keep in sync with fresh server data (new page/filter/refresh), while
  // leaving optimistic changes alone until the server responds.
  useEffect(() => {
    setList(items);
    setSelected((current) => {
      if (current.size === 0) return current;
      const present = new Set(items.map((item) => item.id));
      const next = new Set([...current].filter((id) => present.has(id)));
      return next.size === current.size ? current : next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature, filter, itemsKey]);

  const allSelected = list.length > 0 && selected.size === list.length;

  const toggle = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected((current) =>
      current.size === list.length ? new Set() : new Set(list.map((item) => item.id)),
    );
  };

  const markSelected = (read: boolean) => {
    if (selected.size === 0) return;
    const ids = [...selected];
    const idSet = new Set(ids);
    setList((current) =>
      current.map((item) => (idSet.has(item.id) ? { ...item, read } : item)),
    );
    setBusy(`mark-${read ? "read" : "unread"}`);
    void (async () => {
      try {
        await ownerMarkActivitiesAction(ids, read);
      } finally {
        setBusy(null);
        router.refresh();
      }
    })();
  };

  const deleteSelected = () => {
    if (selected.size === 0) return;
    setConfirming({
      kind: "selected",
      title: `Delete ${selected.size} selected ${selected.size === 1 ? "activity" : "activities"}?`,
      body: "These activity entries will be removed permanently. This cannot be undone.",
    });
  };

  const deleteAll = () => {
    setConfirming({
      kind: "all",
      title: `Delete all ${total} activity ${total === 1 ? "entry" : "entries"}?`,
      body: "Every activity entry in the log will be removed permanently. This cannot be undone.",
    });
  };

  const handleDeleteOne = (id: string) => {
    setConfirming({
      kind: "one",
      id,
      title: "Delete this activity entry?",
      body: "It will be removed permanently from the activity log.",
    });
  };

  const confirmDelete = () => {
    if (!confirming) return;
    const action = confirming;
    setConfirming(null);

    if (action.kind === "all") {
      setList([]);
      setSelected(new Set());
      setBusy("delete-all");
      void (async () => {
        try {
          await ownerDeleteActivitiesAction({ all: true });
        } finally {
          setBusy(null);
          router.refresh();
        }
      })();
      return;
    }

    if (action.kind === "selected") {
      const ids = [...selected];
      const idSet = new Set(ids);
      setList((current) => current.filter((item) => !idSet.has(item.id)));
      setSelected(new Set());
      setBusy("delete-selected");
      void (async () => {
        try {
          await ownerDeleteActivitiesAction({ ids });
        } finally {
          setBusy(null);
          router.refresh();
        }
      })();
      return;
    }

    const id = action.id ?? "";
    if (!id) return;
    setList((current) => current.filter((item) => item.id !== id));
    setSelected((current) => {
      if (!current.has(id)) return current;
      const next = new Set(current);
      next.delete(id);
      return next;
    });
    setBusy(`delete-${id}`);
    void (async () => {
      try {
        await ownerDeleteActivityAction(id);
      } finally {
        setBusy(null);
        router.refresh();
      }
    })();
  };

  const handleToggleRead = (item: ActivityItem) => {
    const nextRead = !item.read;
    setList((current) =>
      current.map((entry) => (entry.id === item.id ? { ...entry, read: nextRead } : entry)),
    );
    setBusy(`read-${item.id}`);
    void (async () => {
      try {
        await ownerMarkActivitiesAction([item.id], nextRead);
      } finally {
        setBusy(null);
        router.refresh();
      }
    })();
  };

  return (
    <>
    <div className="mt-5 overflow-hidden rounded-2xl border border-line bg-white/70">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-4 py-3 sm:px-5">
        <label className="flex cursor-pointer items-center gap-2 text-[0.76rem] font-medium text-forest">
          <input
            type="checkbox"
            checked={allSelected}
            onChange={toggleAll}
            className="size-4 cursor-pointer accent-[#1b3a2c]"
            aria-label="Select all activity on this page"
          />
          Select all
        </label>
        {selected.size > 0 && (
          <span className="text-[0.7rem] text-muted">{selected.size} selected</span>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => markSelected(true)}
            disabled={selected.size === 0 || busy !== null}
            className={chip}
          >
            <Check className="size-3.5" aria-hidden /> Mark read
          </button>
          <button
            type="button"
            onClick={() => markSelected(false)}
            disabled={selected.size === 0 || busy !== null}
            className={chip}
          >
            <Circle className="size-3.5" aria-hidden /> Mark unread
          </button>
          <button
            type="button"
            onClick={deleteSelected}
            disabled={selected.size === 0 || busy !== null}
            className={dangerChip}
          >
            <Trash2 className="size-3.5" aria-hidden /> Delete selected
          </button>
          <button
            type="button"
            onClick={deleteAll}
            disabled={busy !== null || list.length === 0}
            className={dangerChip}
          >
            <Trash2 className="size-3.5" aria-hidden /> Delete all
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="px-6 py-12 text-center">
          <p className="font-display text-xl text-forest">No activity here</p>
          <p className="mx-auto mt-2 max-w-sm text-[0.82rem] text-muted">
            {filter === "all"
              ? "Worker changes and website orders will appear here as they happen."
              : `No ${filterLabel.toLowerCase()} activity yet. Try another filter.`}
          </p>
        </div>
      ) : (
        <ul>
          {list.map((item) => {
            const checked = selected.has(item.id);
            const pending = busy === `delete-${item.id}` || busy === `read-${item.id}`;
            return (
              <li
                key={item.id}
                className={cn(
                  "flex items-start gap-3 border-b border-line px-4 py-3 last:border-b-0 sm:px-5",
                  !item.read && "bg-clay/[0.035]",
                )}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(item.id)}
                  className="mt-1 size-4 shrink-0 cursor-pointer accent-[#1b3a2c]"
                  aria-label={`Select activity: ${item.summary}`}
                />
                <span className="relative mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-shell text-[0.58rem] font-semibold text-forest uppercase">
                  {item.worker.slice(0, 2)}
                  {!item.read && (
                    <span
                      className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-clay ring-2 ring-white"
                      aria-hidden
                    />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <p
                    className={cn(
                      "text-[0.82rem] leading-snug",
                      item.read ? "text-muted" : "font-medium text-ink",
                    )}
                  >
                    {item.summary}
                  </p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    <span className="text-[0.68rem] font-medium text-forest">{item.worker}</span>
                    <span
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[0.6rem] font-medium",
                        ACTION_STYLES[item.action] ?? "border-line bg-shell text-muted",
                      )}
                    >
                      {ACTION_LABELS[item.action] ?? item.action}
                    </span>
                    <span className="text-[0.66rem] text-muted">{item.when}</span>
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[0.6rem] font-medium",
                        item.read ? "bg-shell text-muted" : "bg-clay/12 text-clay",
                      )}
                    >
                      {item.read ? "Read" : "Unread"}
                    </span>
                  </div>
                </div>
                <div className="flex shrink-0 items-start">
                  <button
                    type="button"
                    onClick={() => handleToggleRead(item)}
                    disabled={pending}
                    title={item.read ? "Mark as unread" : "Mark as read"}
                    aria-label={item.read ? "Mark as unread" : "Mark as read"}
                    className="cursor-pointer rounded-full p-1.5 text-muted transition-colors hover:bg-shell hover:text-forest disabled:opacity-40"
                  >
                    {item.read ? (
                      <Circle className="size-3.5" aria-hidden />
                    ) : (
                      <Check className="size-3.5" aria-hidden />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteOne(item.id)}
                    disabled={pending}
                    title="Delete activity"
                    aria-label="Delete activity"
                    className="cursor-pointer rounded-full p-1.5 text-muted transition-colors hover:bg-blush/50 hover:text-clay disabled:opacity-40"
                  >
                    <Trash2 className="size-3.5" aria-hidden />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>

    {confirming && (
      <div
        className="fixed inset-0 z-[60] flex items-center justify-center bg-forest/30 p-6 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-label="Confirm delete"
      >
        <div className="w-full max-w-sm rounded-2xl border border-line bg-cream p-5 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]">
          <div className="flex items-start gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blush/60 text-clay">
              <TriangleAlert className="size-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-clay uppercase">
                Confirm delete
              </p>
              <h3 className="mt-0.5 font-display text-xl leading-tight text-forest">
                {confirming.title}
              </h3>
              <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">{confirming.body}</p>
            </div>
          </div>
          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setConfirming(null)}
              className="cursor-pointer rounded-full border border-line bg-white/70 px-4 py-2 text-[0.78rem] font-medium text-forest transition-colors hover:border-forest/30"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              className="cursor-pointer rounded-full bg-clay px-5 py-2 text-[0.78rem] font-medium text-cream transition-colors hover:bg-ember"
            >
              Delete
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
}
