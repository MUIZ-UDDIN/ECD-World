import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import logo from "../assets/logo.png";
import { Button, Spinner } from "./ui";

function BrandPanel() {
  return (
    <div className="hidden w-[44%] shrink-0 flex-col justify-between bg-forest p-10 text-cream lg:flex">
      <div className="flex items-center gap-3">
        <img src={logo} alt="" className="size-11 rounded-full object-cover" />
        <div>
          <p className="font-display text-xl leading-none tracking-[-0.02em]">ECD World</p>
          <p className="mt-1 text-[0.55rem] font-semibold tracking-[0.28em] text-cream/50 uppercase">
            Product manager
          </p>
        </div>
      </div>
      <div>
        <p className="font-display text-[2.4rem] leading-[1.08] tracking-[-0.02em]">
          Products,
          <br />
          ready for the website.
        </p>
        <p className="mt-4 max-w-xs text-[0.86rem] leading-relaxed text-cream/60">
          Add and update products, stock and photos. Every change syncs to the shop in real time.
        </p>
      </div>
      <p className="text-[0.7rem] text-cream/40">Jutial, Gilgit-Baltistan</p>
    </div>
  );
}

function PinField({
  id,
  label,
  value,
  onChange,
  placeholder,
  autoFocus,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label htmlFor={id} className="block">
      <span className="mb-1.5 block text-[0.72rem] font-medium text-forest">{label}</span>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          inputMode="numeric"
          autoComplete="off"
          maxLength={8}
          autoFocus={autoFocus}
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
          placeholder={placeholder ?? "4–8 digits"}
          className="w-full rounded-2xl border border-line bg-white/80 py-3 pr-12 pl-4 text-[1rem] tracking-[0.35em] text-ink outline-none transition-colors placeholder:tracking-normal placeholder:text-muted/50 focus:border-forest focus:ring-2 focus:ring-forest/10"
        />
        <button
          type="button"
          onClick={() => setVisible((current) => !current)}
          aria-label={visible ? "Hide PIN" : "Show PIN"}
          className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
    </label>
  );
}

export function LoginScreen({
  onLoggedIn,
  defaultWorkerName = "",
  hasPin,
}: {
  onLoggedIn: () => void;
  defaultWorkerName?: string;
  hasPin: boolean;
}) {
  const [pin, setPin] = useState("");
  const [name, setName] = useState(defaultWorkerName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!name.trim()) {
      setError("Enter your name so the owner can see who made changes.");
      return;
    }
    if (hasPin && !pin) {
      setError("Enter your PIN.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await window.ecd.auth.login({ name: name.trim(), pin: hasPin ? pin : "" });
      if (!result.ok) {
        setError(result.error ?? "Incorrect PIN.");
        setPin("");
        return;
      }
      onLoggedIn();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full">
      <BrandPanel />
      <div className="flex flex-1 items-center justify-center bg-cream p-8">
        <div className="w-full max-w-md">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <img src={logo} alt="" className="size-10 rounded-full object-cover" />
            <p className="font-display text-xl text-forest">ECD World Manager</p>
          </div>

          <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">
            Product manager
          </p>
          <h1 className="mt-2 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            Sign in to manage products
          </h1>

          <div className="mt-6">
            <label htmlFor="login-name" className="mb-1.5 block text-[0.72rem] font-medium text-forest">
              Your name
            </label>
            <input
              id="login-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder="e.g. Rashid"
              autoFocus
              className="w-full rounded-2xl border border-line bg-white/80 px-4 py-3 text-sm text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-forest focus:ring-2 focus:ring-forest/10"
            />
            <p className="mt-1 text-[0.68rem] text-muted">
              Shown to the owner in the activity feed — who added or changed what.
            </p>
          </div>

          {hasPin ? (
            <div className="mt-5">
              <PinField id="login-pin" label="PIN" value={pin} onChange={setPin} />
            </div>
          ) : (
            <p className="mt-5 rounded-2xl border border-line bg-white/60 px-4 py-3 text-[0.76rem] leading-relaxed text-muted">
              No PIN set yet — just enter your name to sign in. You can set a PIN afterwards from{" "}
              <span className="font-medium text-forest">Change PIN</span> in the sidebar.
            </p>
          )}

          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-blush/50 px-4 py-2.5 text-[0.8rem] text-clay">
              {error}
            </p>
          )}

          <Button onClick={submit} disabled={busy} size="lg" className="mt-5 w-full">
            {busy && <Spinner />}
            Sign in
          </Button>
          <p className="mt-3 text-center text-[0.7rem] text-muted">
            You&apos;ll be asked to sign in again next time the app opens. Minimizing keeps you
            signed in.
          </p>
        </div>
      </div>
    </div>
  );
}
