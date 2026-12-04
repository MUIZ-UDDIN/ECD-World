"use client";

import { useActionState } from "react";
import { Loader2, Lock } from "lucide-react";
import { loginAction, type ActionState } from "@/lib/admin-actions";

export function LoginForm({ next }: { next: string }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(loginAction, null);

  return (
    <form action={action} className="mt-8 space-y-4">
      <input type="hidden" name="next" value={next} />

      <div>
        <label htmlFor="email" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          required
          defaultValue=""
          className="w-full rounded-2xl border border-line bg-white/70 px-4 py-3 text-sm text-ink transition-colors focus:border-forest focus:ring-2 focus:ring-forest/10 focus:outline-none"
          placeholder="admin@ecdworld.com"
        />
      </div>

      <div>
        <label htmlFor="password" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
          Password
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          className="w-full rounded-2xl border border-line bg-white/70 px-4 py-3 text-sm text-ink transition-colors focus:border-forest focus:ring-2 focus:ring-forest/10 focus:outline-none"
          placeholder="••••••••••"
        />
      </div>

      {state?.error && (
        <p role="alert" className="rounded-xl bg-blush/50 px-4 py-2.5 text-[0.78rem] text-clay">
          {state.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pending}
        className="flex w-full items-center justify-center gap-2 rounded-full bg-forest px-6 py-3.5 text-sm font-medium text-cream transition-colors hover:bg-pine disabled:opacity-60"
      >
        {pending ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Lock className="size-4" aria-hidden />
        )}
        {pending ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
