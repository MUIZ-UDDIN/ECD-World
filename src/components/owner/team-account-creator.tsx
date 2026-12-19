"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check, Eye, EyeOff, Plus, ShieldCheck, UserRound, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { ownerCreateOwnerAccountAction } from "@/lib/owner-accounts-actions";
import { ownerCreateStaffAction } from "@/lib/owner-staff-actions";

type Mode = "staff" | "owner";

const field =
  "w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.84rem] text-ink placeholder:text-muted/50 focus:border-forest focus:outline-none";

/**
 * One create-account card for both account types. Toggle Product manager /
 * Owner instead of having two separate creation forms.
 */
export function TeamAccountCreator() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("staff");
  const [name, setName] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const switchMode = (next: Mode) => {
    setMode(next);
    setError(null);
    setNotice(null);
    setIdentifier("");
    setPassword("");
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const result =
        mode === "owner"
          ? await ownerCreateOwnerAccountAction({
              name,
              email: identifier,
              password,
            })
          : await ownerCreateStaffAction({
              name,
              username: identifier,
              password,
            });
      if (!result.ok) {
        setError(result.error ?? "Could not create the account.");
        return;
      }
      setNotice(
        mode === "owner"
          ? `Owner account ${identifier.trim().toLowerCase()} created — it can sign in on the website dashboard and desktop Owner tab.`
          : `Product manager @${identifier.trim().toLowerCase()} created — they can sign in on the desktop app's Product manager tab.`,
      );
      setName("");
      setIdentifier("");
      setPassword("");
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-6 rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 font-display text-xl leading-tight text-forest">
            <Plus className="size-4 text-clay" aria-hidden /> Create account
          </h2>
          <p className="mt-0.5 text-[0.72rem] text-muted">
            Switch the toggle to create either a Product manager login or an Owner login.
          </p>
        </div>
        <div
          className="grid grid-cols-2 gap-1 rounded-full border border-line bg-cream/60 p-1"
          role="tablist"
          aria-label="Account type to create"
        >
          {(
            [
              ["staff", "Product manager", Users],
              ["owner", "Owner", ShieldCheck],
            ] as const
          ).map(([value, label, Icon]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={mode === value}
              onClick={() => switchMode(value)}
              className={cn(
                "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 py-1.5 text-[0.76rem] font-medium transition-colors",
                mode === value ? "bg-forest text-cream" : "text-muted hover:text-forest",
              )}
            >
              <Icon className="size-3.5" aria-hidden />
              {label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={submit} className="mt-4">
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
          <label className="block">
            <span className="mb-1 block text-[0.7rem] font-medium text-forest">Name</span>
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder={mode === "owner" ? "e.g. Shams" : "e.g. Rashid"}
              maxLength={60}
              autoComplete="off"
              className={field}
            />
          </label>

          {mode === "owner" ? (
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">Email</span>
              <input
                type="email"
                value={identifier}
                onChange={(event) => setIdentifier(event.target.value)}
                placeholder="owner@example.com"
                maxLength={120}
                autoComplete="off"
                required
                className={field}
              />
            </label>
          ) : (
            <label className="block">
              <span className="mb-1 block text-[0.7rem] font-medium text-forest">Username</span>
              <input
                value={identifier}
                onChange={(event) =>
                  setIdentifier(event.target.value.toLowerCase().replace(/\s+/g, ""))
                }
                placeholder="e.g. rashid"
                maxLength={24}
                autoCapitalize="none"
                autoComplete="off"
                required
                className={field}
              />
              <span className="mt-1 block text-[0.64rem] text-muted">
                3–24 characters: letters, numbers, dot, dash or underscore.
              </span>
            </label>
          )}

          <label className="block">
            <span className="mb-1 block text-[0.7rem] font-medium text-forest">Password</span>
            <span className="relative block">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 8 characters"
                maxLength={72}
                autoComplete="new-password"
                required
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

          <button
            type="submit"
            disabled={busy}
            className="inline-flex h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-forest px-5 text-[0.8rem] font-medium text-cream transition-colors hover:bg-pine disabled:opacity-50"
          >
            {busy ? (
              "Creating…"
            ) : (
              <>
                <Plus className="size-4" aria-hidden />
                {mode === "owner" ? "Create owner" : "Create product manager"}
              </>
            )}
          </button>
        </div>

        <p className="mt-2 flex items-start gap-1.5 text-[0.68rem] leading-relaxed text-muted">
          {mode === "owner" ? (
            <>
              <ShieldCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Owner accounts can sign in on the website dashboard and the desktop app&apos;s Owner tab
              (Pricing &amp; profit).
            </>
          ) : (
            <>
              <UserRound className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              Product managers use their username and password on the desktop app&apos;s Product
              manager tab.
            </>
          )}
        </p>

        {error && (
          <p role="alert" className="mt-3 rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
            {error}
          </p>
        )}
        {notice && (
          <p className="mt-3 flex items-start gap-2 rounded-xl border border-moss/30 bg-moss/10 px-3.5 py-2.5 text-[0.78rem] text-pine">
            <Check className="mt-0.5 size-4 shrink-0" aria-hidden />
            {notice}
          </p>
        )}
      </form>
    </section>
  );
}
