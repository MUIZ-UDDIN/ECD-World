export { formatPrice } from "@/lib/catalog";

export function formatDate(iso: string | Date) {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string | Date) {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function timeAgo(iso: string | Date) {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return formatDate(date);
}

export const STATUS_LABELS: Record<string, string> = {
  all: "All",
  new: "New",
  confirmed: "Confirmed",
  packed: "Packed",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const STATUS_STYLES: Record<string, string> = {
  new: "bg-clay/12 text-clay border-clay/25",
  confirmed: "bg-forest/10 text-forest border-forest/20",
  packed: "bg-forest/10 text-forest border-forest/20",
  shipped: "bg-moss/15 text-pine border-moss/30",
  delivered: "bg-moss/20 text-pine border-moss/40",
  cancelled: "bg-shell text-muted border-line",
};

export const PAYMENT_METHODS = ["Cash", "Card", "Online transfer", "Cash on delivery"] as const;
