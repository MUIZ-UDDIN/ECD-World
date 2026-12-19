import { useEffect, useState } from "react";
import { Printer, X } from "lucide-react";
import { Button, Spinner } from "./ui";

/**
 * Controls shown below the print preview slip. Printers are listed from the
 * OS so the slip can be sent straight to the chosen printer (silent Electron
 * print — no OS print dialog preview error), while the slip above is the
 * exact print preview.
 */
export function PrintPreviewFooter({
  printing,
  printLabel,
  onClose,
  onPrint,
}: {
  printing: boolean;
  printLabel: string;
  onClose: () => void;
  onPrint: (printerName: string) => void;
}) {
  const [printers, setPrinters] = useState<{ name: string; displayName: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState("");

  useEffect(() => {
    let active = true;
    void window.ecd
      .printers()
      .then((list) => {
        if (!active) return;
        setPrinters(list);
      })
      .catch(() => undefined)
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mt-2 rounded-2xl border border-line bg-white/95 p-3 shadow-[0_18px_45px_-16px_rgba(27,58,44,0.45)] print:hidden">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <label className="min-w-52 flex-1">
          <span className="mb-1 block text-[0.62rem] font-semibold tracking-[0.14em] text-muted uppercase">
            Print preview · choose printer
          </span>
          <select
            aria-label="Printer"
            value={selected}
            onChange={(event) => setSelected(event.target.value)}
            className="w-full rounded-xl border border-line bg-white/80 px-3 py-2 text-[0.8rem] text-ink outline-none focus:border-forest"
          >
            <option value="">Default printer</option>
            {printers.map((printer) => (
              <option key={printer.name} value={printer.name}>
                {printer.displayName}
              </option>
            ))}
          </select>
          {loading ? (
            <span className="mt-1 block text-[0.66rem] text-muted">Looking for printers…</span>
          ) : printers.length === 0 ? (
            <span className="mt-1 block text-[0.66rem] text-clay">
              No printers found — using the system default printer.
            </span>
          ) : null}
        </label>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={printing}>
            <X className="size-3.5" /> Close
          </Button>
          <Button size="sm" onClick={() => onPrint(selected)} disabled={printing}>
            {printing ? <Spinner /> : <Printer className="size-3.5" />}
            {printLabel}
          </Button>
        </div>
      </div>
      <p className="mt-2 text-[0.66rem] text-muted">
        The slip above is the print preview — exactly how it will look on paper. Click “{printLabel}”
        to print it on the selected printer.
      </p>
    </div>
  );
}
