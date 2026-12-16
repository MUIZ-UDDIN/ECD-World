import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  CircleAlert,
  ClipboardList,
  LogOut,
  Package,
  RefreshCw,
  ShoppingCart,
} from "lucide-react";
import logo from "./assets/logo.png";
import type { AuthStatus, Settings, Staff, SyncResult } from "../../shared/types";
import Sales from "./pages/Sales";
import Orders from "./pages/Orders";
import Products from "./pages/Products";
import { LoginScreen } from "./components/AuthScreens";
import { Spinner } from "./components/ui";
import { cn, timeAgo } from "./lib/format";

type Page = "sales" | "orders" | "products";

const NAV: { id: Page; label: string; icon: typeof ShoppingCart }[] = [
  { id: "sales", label: "Record sale", icon: ShoppingCart },
  { id: "orders", label: "Orders", icon: ClipboardList },
  { id: "products", label: "Products", icon: Package },
];

const DEFAULT_URL = "https://ecd-world.vercel.app";

export default function App() {
  const [auth, setAuth] = useState<AuthStatus | null>(null);
  const [page, setPage] = useState<Page>("sales");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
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
    const offSync = window.ecd.sync.onDone((result: SyncResult) => {
      setSyncing(false);
      void reloadSettings();
      setRefreshKey((key) => key + 1);
      if (result.ok) {
        const failedSale = result.saleResults?.find((item) => !item.ok);
        if (failedSale?.error) {
          showToast(`Sale not recorded: ${failedSale.error}`, "err");
        } else {
          showToast(
            result.pushed > 0
              ? `Synced · ${result.pushed} change${result.pushed === 1 ? "" : "s"} pushed`
              : "Synced with website.",
          );
        }
      } else if (result.error) {
        showToast(result.error, "err");
      }
    });
    const offAuth = window.ecd.auth.onSignedOut((payload) => {
      setAuth({ signedIn: false, staff: null });
      setSyncing(false);
      setPage("sales");
      setAuthNotice(payload.reason ?? "You were signed out. Please sign in again.");
    });
    return () => {
      offSync();
      offAuth();
    };
  }, [reloadSettings, showToast]);

  const syncNow = useCallback(async () => {
    setSyncing(true);
    try {
      await window.ecd.sync.run();
    } catch {
      setSyncing(false);
    }
  }, []);

  if (!auth) {
    return (
      <div className="flex h-full items-center justify-center bg-cream text-sm text-muted">
        Loading…
      </div>
    );
  }

  if (!auth.signedIn || !auth.staff) {
    return (
      <LoginScreen
        notice={authNotice}
        onLoggedIn={(staff: Staff) => {
          setAuthNotice(null);
          setAuth({ signedIn: true, staff });
          void reloadSettings();
          setRefreshKey((key) => key + 1);
        }}
      />
    );
  }

  const staff = auth.staff;
  const serverUrl = settings?.serverUrl ?? DEFAULT_URL;

  const signOut = async () => {
    await window.ecd.auth.logout();
    setAuth({ signedIn: false, staff: null });
    setAuthNotice(null);
    setPage("sales");
    void reloadSettings();
  };

  return (
    <div className="flex h-full">
      <aside className="flex w-[236px] shrink-0 flex-col bg-forest text-cream">
        <div className="flex items-center gap-2.5 px-5 py-5">
          <img src={logo} alt="" className="size-9 rounded-full object-cover" />
          <div>
            <p className="font-display text-lg leading-none tracking-[-0.02em] text-cream">ECD</p>
            <p className="mt-1 text-[0.48rem] font-semibold tracking-[0.22em] text-sage uppercase">
              Product manager
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-2">
          {NAV.map((item) => (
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
          <div className="px-3 pt-4">
            <p className="text-[0.68rem] leading-relaxed text-cream/45">
              Signed in as{" "}
              <span className="font-medium text-cream/80">{staff.name}</span>
              <br />
              <span className="text-cream/35">@{staff.username}</span>
            </p>
          </div>
        </nav>

        <div className="border-t border-cream/10 p-3">
          <div className="flex items-center gap-2 px-2 pb-2">
            <span
              className={cn(
                "size-1.5 rounded-full",
                syncing
                  ? "animate-pulse bg-amber-300"
                  : settings?.lastSyncAt
                    ? "bg-sage"
                    : "bg-cream/30",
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
        {page === "sales" && (
          <Sales
            refreshKey={refreshKey}
            onToast={(message) => showToast(message)}
            onSync={() => void syncNow()}
          />
        )}
        {page === "orders" && (
          <Orders
            refreshKey={refreshKey}
            onToast={(message) => showToast(message)}
            onSync={() => void syncNow()}
          />
        )}
        {page === "products" && (
          <Products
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
