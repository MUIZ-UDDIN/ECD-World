import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  LayoutDashboard,
  LogOut,
  Package,
  RefreshCw,
  Settings as SettingsIcon,
  ShoppingBag,
} from "lucide-react";
import logo from "./assets/logo.png";
import type { AuthStatus, Settings, SyncResult } from "../../shared/types";
import Dashboard, { type Page } from "./pages/Dashboard";
import Products from "./pages/Products";
import Orders from "./pages/Orders";
import SettingsPage from "./pages/Settings";
import { LoginScreen, SetupScreen } from "./components/AuthScreens";
import { Spinner } from "./components/ui";
import { cn, timeAgo } from "./lib/format";

const OWNER_NAV: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { id: "orders", label: "Orders", icon: ShoppingBag },
  { id: "products", label: "Stock", icon: Package },
  { id: "settings", label: "Settings", icon: SettingsIcon },
];

const MANAGER_NAV: { id: Page; label: string; icon: typeof LayoutDashboard }[] = [
  { id: "products", label: "Products", icon: Package },
];

const DEFAULT_URL = "https://ecd-world.vercel.app";

export default function App() {
  const [auth, setAuth] = useState<AuthStatus | null>(null);
  const [page, setPage] = useState<Page>("dashboard");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [toast, setToast] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const toastTimer = useRef<number | null>(null);

  const showToast = useCallback((text: string, kind: "ok" | "err" = "ok") => {
    setToast({ text, kind });
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);

  const reloadAuth = useCallback(async () => {
    setAuth(await window.ecd.auth.status());
  }, []);

  const reloadSettings = useCallback(async () => {
    setSettings(await window.ecd.settings.get());
  }, []);

  useEffect(() => {
    void reloadAuth();
    void reloadSettings();
  }, [reloadAuth, reloadSettings]);

  useEffect(() => {
    const off = window.ecd.sync.onDone((result: SyncResult) => {
      setSyncing(false);
      void reloadSettings();
      setRefreshKey((key) => key + 1);
      if (result.ok) {
        const parts: string[] = [];
        if (result.pushed > 0) {
          parts.push(`${result.pushed} change${result.pushed === 1 ? "" : "s"} pushed`);
        }
        if (result.orders > 0) {
          parts.push(`${result.orders} order${result.orders === 1 ? "" : "s"} updated`);
        }
        showToast(parts.length > 0 ? `Synced · ${parts.join(" · ")}` : "Everything is up to date.");
      } else if (result.error) {
        showToast(result.error, "err");
      }
    });
    return off;
  }, [reloadSettings, showToast]);

  const syncNow = useCallback(async () => {
    setSyncing(true);
    try {
      await window.ecd.sync.run();
    } catch {
      setSyncing(false);
    }
  }, []);

  // ---------- gating: setup → login → role-specific app ----------
  if (!auth) {
    return (
      <div className="flex h-full items-center justify-center bg-cream text-sm text-muted">
        Loading…
      </div>
    );
  }

  if (!auth.setupComplete) {
    return <SetupScreen onDone={() => void reloadAuth()} />;
  }

  if (!auth.role) {
    return (
      <LoginScreen
        defaultWorkerName={settings?.workerName ?? ""}
        onLoggedIn={(role) => {
          setAuth({ setupComplete: true, role });
          setPage(role === "owner" ? "dashboard" : "products");
          void reloadSettings();
          setRefreshKey((key) => key + 1);
        }}
      />
    );
  }

  const role = auth.role;
  const nav = role === "owner" ? OWNER_NAV : MANAGER_NAV;
  const serverUrl = settings?.serverUrl ?? DEFAULT_URL;
  const connected = Boolean(settings?.syncKey);

  const signOut = async () => {
    await window.ecd.auth.logout();
    setAuth({ setupComplete: true, role: null });
    setSettings(null);
    setPage("dashboard");
  };

  return (
    <div className="flex h-full">
      <aside className="flex w-[230px] shrink-0 flex-col bg-forest text-cream">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <img src={logo} alt="" className="size-9 rounded-full object-cover" />
          <div>
            <p className="font-display text-lg leading-none tracking-[-0.02em] text-cream">ECD</p>
            <p
              className={cn(
                "mt-1 text-[0.48rem] font-semibold tracking-[0.22em] uppercase",
                role === "owner" ? "text-amber-200/80" : "text-sage",
              )}
            >
              {role === "owner" ? "Owner" : "Product manager"}
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {nav.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setPage(item.id)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-[0.84rem] font-medium transition-colors",
                page === item.id
                  ? "bg-cream/12 text-cream"
                  : "text-cream/60 hover:bg-cream/8 hover:text-cream",
              )}
            >
              <item.icon className="size-4" aria-hidden />
              {item.label}
            </button>
          ))}
        </nav>

        <div className="border-t border-cream/10 p-3">
          <div className="flex items-center gap-2 px-2 pb-2">
            <span
              className={cn(
                "size-1.5 rounded-full",
                !connected && role === "owner"
                  ? "bg-clay"
                  : syncing
                    ? "animate-pulse bg-amber-300"
                    : "bg-sage",
              )}
            />
            <p className="truncate text-[0.68rem] text-cream/55">
              {syncing
                ? "Syncing…"
                : settings?.lastSyncAt
                  ? `Synced ${timeAgo(settings.lastSyncAt)}`
                  : "Not synced yet"}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void syncNow()}
            disabled={syncing}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-cream px-4 py-2 text-[0.78rem] font-medium text-forest transition-colors hover:bg-white disabled:opacity-40"
          >
            {syncing ? <Spinner className="size-3.5" /> : <RefreshCw className="size-3.5" />}
            Sync now
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            className="mt-1 flex w-full items-center justify-center gap-2 rounded-full px-4 py-2 text-[0.76rem] text-cream/55 transition-colors hover:bg-cream/8 hover:text-cream"
          >
            <LogOut className="size-3.5" />
            Sign out
          </button>
        </div>
      </aside>

      <main className="h-full min-w-0 flex-1 overflow-y-auto bg-cream">
        {role === "owner" && page === "dashboard" && (
          <Dashboard
            refreshKey={refreshKey}
            onNavigate={setPage}
            lastSyncAt={settings?.lastSyncAt ?? ""}
          />
        )}
        {role === "owner" && page === "orders" && (
          <Orders
            refreshKey={refreshKey}
            onToast={(message) => showToast(message)}
            onSync={() => void syncNow()}
          />
        )}
        {role === "owner" && page === "products" && (
          <Products
            mode="view"
            showCost
            serverUrl={serverUrl}
            refreshKey={refreshKey}
            onChanged={() => setRefreshKey((key) => key + 1)}
            onToast={(message) => showToast(message)}
            onSync={() => void syncNow()}
          />
        )}
        {role === "owner" && page === "settings" &&
          (settings ? (
            <SettingsPage
              settings={settings}
              syncing={syncing}
              onSettingsChanged={setSettings}
              onToast={(message) => showToast(message)}
              onSync={() => void syncNow()}
            />
          ) : (
            <div className="p-10 text-sm text-muted">Loading…</div>
          ))}
        {role === "manager" && page === "products" && (
          <Products
            mode="manage"
            showCost={false}
            serverUrl={serverUrl}
            refreshKey={refreshKey}
            onChanged={() => setRefreshKey((key) => key + 1)}
            onToast={(message) => showToast(message)}
            onSync={() => void syncNow()}
          />
        )}
      </main>

      {toast && (
        <div
          className={cn(
            "fixed right-6 bottom-6 z-[60] flex max-w-md items-start gap-2.5 rounded-2xl border px-4 py-3 text-[0.8rem] shadow-[0_18px_40px_-16px_rgba(27,58,44,0.4)]",
            toast.kind === "ok"
              ? "border-moss/30 bg-forest text-cream"
              : "border-clay/30 bg-cream text-clay",
          )}
        >
          {toast.kind === "ok" ? (
            <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          ) : (
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          )}
          <span className="leading-snug">{toast.text}</span>
        </div>
      )}
    </div>
  );
}
