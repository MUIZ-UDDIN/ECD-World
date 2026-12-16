"use client";

import { useActionState, useState } from "react";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { ownerLoginAction, type OwnerLoginState } from "@/lib/owner-actions";

export function OwnerLoginForm() {
  const [state, action, pending] = useActionState<OwnerLoginState, FormData>(ownerLoginAction, null);
  const [show, setShow] = useState(false);

  return (
    <form action={action} className="mt-7 space-y-4">
      <div>
        <label htmlFor="owner-email" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
          Email
        </label>
        <input
          id="owner-email"
          name="email"
          type="email"
          autoComplete="username"
          required
          placeholder="owner@ecdworld.com"
          className="w-full rounded-2xl border border-line bg-white/70 px-4 py-3 text-sm text-ink transition-colors focus:border-forest focus:ring-2 focus:ring-forest/10 focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="owner-password" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
          Password
        </label>
        <div className="relative">
          <input
            id="owner-password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            required
            placeholder="••••••••••"
            className="w-full rounded-2xl border border-line bg-white/70 py-3 pr-12 pl-4 text-sm text-ink transition-colors focus:border-forest focus:ring-2 focus:ring-forest/10 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setShow((current) => !current)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      {state?.error && (
        <p role="alert" className="rounded-xl bg-blush/50 px-4 py-2.5 text-[0.8rem] text-clay">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-full bg-forest px-6 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-pine disabled:opacity-60"
      >
        {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
