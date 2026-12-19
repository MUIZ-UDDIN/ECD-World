"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  KeyRound,
  Pencil,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserRound,
  UserX,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ownerDeleteOwnerAccountAction,
  ownerSetOwnerAccountActiveAction,
  ownerUpdateOwnerAccountAction,
} from "@/lib/owner-accounts-actions";
import {
  ownerDeleteStaffAction,
  ownerSetStaffActiveAction,
  ownerUpdateStaffAction,
} from "@/lib/owner-staff-actions";

export type OwnerAccountItem = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  lastLogin: string;
  isSelf: boolean;
};

export type WorkerAccountItem = {
  id: string;
  name: string;
  username: string;
  active: boolean;
  online: boolean;
  lastLogin: string;
  lastSeen: string;
  actions: number;
  salesCount: number;
  salesTotalLabel: string;
};

type Filter = "all" | "owner" | "staff";
type OwnerTarget = OwnerAccountItem;
type WorkerTarget = WorkerAccountItem;
type DeleteTarget =
  | { type: "owner"; id: string; title: string; sub: string }
  | { type: "staff"; id: string; title: string; sub: string };

const field =
  "w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.84rem] text-ink placeholder:text-muted/50 focus:border-forest focus:outline-none";
const chip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-forest transition-colors hover:border-forest/30 disabled:cursor-not-allowed disabled:opacity-40";
const dangerChip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-clay/25 bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-clay transition-colors hover:bg-blush/40 disabled:cursor-not-allowed disabled:opacity-40";

export function TeamAccountsPanel({
  initialOwners,
  initialStaff,
}: {
  initialOwners: OwnerAccountItem[];
  initialStaff: WorkerAccountItem[];
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<Filter>("all");
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const [editOwner, setEditOwner] = useState<OwnerTarget | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPassword, setOwnerPassword] = useState("");
  const [ownerError, setOwnerError] = useState<string | null>(null);
  const [savingOwner, setSavingOwner] = useState(false);

  const [editWorker, setEditWorker] = useState<WorkerTarget | null>(null);
  const [workerName, setWorkerName] = useState("");
  const [workerUsername, setWorkerUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetMode, setResetMode] = useState(false);
  const [workerError, setWorkerError] = useState<string | null>(null);
  const [savingWorker, setSavingWorker] = useState(false);

  const [deleteFor, setDeleteFor] = useState<DeleteTarget | null>(null);

  const total = initialOwners.length + initialStaff.length;
  const visibleOwners = filter === "staff" ? [] : initialOwners;
  const visibleWorkers = filter === "owner" ? [] : initialStaff;
  const visibleCount = visibleOwners.length + visibleWorkers.length;

  type Row =
    | { type: "owner"; id: string; name: string; owner: OwnerAccountItem }
    | { type: "staff"; id: string; name: string; worker: WorkerAccountItem };
  const rows: Row[] = useMemo(() => {
    const list: Row[] = [
      ...visibleOwners.map((owner) => ({
        type: "owner" as const,
        id: owner.id,
        name: owner.name,
        owner,
      })),
      ...visibleWorkers.map((worker) => ({
        type: "staff" as const,
        id: worker.id,
        name: worker.name,
        worker,
      })),
    ];
    return list.sort(
      (a, b) =>
        Number(b.type === "owner" ? b.owner.active : b.worker.active) -
          Number(a.type === "owner" ? a.owner.active : a.worker.active) ||
        a.name.localeCompare(b.name),
    );
  }, [visibleOwners, visibleWorkers]);

  /* --------------------------------------------------------- owner actions --- */

  const openOwnerEdit = (owner: OwnerTarget) => {
    setEditOwner(owner);
    setOwnerName(owner.name);
    setOwnerEmail(owner.email);
    setOwnerPassword("");
    setOwnerError(null);
  };

  const submitOwnerEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editOwner) return;
    setOwnerError(null);
    if (ownerPassword && ownerPassword.length < 8) {
      setOwnerError("Password must be at least 8 characters.");
      return;
    }
    setSavingOwner(true);
    try {
      const result = await ownerUpdateOwnerAccountAction({
        ownerId: editOwner.id,
        name: ownerName,
        email: ownerEmail,
        newPassword: ownerPassword || undefined,
      });
      if (!result.ok) {
        setOwnerError(result.error ?? "Could not update the owner account.");
        return;
      }
      setNotice(
        ownerPassword
          ? "Owner account updated — password changed, existing sessions signed out."
          : "Owner account updated.",
      );
      setEditOwner(null);
      router.refresh();
    } finally {
      setSavingOwner(false);
    }
  };

  const toggleOwnerActive = async (owner: OwnerTarget) => {
    setBusyKey(`owner:${owner.id}`);
    setError(null);
    setNotice(null);
    try {
      const result = await ownerSetOwnerAccountActiveAction(owner.id, !owner.active);
      if (!result.ok) {
        setError(result.error ?? "Could not update the owner account.");
        return;
      }
      setNotice(
        owner.active
          ? `${owner.email} paused — it can no longer sign in. History stays intact.`
          : `${owner.email} activated again.`,
      );
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  /* --------------------------------------------------------- staff actions --- */

  const openWorkerEdit = (worker: WorkerTarget) => {
    setEditWorker(worker);
    setWorkerName(worker.name);
    setWorkerUsername(worker.username);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setResetMode(false);
    setWorkerError(null);
  };

  const submitWorkerEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editWorker) return;
    setWorkerError(null);
    const wantingPassword = Boolean(newPassword || confirmPassword || currentPassword || resetMode);
    if (wantingPassword) {
      if (!newPassword) {
        setWorkerError("Enter a new password (or clear the password fields to keep it unchanged).");
        return;
      }
      if (newPassword.length < 8) {
        setWorkerError("Password must be at least 8 characters.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setWorkerError("New passwords don't match.");
        return;
      }
      if (!resetMode && !currentPassword) {
        setWorkerError("Enter the current password, or use Reset password if it was forgotten.");
        return;
      }
    }
    setSavingWorker(true);
    try {
      const result = await ownerUpdateStaffAction({
        staffId: editWorker.id,
        name: workerName,
        username: workerUsername,
        currentPassword: resetMode ? undefined : currentPassword || undefined,
        newPassword: newPassword || undefined,
        resetPassword: resetMode && Boolean(newPassword),
      });
      if (!result.ok) {
        setWorkerError(result.error ?? "Could not update the account.");
        return;
      }
      setNotice(
        newPassword
          ? `Worker account updated for @${workerUsername.trim().toLowerCase()} — password ${resetMode ? "reset" : "changed"}.`
          : `Worker account updated for @${workerUsername.trim().toLowerCase()}.`,
      );
      setEditWorker(null);
      router.refresh();
    } finally {
      setSavingWorker(false);
    }
  };

  const toggleWorkerActive = async (worker: WorkerTarget) => {
    setBusyKey(`staff:${worker.id}`);
    setError(null);
    setNotice(null);
    try {
      const result = await ownerSetStaffActiveAction(worker.id, !worker.active);
      if (!result.ok) {
        setError(result.error ?? "Could not update the worker account.");
        return;
      }
      setNotice(
        worker.active
          ? `${worker.name} paused — the desktop app signs out within 20 seconds.`
          : `${worker.name} activated again.`,
      );
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  /* ---------------------------------------------------------- shared delete --- */

  const confirmDelete = async () => {
    if (!deleteFor) return;
    const target = deleteFor;
    setDeleteFor(null);
    setBusyKey(`${target.type}:${target.id}`);
    setError(null);
    setNotice(null);
    try {
      const result =
        target.type === "owner"
          ? await ownerDeleteOwnerAccountAction(target.id)
          : await ownerDeleteStaffAction(target.id);
      if (!result.ok) {
        setError(result.error ?? "Could not remove the account.");
        return;
      }
      setNotice(
        target.type === "owner"
          ? `${target.title} removed. Dashboard, orders, expenses and credit history were not touched.`
          : `Login for ${target.title} deleted. Their activity and sales history is still on the dashboard.`,
      );
      router.refresh();
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
          Accounts · {visibleCount} {filter === "all" ? "" : `of ${total}`}
        </h2>
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-full border border-line bg-white/70 p-1"
          role="group"
          aria-label="Filter accounts"
        >
          {(
            [
              ["all", "All accounts", total],
              ["owner", "Owners", initialOwners.length],
              ["staff", "Workers", initialStaff.length],
            ] as [Filter, string, number][]
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={cn(
                "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.72rem] font-medium transition-colors",
                filter === key
                  ? "bg-forest text-cream"
                  : "text-muted hover:text-forest",
              )}
            >
              {label}
              <span
                className={cn(
                  "rounded-full px-1.5 text-[0.62rem]",
                  filter === key ? "bg-cream/20 text-cream" : "bg-shell text-muted",
                )}
              >
                {count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {notice && (
        <p className="mt-3 flex items-start gap-2 rounded-xl border border-moss/30 bg-moss/10 px-3.5 py-2.5 text-[0.78rem] text-pine">
          <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
          {error}
        </p>
      )}

      {rows.length === 0 ? (
        <div className="mt-3 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-10 text-center">
          <p className="font-display text-lg text-forest">
            {filter === "owner"
              ? "No owner accounts yet"
              : filter === "staff"
                ? "No worker accounts yet"
                : "No accounts yet"}
          </p>
          <p className="mx-auto mt-2 max-w-sm text-[0.8rem] leading-relaxed text-muted">
            Use the Create account card above and choose the account type.
          </p>
        </div>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {rows.map((row) => {
            if (row.type === "owner") {
              const owner = row.owner;
              const key = `owner:${owner.id}`;
              const busy = busyKey === key;
              return (
                <li
                  key={key}
                  className={cn(
                    "rounded-2xl border border-line bg-white/70 p-4",
                    owner.active && "border-clay/20",
                  )}
                >
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-forest/10 text-forest">
                      <ShieldCheck className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="rounded-full border border-clay/25 bg-cream px-2 py-0.5 text-[0.58rem] font-semibold tracking-[0.1em] text-clay uppercase">
                          Owner
                        </span>
                        <p className="text-[0.86rem] font-medium text-ink">{owner.name}</p>
                        <span className="text-[0.74rem] text-muted">{owner.email}</span>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[0.6rem] font-medium",
                            owner.active
                              ? "border-moss/30 bg-moss/15 text-pine"
                              : "border-line bg-shell text-muted",
                          )}
                        >
                          {owner.active ? "Active" : "Paused"}
                        </span>
                        {owner.isSelf && (
                          <span className="rounded-full border border-clay/25 bg-cream px-2 py-0.5 text-[0.6rem] font-medium text-clay">
                            You
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[0.68rem] text-muted">
                        Website dashboard + desktop Owner mode · Last login: {owner.lastLogin}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openOwnerEdit(owner)}
                      disabled={busy}
                      className={chip}
                    >
                      <Pencil className="size-3.5" aria-hidden /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleOwnerActive(owner)}
                      disabled={busy || owner.isSelf}
                      title={owner.isSelf ? "Sign in with another owner account to pause this one." : undefined}
                      className={chip}
                    >
                      {owner.active ? (
                        <>
                          <UserX className="size-3.5" aria-hidden /> Pause
                        </>
                      ) : (
                        <>
                          <UserCheck className="size-3.5" aria-hidden /> Activate
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setDeleteFor({
                          type: "owner",
                          id: owner.id,
                          title: owner.email,
                          sub: owner.name,
                        })
                      }
                      disabled={busy || owner.isSelf}
                      title={owner.isSelf ? "Sign in with another owner account to remove this one." : undefined}
                      className={dangerChip}
                    >
                      <Trash2 className="size-3.5" aria-hidden /> Remove
                    </button>
                  </div>
                </li>
              );
            }

            const worker = row.worker;
            const key = `staff:${worker.id}`;
            const busy = busyKey === key;
            return (
              <li
                key={key}
                className={cn(
                  "rounded-2xl border border-line bg-white/70 p-4",
                  worker.online && "border-moss/35",
                )}
              >
                <div className="flex flex-wrap items-start gap-3">
                  <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-shell text-[0.72rem] font-semibold text-forest uppercase">
                    <UserRound className="size-4.5" aria-hidden />
                    <span
                      className={cn(
                        "absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-white",
                        worker.online
                          ? "bg-[#3f8f5f]"
                          : worker.active
                            ? "bg-taupe"
                            : "bg-clay/60",
                      )}
                      aria-hidden
                    />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="rounded-full border border-moss/25 bg-moss/10 px-2 py-0.5 text-[0.58rem] font-semibold tracking-[0.1em] text-pine uppercase">
                        Worker
                      </span>
                      <p className="text-[0.86rem] font-medium text-ink">{worker.name}</p>
                      <span className="text-[0.74rem] text-muted">@{worker.username}</span>
                      <span
                        className={cn(
                          "rounded-full border px-2 py-0.5 text-[0.6rem] font-medium",
                          worker.online
                            ? "border-moss/30 bg-moss/15 text-pine"
                            : "border-line bg-shell text-muted",
                        )}
                      >
                        {worker.online ? "Online" : "Offline"}
                      </span>
                      {!worker.active && (
                        <span className="rounded-full border border-clay/25 bg-blush/40 px-2 py-0.5 text-[0.6rem] font-medium text-clay">
                          Paused
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[0.68rem] text-muted">
                      Desktop Product manager app · Last login: {worker.lastLogin} · Last seen:{" "}
                      {worker.lastSeen}
                    </p>
                    <p className="mt-1 text-[0.68rem] text-muted">
                      <span className="font-medium text-forest">{worker.actions}</span>{" "}
                      {worker.actions === 1 ? "action" : "actions"} ·{" "}
                      <span className="font-medium text-forest">{worker.salesCount}</span>{" "}
                      {worker.salesCount === 1 ? "shop sale" : "shop sales"} ·{" "}
                      {worker.salesTotalLabel}
                    </p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openWorkerEdit(worker)}
                    disabled={busy}
                    className={chip}
                  >
                    <Pencil className="size-3.5" aria-hidden /> Edit
                  </button>
                  <Link
                    prefetch={false}
                    href={`/owner/activity?member=${worker.id}`}
                    className={chip}
                  >
                    <Activity className="size-3.5" aria-hidden /> View activity
                  </Link>
                  <button
                    type="button"
                    onClick={() => void toggleWorkerActive(worker)}
                    disabled={busy}
                    className={chip}
                  >
                    {worker.active ? (
                      <>
                        <UserX className="size-3.5" aria-hidden /> Pause
                      </>
                    ) : (
                      <>
                        <UserCheck className="size-3.5" aria-hidden /> Activate
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDeleteFor({
                        type: "staff",
                        id: worker.id,
                        title: `@${worker.username}`,
                        sub: worker.name,
                      })
                    }
                    disabled={busy}
                    className={dangerChip}
                  >
                    <Trash2 className="size-3.5" aria-hidden /> Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Edit owner modal */}
      {editOwner && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-forest/30 p-4 backdrop-blur-[2px] sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Edit owner account"
        >
          <form
            onSubmit={submitOwnerEdit}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-cream p-5 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl leading-tight text-forest">Edit owner account</h3>
                <p className="text-[0.74rem] text-muted">{editOwner.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setEditOwner(null)}
                aria-label="Close"
                className="cursor-pointer rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block">
                <span className="mb-1 block text-[0.7rem] font-medium text-forest">Name</span>
                <input
                  value={ownerName}
                  onChange={(event) => setOwnerName(event.target.value)}
                  maxLength={60}
                  className={field}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[0.7rem] font-medium text-forest">Email</span>
                <input
                  type="email"
                  value={ownerEmail}
                  onChange={(event) => setOwnerEmail(event.target.value)}
                  maxLength={120}
                  className={field}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[0.7rem] font-medium text-forest">
                  New password (optional)
                </span>
                <input
                  type="password"
                  value={ownerPassword}
                  onChange={(event) => setOwnerPassword(event.target.value)}
                  placeholder="Leave blank to keep current password"
                  autoComplete="new-password"
                  className={field}
                />
                <span className="mt-1 flex items-center gap-1 text-[0.66rem] text-muted">
                  <KeyRound className="size-3" aria-hidden /> Changing it signs this owner account
                  out everywhere.
                </span>
              </label>
            </div>
            {ownerError && (
              <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
                {ownerError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setEditOwner(null)} className={chip}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingOwner}
                className="cursor-pointer rounded-full bg-forest px-4 py-2 text-[0.78rem] font-medium text-cream transition-colors hover:bg-pine disabled:opacity-50"
              >
                {savingOwner ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit worker modal */}
      {editWorker && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-forest/30 p-4 backdrop-blur-[2px] sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Edit worker account"
        >
          <form
            onSubmit={submitWorkerEdit}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-cream p-5 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl leading-tight text-forest">Edit worker account</h3>
                <p className="text-[0.74rem] text-muted">
                  {editWorker.name} (@{editWorker.username})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditWorker(null)}
                aria-label="Close"
                className="cursor-pointer rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[0.7rem] font-medium text-forest">Name</span>
                <input
                  value={workerName}
                  onChange={(event) => setWorkerName(event.target.value)}
                  maxLength={60}
                  className={field}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[0.7rem] font-medium text-forest">Username</span>
                <input
                  value={workerUsername}
                  onChange={(event) =>
                    setWorkerUsername(event.target.value.toLowerCase().replace(/\s+/g, ""))
                  }
                  maxLength={24}
                  className={field}
                />
              </label>
            </div>
            <div className="mt-4 rounded-xl border border-line bg-white/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[0.7rem] font-medium text-forest">
                  {resetMode ? "Reset password" : "Change password"}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setResetMode((value) => !value);
                    setCurrentPassword("");
                    setWorkerError(null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-clay/25 bg-white/70 px-2.5 py-1 text-[0.66rem] font-medium text-clay transition-colors hover:bg-blush/40"
                >
                  <KeyRound className="size-3" aria-hidden />
                  {resetMode ? "Use current password" : "Reset password"}
                </button>
              </div>
              <div className="mt-3 space-y-2.5">
                {!resetMode && (
                  <label className="block">
                    <span className="mb-1 block text-[0.68rem] text-muted">Current password</span>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(event) => setCurrentPassword(event.target.value)}
                      placeholder="Worker's current password"
                      autoComplete="off"
                      className={field}
                    />
                  </label>
                )}
                <div className={resetMode ? "" : "grid grid-cols-2 gap-2.5"}>
                  <label className="block">
                    <span className="mb-1 block text-[0.68rem] text-muted">New password</span>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(event) => setNewPassword(event.target.value)}
                      placeholder="At least 8 characters"
                      autoComplete="new-password"
                      className={field}
                    />
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[0.68rem] text-muted">
                      {resetMode ? "Confirm new password" : "Confirm"}
                    </span>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      placeholder="Repeat new password"
                      autoComplete="new-password"
                      className={field}
                    />
                  </label>
                </div>
              </div>
            </div>
            {workerError && (
              <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
                {workerError}
              </p>
            )}
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setEditWorker(null)} className={chip}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingWorker}
                className="cursor-pointer rounded-full bg-forest px-4 py-2 text-[0.78rem] font-medium text-cream transition-colors hover:bg-pine disabled:opacity-50"
              >
                {savingWorker ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete confirm modal */}
      {deleteFor && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-forest/30 p-6 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm remove account"
        >
          <div className="w-full max-w-sm rounded-2xl border border-line bg-cream p-5 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]">
            <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-clay uppercase">
              Confirm {deleteFor.type === "owner" ? "remove" : "delete"}
            </p>
            <h3 className="mt-1 font-display text-xl leading-tight text-forest">
              {deleteFor.type === "owner"
                ? `Remove owner account ${deleteFor.title}?`
                : `Delete login for ${deleteFor.title}?`}
            </h3>
            <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
              They can no longer sign in. Their sales, orders, expenses, credit and activity history
              are <span className="font-medium text-forest">kept</span>.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setDeleteFor(null)} className={chip}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                className="cursor-pointer rounded-full bg-clay px-5 py-2 text-[0.78rem] font-medium text-cream transition-colors hover:bg-ember"
              >
                {deleteFor.type === "owner" ? "Remove account" : "Delete login"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
