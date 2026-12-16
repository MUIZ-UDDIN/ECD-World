import { useEffect, useState } from "react";
import { Check, Eye, EyeOff, FolderOpen, HardDriveDownload, KeyRound, RefreshCw, Save, Wifi, WifiOff } from "lucide-react";
import type { ConnectionTest, Settings as SettingsType } from "../../../shared/types";
import { Button, Card, Checkbox, Field, Input, PageHeader, Spinner } from "../components/ui";
import { formatDateTime } from "../lib/format";

export default function SettingsPage({
  settings,
  syncing,
  onSettingsChanged,
  onToast,
  onSync,
}: {
  settings: SettingsType;
  syncing: boolean;
  onSettingsChanged: (settings: SettingsType) => void;
  onToast: (message: string) => void;
  onSync: (manual?: boolean) => void;
}) {
  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [syncKey, setSyncKey] = useState(settings.syncKey);
  const [autoSync, setAutoSync] = useState(settings.autoSync);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTest | null>(null);
  const [info, setInfo] = useState<{ version: string; dbPath: string } | null>(null);
  const [backup, setBackup] = useState<string | null>(null);
  const [ownerPin, setOwnerPin] = useState("");
  const [managerPin, setManagerPin] = useState("");
  const [pinSaving, setPinSaving] = useState(false);
  const [pinMessage, setPinMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setServerUrl(settings.serverUrl);
    setSyncKey(settings.syncKey);
    setAutoSync(settings.autoSync);
  }, [settings]);

  useEffect(() => {
    window.ecd.info().then(setInfo);
  }, []);

  const save = async (): Promise<SettingsType> => {
    const next = await window.ecd.settings.set({ serverUrl, syncKey, autoSync });
    onSettingsChanged(next);
    return next;
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await save();
      onToast("Settings saved.");
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      await save();
      const result = await window.ecd.settings.test();
      setTestResult(result);
    } finally {
      setTesting(false);
    }
  };

  const handleBackup = async () => {
    const result = await window.ecd.exportBackup();
    if (result.ok && result.path) {
      setBackup(`Backup saved to ${result.path}`);
      onToast("Backup exported.");
    } else if (result.error && result.error !== "cancelled") {
      onToast(result.error);
    }
  };

  const updatePins = async () => {
    setPinSaving(true);
    setPinMessage(null);
    try {
      const result = await window.ecd.auth.changePins({
        ownerPin: ownerPin || undefined,
        managerPin: managerPin || undefined,
      });
      if (!result.ok) {
        setPinMessage({ ok: false, text: result.error ?? "Could not update the PINs." });
        return;
      }
      setPinMessage({ ok: true, text: "PINs updated. Use the new PIN next time you sign in." });
      setOwnerPin("");
      setManagerPin("");
    } finally {
      setPinSaving(false);
    }
  };

  const dirty =
    serverUrl.trim() !== settings.serverUrl ||
    syncKey.trim() !== settings.syncKey ||
    autoSync !== settings.autoSync;

  return (
    <div className="mx-auto max-w-3xl px-8 py-8">
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="Connect the app to your website and choose how it syncs."
      />

      <Card className="p-5">
        <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
          Website connection
        </h2>

        <div className="mt-4 space-y-4">
          <Field label="Website URL" hint="The address of your storefront.">
            <Input
              value={serverUrl}
              onChange={(event) => setServerUrl(event.target.value)}
              placeholder="https://ecd-world.vercel.app"
            />
          </Field>

          <Field label="Sync key" hint="Shared secret from the website's environment variables (SYNC_KEY).">
            <div className="relative">
              <Input
                type={showKey ? "text" : "password"}
                value={syncKey}
                onChange={(event) => setSyncKey(event.target.value)}
                placeholder="Paste the sync key"
                className="pr-12"
              />
              <button
                type="button"
                onClick={() => setShowKey((current) => !current)}
                aria-label={showKey ? "Hide key" : "Show key"}
                className="absolute top-1/2 right-2 -translate-y-1/2 rounded-full p-2 text-muted transition-colors hover:bg-shell hover:text-forest"
              >
                {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </Field>

          <Checkbox
            label="Sync automatically"
            checked={autoSync}
            onChange={setAutoSync}
            hint="Real-time sync: new orders and website updates arrive within seconds, and your edits are pushed the moment you save them."
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={handleSave} disabled={saving || !dirty}>
              {saving ? <Spinner /> : <Save className="size-4" />}
              Save
            </Button>
            <Button variant="outline" onClick={handleTest} disabled={testing}>
              {testing ? <Spinner /> : <Wifi className="size-4" />}
              Test connection
            </Button>
            <Button variant="soft" onClick={() => onSync(true)} disabled={syncing || !settings.syncKey}>
              {syncing ? <Spinner /> : <RefreshCw className="size-4" />}
              Sync now
            </Button>
          </div>

          {testResult && (
            <div
              className={
                testResult.ok
                  ? "rounded-xl border border-moss/30 bg-moss/10 px-4 py-3 text-[0.8rem] text-pine"
                  : "rounded-xl border border-clay/25 bg-blush/40 px-4 py-3 text-[0.8rem] text-clay"
              }
            >
              {testResult.ok ? (
                <span className="flex items-center gap-2">
                  <Check className="size-4" />
                  Connected · {testResult.counts?.products ?? 0} products,{" "}
                  {testResult.counts?.orders ?? 0} orders on the website
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <WifiOff className="size-4" />
                  {testResult.error ?? "Connection failed."}
                </span>
              )}
            </div>
          )}

          <p className="text-[0.74rem] text-muted">
            Last successful sync:{" "}
            <span className="text-forest">
              {settings.lastSyncAt ? formatDateTime(settings.lastSyncAt) : "never"}
            </span>
          </p>
        </div>
      </Card>

      <Card className="mt-4 p-5">
        <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
          Your data
        </h2>
        <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
          Everything lives in a local database on this PC, so the app works without internet.
          Changes are pushed to the website as soon as you are back online.
        </p>
        {info && (
          <p className="mt-3 rounded-xl border border-line bg-shell/50 px-3.5 py-2.5 font-mono text-[0.7rem] break-all text-muted">
            {info.dbPath}
          </p>
        )}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void window.ecd.openDataFolder()}>
            <FolderOpen className="size-4" /> Open data folder
          </Button>
          <Button variant="outline" onClick={handleBackup}>
            <HardDriveDownload className="size-4" /> Export backup
          </Button>
        </div>
        {backup && <p className="mt-3 text-[0.74rem] break-all text-pine">{backup}</p>}
      </Card>

      <Card className="mt-4 p-5">
        <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
          Access PINs
        </h2>
        <p className="mt-2 text-[0.8rem] leading-relaxed text-muted">
          The <span className="font-medium text-forest">owner PIN</span> unlocks this dashboard,
          orders, stock and profit. The{" "}
          <span className="font-medium text-forest">product manager PIN</span> only unlocks product
          management — no dashboard, profit or cost prices. Leave a field empty to keep the current PIN.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-4">
          <Field label="New owner PIN" hint="4 to 8 digits">
            <Input
              inputMode="numeric"
              maxLength={8}
              value={ownerPin}
              onChange={(event) => setOwnerPin(event.target.value.replace(/\D/g, ""))}
              placeholder="Leave empty to keep"
            />
          </Field>
          <Field label="New product manager PIN" hint="4 to 8 digits">
            <Input
              inputMode="numeric"
              maxLength={8}
              value={managerPin}
              onChange={(event) => setManagerPin(event.target.value.replace(/\D/g, ""))}
              placeholder="Leave empty to keep"
            />
          </Field>
        </div>
        {pinMessage && (
          <p
            className={
              pinMessage.ok
                ? "mt-3 rounded-xl border border-moss/30 bg-moss/10 px-4 py-2.5 text-[0.78rem] text-pine"
                : "mt-3 rounded-xl border border-clay/25 bg-blush/40 px-4 py-2.5 text-[0.78rem] text-clay"
            }
          >
            {pinMessage.text}
          </p>
        )}
        <Button
          variant="outline"
          className="mt-4"
          onClick={() => void updatePins()}
          disabled={pinSaving || (!ownerPin && !managerPin)}
        >
          {pinSaving ? <Spinner /> : <KeyRound className="size-4" />}
          Update PINs
        </Button>
      </Card>

      <p className="mt-6 text-center text-[0.72rem] text-muted">
        ECD World Manager{info ? ` · v${info.version}` : ""}
      </p>
    </div>
  );
}
