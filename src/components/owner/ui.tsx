import type { ReactNode } from "react";
import Link from "next/link";
import { Banknote, Download, Globe, Store } from "lucide-react";
import { cn } from "@/lib/utils";
import { STATUS_LABELS, STATUS_STYLES } from "@/lib/owner-format";

export function ChannelPill({ channel }: { channel: string }) {
  const shop = channel === "shop";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[0.66rem] font-medium",
        shop
          ? "border-moss/30 bg-moss/15 text-pine"
          : "border-line bg-shell/70 text-forest",
      )}
    >
      {shop ? (
        <Store className="size-3" aria-hidden />
      ) : (
        <Globe className="size-3" aria-hidden />
      )}
      {shop ? "Shop" : "Website"}
    </span>
  );
}

export function ExportLink({ href, label = "Export CSV" }: { href: string; label?: string }) {
  return (
    <a
      href={href}
      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white/70 px-3.5 py-2 text-[0.76rem] font-medium text-forest transition-colors hover:border-forest/30"
    >
      <Download className="size-3.5" aria-hidden />
      {label}
    </a>
  );
}

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.66rem] font-medium capitalize",
        STATUS_STYLES[status] ?? "border-line bg-shell text-muted",
      )}
    >
      {STATUS_LABELS[status] ?? status}
    </span>
  );
}

export function PaymentPill({ method }: { method: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-line bg-white px-2.5 py-0.5 text-[0.66rem] font-medium text-muted">
      <Banknote className="size-3" aria-hidden />
      {method}
    </span>
  );
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = "default",
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: ReactNode;
  tone?: "default" | "good" | "warn";
  href?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[0.6rem] font-semibold tracking-[0.16em] text-muted uppercase">{label}</p>
        {icon}
      </div>
      <p
        className={cn(
          "mt-2.5 font-display text-[1.6rem] leading-none sm:text-[1.85rem]",
          tone === "warn" ? "text-clay" : tone === "good" ? "text-pine" : "text-forest",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-2 text-[0.7rem] leading-snug text-muted">{hint}</p>}
    </>
  );
  const classes = "block rounded-2xl border border-line bg-white/70 p-4 sm:p-5";
  return href ? (
    <Link
      href={href}
      prefetch={false}
      className={cn(classes, "transition-colors hover:border-forest/30 hover:bg-white")}
    >
      {body}
    </Link>
  ) : (
    <div className={classes}>{body}</div>
  );
}
