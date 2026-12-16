"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CircleUserRound,
  Eye,
  EyeOff,
  KeyRound,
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
  ownerResetStaffPasswordAction,
  ownerSetStaffActiveAction,
} from "@/lib/owner-staff-actions";

type StaffItem = {
  id: string;
  name: string;
  username: string;
  active: boolean;
  online: boolean;
  lastLogin: string;
  lastSeen: string;
};

const field =
  "w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.84rem] text-ink placeholder:text-muted/50 focus:border-forest focus:outline-none";
const chip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-forest transition-colors hover:border-forest/30 disabled:cursor-not-allowed disabled:opacity-40";
const dangerChip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-clay/25 bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-clay transition-colors hover:bg-blush/40 disabled:cursor-not-allowed disabled:opacity-40";

export function TeamManager({ initialStaff }: { initialStaff: StaffItem[] }) {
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

  const [resetFor, setResetFor] = useState<StaffItem | null>(null);
  const [resetPassword, setResetPassword] = useState("");
  const [resetError, setResetError] = useState<string | null>(null);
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
      setNotice(`Account @${username.trim().toLowerCase()} created — share the username and password with the worker.`);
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

  const submitReset = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!resetFor) return;
    setResetError(null);
    setBusyId(resetFor.id);
    try {
      const result = await ownerResetStaffPasswordAction(resetFor.id, resetPassword);
      if (!result.ok) {
        setResetError(result.error ?? "Could not update the password.");
        return;
      }
      setNotice(`Password updated for @${resetFor.username}.`);
      setResetFor(null);
      setResetPassword("");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteFor) return;
    const target = deleteFor;
    setDeleteFor(null);
    setBusyId(target.id);
    try {
      await ownerDeleteStaffAction(target.id);
      setNotice(`Account @${target.username} deleted.`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className="mt-5 grid gap-4 lg:grid-cols-[22rem_1fr]">
        <form
          onSubmit={createAccount}
          className="h-fit rounded-2xl border border-line bg-white/70 p-4 sm:p-5"
        >
          <h2 className="flex items-center gap-2 text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
            <Plus className="size-3.5 text-clay" aria-hidden /> New account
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
                  placeholder="At least 6 characters"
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

        <div>
          {notice && (
            <p className="mb-3 flex items-start gap-2 rounded-xl border border-moss/30 bg-moss/10 px-3.5 py-2.5 text-[0.78rem] text-pine">
              <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
              {notice}
            </p>
          )}

          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Accounts · {staff.length}
            </h2>
            <span className="text-[0.7rem] text-muted">
              <span className="font-medium text-pine">{onlineCount} online</span> · {staff.length - onlineCount} offline
            </span>
          </div>

          {staff.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-10 text-center">
              <p className="font-display text-lg text-forest">No accounts yet</p>
              <p className="mx-auto mt-2 max-w-sm text-[0.8rem] leading-relaxed text-muted">
                Create the first username and password on the left — the product manager will use
                them to sign in on the desktop app.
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
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setResetFor(member);
                        setResetPassword("");
                        setResetError(null);
                      }}
                      disabled={busyId === member.id}
                      className={chip}
                    >
                      <KeyRound className="size-3.5" aria-hidden /> Reset password
                    </button>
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

      {resetFor && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-forest/30 p-6 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Reset staff password"
        >
          <form
            onSubmit={submitReset}
            className="w-full max-w-sm rounded-2xl border border-line bg-cream p-5 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex size-10 items-center justify-center rounded-full bg-shell text-forest">
                  <KeyRound className="size-4" aria-hidden />
                </span>
                <div>
                  <h3 className="font-display text-xl leading-tight text-forest">Reset password</h3>
                  <p className="text-[0.74rem] text-muted">
                    For {resetFor.name} (@{resetFor.username})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetFor(null)}
                aria-label="Close"
                className="cursor-pointer rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            <label className="mt-4 block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">New password</span>
              <input
                type="text"
                value={resetPassword}
                onChange={(event) => setResetPassword(event.target.value)}
                placeholder="At least 6 characters"
                autoComplete="new-password"
                className={field}
              />
            </label>
            {resetError && (
              <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
                {resetError}
              </p>
            )}
            <p className="mt-2 text-[0.68rem] leading-relaxed text-muted">
              Share the new password with the worker — they&apos;ll use it next time they sign in.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResetFor(null)}
                className={chip}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === resetFor.id}
                className="cursor-pointer rounded-full bg-forest px-4 py-2 text-[0.78rem] font-medium text-cream transition-colors hover:bg-pine disabled:opacity-50"
              >
                Save password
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
                  Delete {deleteFor.name} (@{deleteFor.username})?
                </h3>
                <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
                  They will be signed out and can no longer sign in on the desktop app. Activity
                  history stays intact.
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
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
