import { useState } from "react";
import { KeyRound, X } from "lucide-react";
import { Button, Field, Input, Spinner } from "./ui";

export default function ChangePinModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const digits = (value: string) => value.replace(/\D/g, "").slice(0, 8);

  const submit = async () => {
    setError(null);
    if (!currentPin) {
      setError("Enter your current PIN.");
      return;
    }
    if (!/^\d{4,8}$/.test(newPin)) {
      setError("New PIN must be 4 to 8 digits.");
      return;
    }
    if (newPin !== confirmPin) {
      setError("New PINs don't match.");
      return;
    }
    setSaving(true);
    try {
      const result = await window.ecd.auth.changePin({ currentPin, newPin });
      if (!result.ok) {
        setError(result.error ?? "Could not change the PIN.");
        return;
      }
      onDone("PIN updated.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-forest/25 p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Change PIN"
    >
      <div className="w-full max-w-sm rounded-2xl border border-line bg-cream p-6 shadow-[0_30px_80px_-30px_rgba(27,58,44,0.55)]">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-full bg-shell text-forest">
              <KeyRound className="size-4" aria-hidden />
            </span>
            <div>
              <h2 className="font-display text-xl leading-tight text-forest">Change PIN</h2>
              <p className="text-[0.74rem] text-muted">Used to sign in on this PC.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="mt-5 space-y-3.5">
          <Field label="Current PIN">
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={currentPin}
              onChange={(event) => setCurrentPin(digits(event.target.value))}
              placeholder="Your current PIN"
            />
          </Field>
          <Field label="New PIN" hint="4 to 8 digits">
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={newPin}
              onChange={(event) => setNewPin(digits(event.target.value))}
              placeholder="New PIN"
            />
          </Field>
          <Field label="Confirm new PIN">
            <Input
              type="password"
              inputMode="numeric"
              autoComplete="off"
              maxLength={8}
              value={confirmPin}
              onChange={(event) => setConfirmPin(digits(event.target.value))}
              placeholder="Repeat new PIN"
            />
          </Field>
        </div>

        {error && (
          <p role="alert" className="mt-4 rounded-xl bg-blush/50 px-4 py-2.5 text-[0.8rem] text-clay">
            {error}
          </p>
        )}

        <div className="mt-5 flex items-center justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void submit()} disabled={saving}>
            {saving && <Spinner />}
            Save PIN
          </Button>
        </div>
      </div>
    </div>
  );
}
