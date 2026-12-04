import { cn } from "@/lib/utils";

export function AdminPageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-1 font-display text-3xl tracking-[-0.02em] text-forest">{title}</h1>
        {description && <p className="mt-1.5 max-w-xl text-[0.84rem] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-line bg-white/70", className)}>{children}</div>
  );
}

export function Stat({
  label,
  value,
  hint,
  tone = "default",
}: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  tone?: "default" | "warn" | "good";
}) {
  return (
    <Card className="p-5">
      <p className="text-[0.62rem] font-semibold tracking-[0.16em] text-muted uppercase">{label}</p>
      <p
        className={cn(
          "mt-2 font-display text-3xl leading-none",
          tone === "warn" ? "text-clay" : tone === "good" ? "text-moss" : "text-forest",
        )}
      >
        {value}
      </p>
      {hint && <p className="mt-1.5 text-[0.72rem] text-muted">{hint}</p>}
    </Card>
  );
}

const statusStyles: Record<string, string> = {
  new: "bg-clay/12 text-clay border-clay/25",
  confirmed: "bg-forest/10 text-forest border-forest/20",
  packed: "bg-forest/10 text-forest border-forest/20",
  shipped: "bg-moss/15 text-pine border-moss/30",
  delivered: "bg-moss/20 text-pine border-moss/40",
  cancelled: "bg-line/60 text-muted border-line",
};

export function StatusPill({ status }: { status: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[0.66rem] font-medium capitalize",
        statusStyles[status] ?? "border-line bg-shell text-muted",
      )}
    >
      {status}
    </span>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-white/50 px-6 py-14 text-center">
      <p className="font-display text-xl text-forest">{title}</p>
      {description && <p className="mx-auto mt-2 max-w-sm text-[0.84rem] text-muted">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function inputClass(hasError = false) {
  return cn(
    "w-full rounded-xl border bg-white/80 px-3.5 py-2.5 text-[0.86rem] text-ink placeholder:text-muted/50 transition-colors focus:border-forest focus:ring-2 focus:ring-forest/10 focus:outline-none",
    hasError ? "border-clay/60" : "border-line",
  );
}

export function Field({
  label,
  htmlFor,
  hint,
  children,
}: {
  label: string;
  htmlFor?: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-1.5 block text-[0.72rem] font-medium text-forest">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-[0.68rem] text-muted">{hint}</p>}
    </div>
  );
}
