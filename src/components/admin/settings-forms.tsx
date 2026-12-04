"use client";

import { useActionState } from "react";
import { Check, Loader2 } from "lucide-react";
import { PasswordInput } from "@/components/password-input";
import {
  changePasswordAction,
  saveSettingsAction,
  type ActionState,
} from "@/lib/admin-actions";

function Feedback({ state }: { state: ActionState }) {
  if (!state) return null;
  if (state.error) {
    return (
      <p role="alert" className="rounded-xl bg-blush/50 px-3.5 py-2.5 text-[0.78rem] text-clay">
        {state.error}
      </p>
    );
  }
  if (state.success) {
    return (
      <p className="flex items-center gap-1.5 rounded-xl bg-moss/10 px-3.5 py-2.5 text-[0.78rem] text-pine">
        <Check className="size-3.5" aria-hidden />
        {state.success}
      </p>
    );
  }
  return null;
}

export function SettingsForm({ settings }: { settings: Record<string, string> }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    saveSettingsAction,
    null,
  );

  return (
    <form action={action} className="space-y-4 rounded-2xl border border-line bg-white/70 p-5">
      <div>
        <label htmlFor="whatsappNumber" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
          WhatsApp number
        </label>
        <input
          id="whatsappNumber"
          name="whatsappNumber"
          defaultValue={settings.whatsappNumber ?? ""}
          placeholder="923001234567"
          className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:ring-2 focus:ring-forest/10 focus:outline-none"
        />
        <p className="mt-1 text-[0.68rem] text-muted">
          Country code, no plus or spaces. Used for every WhatsApp link on the site.
        </p>
      </div>

      <div>
        <label htmlFor="email" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
          Contact email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          defaultValue={settings.email ?? ""}
          className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="phone" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
          Phone (shown on the site)
        </label>
        <input
          id="phone"
          name="phone"
          defaultValue={settings.phone ?? ""}
          placeholder="0179 2088814"
          className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
        />
      </div>

      <div>
        <label htmlFor="announcement" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
          Announcement bar
        </label>
        <input
          id="announcement"
          name="announcement"
          defaultValue={settings.announcement ?? ""}
          className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
        />
        <p className="mt-1 text-[0.68rem] text-muted">Shown in the dark strip above the header.</p>
      </div>

      <div>
        <label
          htmlFor="freeDeliveryThreshold"
          className="mb-1.5 block text-[0.72rem] font-medium text-forest"
        >
          Free delivery over (PKR)
        </label>
        <input
          id="freeDeliveryThreshold"
          name="freeDeliveryThreshold"
          inputMode="numeric"
          defaultValue={settings.freeDeliveryThreshold ?? ""}
          className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
        />
      </div>

      <Feedback state={state} />

      <button
        type="submit"
        disabled={pending}
        className="flex items-center gap-2 rounded-full bg-forest px-5 py-2.5 text-[0.82rem] font-medium text-cream hover:bg-pine disabled:opacity-60"
      >
        {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
        Save settings
      </button>
    </form>
  );
}

export function PasswordForm() {
  const [state, action, pending] = useActionState<ActionState, FormData>(
    changePasswordAction,
    null,
  );

  return (
    <form action={action} className="space-y-4 rounded-2xl border border-line bg-white/70 p-5">
      <div>
        <label htmlFor="current" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
          Current password
        </label>
        <PasswordInput
          id="current"
          name="current"
          autoComplete="current-password"
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="next" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
            New password
          </label>
          <PasswordInput
            id="next"
            name="next"
            autoComplete="new-password"
          />
        </div>
        <div>
          <label htmlFor="confirm" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
            Confirm
          </label>
          <PasswordInput
            id="confirm"
            name="confirm"
            autoComplete="new-password"
          />
        </div>
      </div>

      <Feedback state={state} />

      <button
        type="submit"
        disabled={pending}
        className="flex items-center gap-2 rounded-full border border-forest/20 px-5 py-2.5 text-[0.82rem] font-medium text-forest hover:border-forest/40 hover:bg-shell disabled:opacity-60"
      >
        {pending && <Loader2 className="size-3.5 animate-spin" aria-hidden />}
        Change password
      </button>
    </form>
  );
}
