import { useState } from "react";
import { Eye, EyeOff, Package, ShieldCheck } from "lucide-react";
import logo from "../assets/logo.png";
import type { Role } from "../../../shared/types";
import { Button, Spinner } from "./ui";
import { cn } from "../lib/format";

function BrandPanel() {
  return (
    <div className="hidden w-[44%] shrink-0 flex-col justify-between bg-forest p-10 text-cream lg:flex">
      <div className="flex items-center gap-3">
        <img src={logo} alt="" className="size-11 rounded-full object-cover" />
        <div>
          <p className="font-display text-xl leading-none tracking-[-0.02em]">ECD World</p>
          <p className="mt-1 text-[0.55rem] font-semibold tracking-[0.28em] text-cream/50 uppercase">
            Manager
          </p>
        </div>
      </div>
      <div>
        <p className="font-display text-[2.4rem] leading-[1.08] tracking-[-0.02em]">
          Two roles,
          <br />
          one app.
        </p>
        <p className="mt-4 max-w-xs text-[0.86rem] leading-relaxed text-cream/60">
          The owner sees sales, profit and stock. The product manager adds and updates products.
          Each signs in with their own PIN.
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

export function SetupScreen({ onDone }: { onDone: () => void }) {
  const [ownerPin, setOwnerPin] = useState("");
  const [managerPin, setManagerPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    setError(null);
    setSaving(true);
    try {
      const result = await window.ecd.auth.setup({ ownerPin, managerPin });
      if (!result.ok) {
        setError(result.error ?? "Could not save the PINs.");
        return;
      }
      onDone();
    } finally {
      setSaving(false);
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
            First-time setup
          </p>
          <h1 className="mt-2 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            Set up two PINs
          </h1>
          <p className="mt-2 text-[0.86rem] leading-relaxed text-muted">
            The <span className="font-medium text-forest">owner PIN</span> unlocks the dashboard,
            orders, stock and profit. The <span className="font-medium text-forest">product manager PIN</span>{" "}
            only unlocks product management. You can change both later in Settings.
          </p>

          <div className="mt-7 space-y-4">
            <PinField id="setup-owner" label="Owner PIN" value={ownerPin} onChange={setOwnerPin} autoFocus />
            <PinField id="setup-manager" label="Product manager PIN" value={managerPin} onChange={setManagerPin} />
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-blush/50 px-4 py-2.5 text-[0.8rem] text-clay">
              {error}
            </p>
          )}

          <Button onClick={submit} disabled={saving} size="lg" className="mt-6 w-full">
            {saving && <Spinner />}
            Save PINs
          </Button>
          <p className="mt-3 text-center text-[0.7rem] text-muted">
            PINs are stored hashed on this PC only.
          </p>
        </div>
      </div>
    </div>
  );
}

export function LoginScreen({
  onLoggedIn,
  defaultWorkerName = "",
}: {
  onLoggedIn: (role: Role) => void;
  defaultWorkerName?: string;
}) {
  const [role, setRole] = useState<Role>("owner");
  const [pin, setPin] = useState("");
  const [name, setName] = useState(defaultWorkerName);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (!pin) {
      setError("Enter your PIN.");
      return;
    }
    if (role === "manager" && !name.trim()) {
      setError("Enter your name so the owner can see who made changes.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await window.ecd.auth.login({ role, pin, name: name.trim() });
      if (!result.ok) {
        setError(result.error ?? "Incorrect PIN.");
        setPin("");
        return;
      }
      onLoggedIn(role);
    } finally {
      setBusy(false);
    }
  };

  const roles: { id: Role; title: string; text: string; icon: typeof ShieldCheck }[] = [
    { id: "owner", title: "Owner", text: "Dashboard, sales, profit, stock, orders and settings.", icon: ShieldCheck },
    { id: "manager", title: "Product Manager", text: "Add and update products and stock levels only.", icon: Package },
  ];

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
            Sign in
          </p>
          <h1 className="mt-2 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            Who is using the app?
          </h1>

          <div className="mt-6 grid grid-cols-2 gap-3">
            {roles.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setRole(item.id);
                  setError(null);
                }}
                aria-pressed={role === item.id}
                className={cn(
                  "rounded-2xl border p-4 text-left transition-all",
                  role === item.id
                    ? "border-forest bg-white shadow-lift"
                    : "border-line bg-white/50 hover:border-forest/30 hover:bg-white/80",
                )}
              >
                <span
                  className={cn(
                    "flex size-9 items-center justify-center rounded-full",
                    role === item.id ? "bg-forest text-cream" : "bg-shell text-forest",
                  )}
                >
                  <item.icon className="size-4" />
                </span>
                <p className="mt-3 text-[0.88rem] font-medium text-forest">{item.title}</p>
                <p className="mt-1 text-[0.7rem] leading-snug text-muted">{item.text}</p>
              </button>
            ))}
          </div>

          {role === "manager" && (
            <div className="mt-5">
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
                className="w-full rounded-2xl border border-line bg-white/80 px-4 py-3 text-sm text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-forest focus:ring-2 focus:ring-forest/10"
              />
              <p className="mt-1 text-[0.68rem] text-muted">
                Shown to the owner in the activity feed — who added or changed what.
              </p>
            </div>
          )}

          <div className="mt-5">
            <PinField
              id="login-pin"
              label={`${role === "owner" ? "Owner" : "Product manager"} PIN`}
              value={pin}
              onChange={setPin}
              autoFocus
            />
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-blush/50 px-4 py-2.5 text-[0.8rem] text-clay">
              {error}
            </p>
          )}

          <Button onClick={submit} disabled={busy} size="lg" className="mt-5 w-full">
            {busy && <Spinner />}
            Sign in as {role === "owner" ? "Owner" : "Product Manager"}
          </Button>
          <p className="mt-3 text-center text-[0.7rem] text-muted">
            You will be asked again every time the app starts.
          </p>
        </div>
      </div>
    </div>
  );
}
