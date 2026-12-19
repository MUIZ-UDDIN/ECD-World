import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import logo from "../assets/logo.png";
import type { AuthRole, Staff } from "../../../shared/types";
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
            Shop workspace
          </p>
        </div>
      </div>
      <div>
        <p className="font-display text-[2.4rem] leading-[1.08] tracking-[-0.02em]">
          Products,
          <br />
          sales &amp; profit.
        </p>
        <p className="mt-4 max-w-xs text-[0.86rem] leading-relaxed text-cream/60">
          Product managers record sales, credit and stock. The owner signs in separately to set
          buying and selling rates and see profit.
        </p>
      </div>
      <p className="text-[0.7rem] text-cream/40">Jutial, Gilgit-Baltistan</p>
    </div>
  );
}

export function LoginScreen({
  onLoggedIn,
  notice,
}: {
  onLoggedIn: (staff: Staff, role: AuthRole) => void;
  notice?: string | null;
}) {
  const [mode, setMode] = useState<AuthRole>("staff");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: AuthRole) => {
    setMode(next);
    setError(null);
    setPassword("");
  };

  const submit = async () => {
    if (!username.trim()) {
      setError(mode === "owner" ? "Enter your owner email." : "Enter your username.");
      return;
    }
    if (!password) {
      setError("Enter your password.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await window.ecd.auth.login({
        username: username.trim(),
        password,
        role: mode,
      });
      if (!result.ok) {
        setError(result.error ?? "Invalid details.");
        setPassword("");
        return;
      }
      onLoggedIn(
        result.staff ?? { id: "", name: mode === "owner" ? "Owner" : username.trim(), username: username.trim() },
        result.role ?? mode,
      );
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
            {mode === "owner" ? "Owner workspace" : "Product manager"}
          </p>
          <h1 className="mt-2 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            {mode === "owner" ? "Owner sign in" : "Sign in to the shop app"}
          </h1>
          <p className="mt-2 text-[0.84rem] leading-relaxed text-muted">
            {mode === "owner"
              ? "Enter the owner password to set buying and selling rates and see profit."
              : "Use the username and password the owner created for you on the online dashboard."}
          </p>

          <div
            className="mt-6 grid grid-cols-2 gap-1.5 rounded-full border border-line bg-white/60 p-1"
            role="tablist"
            aria-label="Sign in as"
          >
            {(
              [
                ["staff", "Product manager"],
                ["owner", "Owner"],
              ] as [AuthRole, string][]
            ).map(([role, label]) => (
              <button
                key={role}
                type="button"
                role="tab"
                aria-selected={mode === role}
                onClick={() => switchMode(role)}
                className={cn(
                  "rounded-full px-4 py-2 text-[0.8rem] font-medium transition-colors",
                  mode === role
                    ? "bg-forest text-cream"
                    : "text-muted hover:text-forest",
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {notice && !error && (
            <p className="mt-5 rounded-2xl border border-clay/25 bg-blush/40 px-4 py-3 text-[0.8rem] leading-relaxed text-clay">
              {notice}
            </p>
          )}

          <div className="mt-5">
            <label
              htmlFor="login-username"
              className="mb-1.5 block text-[0.72rem] font-medium text-forest"
            >
              {mode === "owner" ? "Owner email" : "Username"}
            </label>
            <input
              id="login-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              maxLength={mode === "owner" ? 120 : 24}
              autoComplete="username"
              autoCapitalize="none"
              autoFocus
              placeholder={mode === "owner" ? "owner@ecdworld.com" : "e.g. rashid"}
              className="w-full rounded-2xl border border-line bg-white/80 px-4 py-3 text-sm text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-forest focus:ring-2 focus:ring-forest/10"
            />
          </div>

          <div className="mt-4">
            <label
              htmlFor="login-password"
              className="mb-1.5 block text-[0.72rem] font-medium text-forest"
            >
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={visible ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                maxLength={72}
                autoComplete="current-password"
                placeholder="Your password"
                onKeyDown={(event) => {
                  if (event.key === "Enter") void submit();
                }}
                className="w-full rounded-2xl border border-line bg-white/80 py-3 pr-12 pl-4 text-sm text-ink outline-none transition-colors placeholder:text-muted/50 focus:border-forest focus:ring-2 focus:ring-forest/10"
              />
              <button
                type="button"
                onClick={() => setVisible((current) => !current)}
                aria-label={visible ? "Hide password" : "Show password"}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
              >
                {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p role="alert" className="mt-4 rounded-xl bg-blush/50 px-4 py-2.5 text-[0.8rem] text-clay">
              {error}
            </p>
          )}

          <Button onClick={submit} disabled={busy} size="lg" className="mt-5 w-full">
            {busy && <Spinner />}
            {mode === "owner" ? "Sign in as owner" : "Sign in"}
          </Button>
          <p className="mt-3 text-center text-[0.7rem] text-muted">
            You&apos;ll be asked to sign in again each time the app opens. Minimizing keeps you
            signed in.
          </p>
        </div>
      </div>
    </div>
  );
}
