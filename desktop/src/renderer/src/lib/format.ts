export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 80);
}

export function formatPrice(value: number | null | undefined) {
  if (value === null || value === undefined) return "On request";
  return `₨ ${value.toLocaleString("en-PK")}`;
}

export function formatDate(iso: string) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}

export function formatDateTime(iso: string) {
  if (!iso) return "—";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function timeAgo(iso: string) {
  if (!iso) return "never";
  const seconds = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return formatDate(iso);
}

export function imageUrl(serverUrl: string, url: string) {
  if (!url) return "";
  if (/^(https?:|data:)/i.test(url)) return url;
  return `${serverUrl.replace(/\/+$/, "")}${url.startsWith("/") ? url : `/${url}`}`;
}

export function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("92")) return digits;
  if (digits.startsWith("0")) return `92${digits.slice(1)}`;
  return digits;
}

export const STATUS_LABELS: Record<string, string> = {
  all: "All orders",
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
