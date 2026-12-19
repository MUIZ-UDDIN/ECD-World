"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Activity,
  Check,
  CircleUserRound,
  Eye,
  EyeOff,
  KeyRound,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ownerCreateStaffAction,
  ownerDeleteStaffAction,
  ownerSetStaffActiveAction,
  ownerUpdateStaffAction,
} from "@/lib/owner-staff-actions";

type StaffItem = {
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

const field =
  "w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.84rem] text-ink placeholder:text-muted/50 focus:border-forest focus:outline-none";
const chip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-forest transition-colors hover:border-forest/30 disabled:cursor-not-allowed disabled:opacity-40";
const dangerChip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-clay/25 bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-clay transition-colors hover:bg-blush/40 disabled:cursor-not-allowed disabled:opacity-40";

export function TeamManager({
  initialStaff,
  hideCreate = false,
}: {
  initialStaff: StaffItem[];
  hideCreate?: boolean;
}) {
  const router = useRouter();
  const staff = initialStaff;
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [editFor, setEditFor] = useState<StaffItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetMode, setResetMode] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteFor, setDeleteFor] = useState<StaffItem | null>(null);

  const onlineCount = staff.filter((member) => member.online).length;

  const createAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    setNotice(null);
    setCreating(true);
    try {
      const result = await ownerCreateStaffAction({ name, username, password });
      if (!result.ok) {
        setCreateError(result.error ?? "Could not create the account.");
        return;
      }
      setNotice(
        `Account @${username.trim().toLowerCase()} created — share the username and password with the worker.`,
      );
      setName("");
      setUsername("");
      setPassword("");
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  const toggleActive = async (member: StaffItem) => {
    setBusyId(member.id);
    try {
      await ownerSetStaffActiveAction(member.id, !member.active);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const openEdit = (member: StaffItem) => {
    setEditFor(member);
    setEditName(member.name);
    setEditUsername(member.username);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setResetMode(false);
    setEditError(null);
  };

  const submitEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editFor) return;
    setEditError(null);

    const wantingPassword = Boolean(newPassword || confirmPassword || currentPassword || resetMode);
    if (wantingPassword) {
      if (!newPassword) {
        setEditError("Enter a new password (or clear the password fields to keep it unchanged).");
        return;
      }
      if (newPassword.length < 8) {
        setEditError("Password must be at least 8 characters.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setEditError("New passwords don't match.");
        return;
      }
      if (!resetMode && !currentPassword) {
        setEditError("Enter the current password, or use Reset password if it was forgotten.");
        return;
      }
    }

    setSavingEdit(true);
    try {
      const result = await ownerUpdateStaffAction({
        staffId: editFor.id,
        name: editName,
        username: editUsername,
        currentPassword: resetMode ? undefined : currentPassword || undefined,
        newPassword: newPassword || undefined,
        resetPassword: resetMode && Boolean(newPassword),
      });
      if (!result.ok) {
        setEditError(result.error ?? "Could not update the account.");
        return;
      }
      setNotice(
        newPassword
          ? `Account updated for @${editUsername.trim().toLowerCase()} — password ${resetMode ? "reset" : "changed"}.`
          : `Account updated for @${editUsername.trim().toLowerCase()}.`,
      );
      setEditFor(null);
      router.refresh();
    } finally {
      setSavingEdit(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteFor) return;
    const target = deleteFor;
    setDeleteFor(null);
    setBusyId(target.id);
    try {
      await ownerDeleteStaffAction(target.id);
      setNotice(
        `Login for @${target.username} deleted. Their activity and sales history is still on the dashboard.`,
      );
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className={hideCreate ? "mt-4" : "mt-5 grid gap-4 lg:grid-cols-[22rem_1fr]"}>
        {!hideCreate && (
        <form
          onSubmit={createAccount}
          className="h-fit rounded-2xl border border-line bg-white/70 p-4 sm:p-5"
        >
          <h2 className="flex items-center gap-2 text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
            <Plus className="size-3.5 text-clay" aria-hidden /> New worker account
          </h2>
          <div className="mt-3 space-y-3">
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">Name</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Rashid"
                maxLength={60}
                autoComplete="off"
                className={field}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">Username</span>
              <input
                value={username}
                onChange={(event) => setUsername(event.target.value.toLowerCase().replace(/\s+/g, ""))}
                placeholder="e.g. rashid"
                maxLength={24}
                autoCapitalize="none"
                autoComplete="off"
                className={field}
              />
              <span className="mt-1 block text-[0.66rem] text-muted">
                3–24 characters: letters, numbers, dot, dash or underscore.
              </span>
            </label>
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">Password</span>
              <span className="relative block">
                <input
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  className={cn(field, "pr-11")}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((value) => !value)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
                >
                  {showPassword ? (
                    <EyeOff className="size-4" aria-hidden />
                  ) : (
                    <Eye className="size-4" aria-hidden />
                  )}
                </button>
              </span>
            </label>
          </div>
          {createError && (
            <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
              {createError}
            </p>
          )}
          <button
            type="submit"
            disabled={creating}
            className="mt-4 flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-forest px-4 py-2.5 text-[0.8rem] font-medium text-cream transition-colors hover:bg-pine disabled:opacity-50"
          >
            <Plus className="size-4" aria-hidden />
            {creating ? "Creating…" : "Create account"}
          </button>
          <p className="mt-2 text-[0.68rem] leading-relaxed text-muted">
            The worker signs in on the desktop app with this username and password.
          </p>
        </form>
        )}

        <div>
          {notice && (
            <p className="mb-3 flex items-start gap-2 rounded-xl border border-moss/30 bg-moss/10 px-3.5 py-2.5 text-[0.78rem] text-pine">
              <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
              {notice}
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Worker accounts · {staff.length}
            </h2>
            <span className="text-[0.7rem] text-muted">
              <span className="font-medium text-pine">{onlineCount} online</span> ·{" "}
              {staff.length - onlineCount} offline
            </span>
          </div>

          {staff.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-10 text-center">
              <p className="font-display text-lg text-forest">No worker accounts yet</p>
              <p className="mx-auto mt-2 max-w-sm text-[0.8rem] leading-relaxed text-muted">
                Use Create account above and choose Product manager — they will use the username
                and password to sign in on the desktop app.
              </p>
            </div>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {staff.map((member) => (
                <li
                  key={member.id}
                  className={cn(
                    "rounded-2xl border border-line bg-white/70 p-4",
                    member.online && "border-moss/35",
                  )}
                >
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="relative flex size-10 shrink-0 items-center justify-center rounded-full bg-shell text-[0.72rem] font-semibold text-forest uppercase">
                      {member.name.slice(0, 2)}
                      <span
                        className={cn(
                          "absolute -right-0.5 -bottom-0.5 size-3 rounded-full ring-2 ring-white",
                          member.online
                            ? "bg-[#3f8f5f]"
                            : member.active
                              ? "bg-taupe"
                              : "bg-clay/60",
                        )}
                        aria-hidden
                      />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="text-[0.86rem] font-medium text-ink">{member.name}</p>
                        <span className="text-[0.74rem] text-muted">@{member.username}</span>
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[0.6rem] font-medium",
                            member.online
                              ? "border-moss/30 bg-moss/15 text-pine"
                              : "border-line bg-shell text-muted",
                          )}
                        >
                          {member.online ? "Online" : "Offline"}
                        </span>
                        {!member.active && (
                          <span className="rounded-full border border-clay/25 bg-blush/40 px-2 py-0.5 text-[0.6rem] font-medium text-clay">
                            Paused
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[0.68rem] text-muted">
                        Last login: {member.lastLogin} · Last seen: {member.lastSeen}
                      </p>
                      <p className="mt-1 text-[0.68rem] text-muted">
                        <span className="font-medium text-forest">{member.actions}</span>{" "}
                        {member.actions === 1 ? "action" : "actions"} ·{" "}
                        <span className="font-medium text-forest">{member.salesCount}</span>{" "}
                        {member.salesCount === 1 ? "shop sale" : "shop sales"} ·{" "}
                        {member.salesTotalLabel}
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(member)}
                      disabled={busyId === member.id}
                      className={chip}
                    >
                      <Pencil className="size-3.5" aria-hidden /> Edit
                    </button>
                    <Link prefetch={false} href={`/owner/activity?member=${member.id}`} className={chip}>
                      <Activity className="size-3.5" aria-hidden /> View activity
                    </Link>
                    <button
                      type="button"
                      onClick={() => void toggleActive(member)}
                      disabled={busyId === member.id}
                      className={chip}
                    >
                      {member.active ? (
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
                      onClick={() => setDeleteFor(member)}
                      disabled={busyId === member.id}
                      className={dangerChip}
                    >
                      <Trash2 className="size-3.5" aria-hidden /> Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {editFor && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-forest/30 p-4 backdrop-blur-[2px] sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Edit team account"
        >
          <form
            onSubmit={submitEdit}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-cream p-5 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-shell text-forest">
                  <Pencil className="size-4" aria-hidden />
                </span>
                <div>
                  <h3 className="font-display text-xl leading-tight text-forest">Edit account</h3>
                  <p className="text-[0.74rem] text-muted">
                    {editFor.name} (@{editFor.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditFor(null)}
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
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  maxLength={60}
                  autoComplete="off"
                  className={field}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[0.7rem] font-medium text-forest">Username</span>
                <input
                  value={editUsername}
                  onChange={(event) =>
                    setEditUsername(event.target.value.toLowerCase().replace(/\s+/g, ""))
                  }
                  maxLength={24}
                  autoCapitalize="none"
                  autoComplete="off"
                  className={field}
                />
              </label>
            </div>

            <div className="mt-4 rounded-xl border border-line bg-white/60 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[0.7rem] font-medium text-forest">
                  {resetMode ? "Reset password" : "Change password"}
                </p>
                {resetMode ? (
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(false);
                      setEditError(null);
                    }}
                    className="cursor-pointer text-[0.68rem] font-medium text-forest underline-offset-2 hover:text-clay hover:underline"
                  >
                    I know the current password
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setResetMode(true);
                      setCurrentPassword("");
                      setEditError(null);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-clay/25 bg-white/70 px-2.5 py-1 text-[0.66rem] font-medium text-clay transition-colors hover:bg-blush/40"
                  >
                    <KeyRound className="size-3" aria-hidden /> Reset password
                  </button>
                )}
              </div>

              {resetMode ? (
                <p className="mt-2 rounded-lg bg-clay/8 px-2.5 py-2 text-[0.68rem] leading-relaxed text-clay">
                  Forgot the current password? Just enter the new password twice — the current
                  password is not needed.
                </p>
              ) : (
                <p className="mt-1.5 text-[0.66rem] leading-relaxed text-muted">
                  Leave password fields blank to keep the current password. To change it, enter the
                  current password and the new one.
                </p>
              )}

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

            {editError && (
              <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
                {editError}
              </p>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setEditFor(null)} className={chip}>
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="cursor-pointer rounded-full bg-forest px-4 py-2 text-[0.78rem] font-medium text-cream transition-colors hover:bg-pine disabled:opacity-50"
              >
                {savingEdit ? "Saving…" : "Save changes"}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteFor && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-forest/30 p-6 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm delete staff"
        >
          <div className="w-full max-w-sm rounded-2xl border border-line bg-cream p-5 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]">
            <div className="flex items-start gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blush/60 text-clay">
                <CircleUserRound className="size-4" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-clay uppercase">
                  Confirm delete
                </p>
                <h3 className="mt-0.5 font-display text-xl leading-tight text-forest">
                  Delete login for {deleteFor.name} (@{deleteFor.username})?
                </h3>
                <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
                  They will be signed out and can no longer sign in. Their shop sales and activity
                  history are <span className="font-medium text-forest">kept</span> — you can still
                  see everything on the dashboard.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2">
              <button type="button" onClick={() => setDeleteFor(null)} className={chip}>
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void confirmDelete()}
                className="cursor-pointer rounded-full bg-clay px-5 py-2 text-[0.78rem] font-medium text-cream transition-colors hover:bg-ember"
              >
                Delete login
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

