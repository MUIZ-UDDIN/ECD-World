"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  CircleUserRound,
  KeyRound,
  Pencil,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ownerCreateOwnerAccountAction,
  ownerDeleteOwnerAccountAction,
  ownerSetOwnerAccountActiveAction,
  ownerUpdateOwnerAccountAction,
} from "@/lib/owner-accounts-actions";

type OwnerItem = {
  id: string;
  name: string;
  email: string;
  active: boolean;
  lastLogin: string;
  isSelf: boolean;
};

const field =
  "w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.84rem] text-ink placeholder:text-muted/50 focus:border-forest focus:outline-none";
const chip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-line bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-forest transition-colors hover:border-forest/30 disabled:cursor-not-allowed disabled:opacity-40";
const dangerChip =
  "inline-flex cursor-pointer items-center gap-1 rounded-full border border-clay/25 bg-white/70 px-2.5 py-1.5 text-[0.7rem] font-medium text-clay transition-colors hover:bg-blush/40 disabled:cursor-not-allowed disabled:opacity-40";

export function OwnerAccountsManager({
  initialOwners,
  hideCreate = false,
}: {
  initialOwners: OwnerItem[];
  hideCreate?: boolean;
}) {
  const router = useRouter();
  const owners = initialOwners;
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [editFor, setEditFor] = useState<OwnerItem | null>(null);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteFor, setDeleteFor] = useState<OwnerItem | null>(null);

  const activeCount = owners.filter((owner) => owner.active).length;

  const createAccount = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setCreateError(null);
    setNotice(null);
    setActionError(null);
    setCreating(true);
    try {
      const result = await ownerCreateOwnerAccountAction({ name, email, password });
      if (!result.ok) {
        setCreateError(result.error ?? "Could not create the owner account.");
        return;
      }
      setNotice(`Owner account ${email.trim().toLowerCase()} created — it can sign in on the website and the desktop Owner tab.`);
      setName("");
      setEmail("");
      setPassword("");
      router.refresh();
    } finally {
      setCreating(false);
    }
  };

  const openEdit = (owner: OwnerItem) => {
    setEditFor(owner);
    setEditName(owner.name);
    setEditEmail(owner.email);
    setEditPassword("");
    setEditError(null);
  };

  const submitEdit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!editFor) return;
    setEditError(null);
    if (editPassword && editPassword.length < 8) {
      setEditError("Password must be at least 8 characters.");
      return;
    }
    setSavingEdit(true);
    try {
      const result = await ownerUpdateOwnerAccountAction({
        ownerId: editFor.id,
        name: editName,
        email: editEmail,
        newPassword: editPassword || undefined,
      });
      if (!result.ok) {
        setEditError(result.error ?? "Could not update the owner account.");
        return;
      }
      setEditFor(null);
      setNotice(
        editPassword
          ? "Owner account updated — password changed, existing sessions signed out."
          : "Owner account updated.",
      );
      router.refresh();
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleActive = async (owner: OwnerItem) => {
    setBusyId(owner.id);
    setActionError(null);
    setNotice(null);
    try {
      const result = await ownerSetOwnerAccountActiveAction(owner.id, !owner.active);
      if (!result.ok) {
        setActionError(result.error ?? "Could not update the owner account.");
        return;
      }
      setNotice(
        owner.active
          ? `${owner.email} paused — it can no longer sign in. History stays intact.`
          : `${owner.email} activated again.`,
      );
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
    setActionError(null);
    setNotice(null);
    try {
      const result = await ownerDeleteOwnerAccountAction(target.id);
      if (!result.ok) {
        setActionError(result.error ?? "Could not remove the owner account.");
        return;
      }
      setNotice(`${target.email} removed. Dashboard, orders, expenses and credit history were not touched.`);
      router.refresh();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <div className={hideCreate ? "mt-4" : "mt-4 grid gap-4 lg:grid-cols-[22rem_1fr]"}>
        {!hideCreate && (
        <form
          onSubmit={createAccount}
          className="h-fit rounded-2xl border border-line bg-white/70 p-4 sm:p-5"
        >
          <h3 className="flex items-center gap-2 text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
            <Plus className="size-3.5 text-clay" aria-hidden /> New owner account
          </h3>
          <div className="mt-3 space-y-3">
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">Name</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Shams"
                maxLength={60}
                autoComplete="off"
                className={field}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">Email</span>
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="owner@example.com"
                maxLength={120}
                autoComplete="off"
                required
                className={field}
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">Password</span>
              <input
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                maxLength={72}
                autoComplete="new-password"
                required
                className={field}
              />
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
            {creating ? "Creating…" : "Create owner account"}
          </button>
          <p className="mt-2 text-[0.68rem] leading-relaxed text-muted">
            Owner accounts can sign in on the website dashboard and the desktop app&apos;s Owner tab
            (Pricing &amp; profit).
          </p>
        </form>
        )}

        <div>
          {notice && (
            <p className="mb-3 flex items-start gap-2 rounded-xl border border-moss/30 bg-moss/10 px-3.5 py-2.5 text-[0.78rem] text-pine">
              <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
              {notice}
            </p>
          )}
          {actionError && (
            <p role="alert" className="mb-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
              {actionError}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Owner accounts · {owners.length}
            </h3>
            <span className="text-[0.7rem] text-muted">
              <span className="font-medium text-pine">{activeCount} active</span> ·{" "}
              {owners.length - activeCount} paused
            </span>
          </div>

          {owners.length === 0 ? (
            <div className="mt-3 rounded-2xl border border-dashed border-line bg-white/50 px-6 py-10 text-center">
              <p className="font-display text-lg text-forest">No owner accounts yet</p>
              <p className="mx-auto mt-2 max-w-sm text-[0.8rem] leading-relaxed text-muted">
                Use Create account above and choose Owner.
              </p>
            </div>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {owners.map((owner) => (
                <li key={owner.id} className="rounded-2xl border border-line bg-white/70 p-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-forest/10 text-forest">
                      <CircleUserRound className="size-5" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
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
                      <p className="mt-1 text-[0.68rem] text-muted">Last login: {owner.lastLogin}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(owner)}
                      disabled={busyId === owner.id}
                      className={chip}
                    >
                      <Pencil className="size-3.5" aria-hidden /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleActive(owner)}
                      disabled={busyId === owner.id || owner.isSelf}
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
                      onClick={() => setDeleteFor(owner)}
                      disabled={busyId === owner.id || owner.isSelf}
                      title={owner.isSelf ? "Sign in with another owner account to remove this one." : undefined}
                      className={dangerChip}
                    >
                      <Trash2 className="size-3.5" aria-hidden /> Remove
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
          aria-label="Edit owner account"
        >
          <form
            onSubmit={submitEdit}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-line bg-cream p-5 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-xl leading-tight text-forest">Edit owner account</h3>
                <p className="text-[0.74rem] text-muted">{editFor.email}</p>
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
                  className={field}
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[0.7rem] font-medium text-forest">Email</span>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(event) => setEditEmail(event.target.value)}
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
                  value={editPassword}
                  onChange={(event) => setEditPassword(event.target.value)}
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
          aria-label="Confirm remove owner account"
        >
          <div className="w-full max-w-sm rounded-2xl border border-line bg-cream p-5 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]">
            <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-clay uppercase">
              Confirm remove
            </p>
            <h3 className="mt-1 font-display text-xl leading-tight text-forest">
              Remove owner account {deleteFor.email}?
            </h3>
            <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
              This owner can no longer sign in to the dashboard or desktop Owner mode. Orders,
              expenses, credit and activity history are <span className="font-medium text-forest">kept</span>.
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
                Remove account
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
