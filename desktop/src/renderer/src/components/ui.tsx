import { Loader2, X } from "lucide-react";
import { useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { cn, STATUS_STYLES } from "../lib/format";

export function Button({
  variant = "primary",
  size = "md",
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "outline" | "ghost" | "danger" | "soft";
  size?: "sm" | "md" | "lg";
}) {
  const variants = {
    primary: "bg-forest text-cream hover:bg-pine",
    outline: "border border-line bg-white/70 text-forest hover:border-forest/35 hover:bg-white",
    ghost: "text-muted hover:bg-shell hover:text-forest",
    danger: "border border-clay/30 text-clay hover:bg-blush/40",
    soft: "bg-shell text-forest hover:bg-sand",
  };
  const sizes = {
    sm: "px-3 py-1.5 text-[0.74rem]",
    md: "px-4 py-2.5 text-[0.8rem]",
    lg: "px-5 py-3 text-[0.86rem]",
  };
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        variants[variant],
        sizes[size],
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("rounded-2xl border border-line bg-white/70", className)}>{children}</div>;
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cn(
        "w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] text-ink placeholder:text-muted/50 outline-none transition-colors focus:border-forest focus:ring-2 focus:ring-forest/10",
        className,
      )}
    />
  );
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cn(
        "w-full resize-y rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] leading-relaxed text-ink placeholder:text-muted/50 outline-none transition-colors focus:border-forest focus:ring-2 focus:ring-forest/10",
        className,
      )}
    />
  );
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={cn(
        "w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] text-ink outline-none transition-colors focus:border-forest",
        className,
      )}
    >
      {children}
    </select>
  );
}

export function Field({
  label,
  hint,
  children,
  className,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[0.72rem] font-medium text-forest">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[0.68rem] text-muted">{hint}</span>}
    </label>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-[0.82rem] text-forest">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-0.5 size-4 accent-[#1b3a2c]"
      />
      <span>
        {label}
        {hint && <span className="mt-0.5 block text-[0.68rem] text-muted">{hint}</span>}
      </span>
    </label>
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
      {status}
    </span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return <Loader2 className={cn("size-4 animate-spin", className)} aria-hidden />;
}

export function PageHeader({
  eyebrow,
  title,
  description,
  action,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        {eyebrow && (
          <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
          {title}
        </h1>
        {description && <p className="mt-1.5 max-w-xl text-[0.84rem] text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  subtitle,
  children,
  footer,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6">
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 bg-forest/45 backdrop-blur-[2px]"
      />
      <div
        className={cn(
          "relative flex max-h-full w-full flex-col overflow-hidden rounded-3xl border border-line bg-cream shadow-[0_30px_80px_-20px_rgba(27,58,44,0.45)]",
          wide ? "max-w-4xl" : "max-w-2xl",
        )}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h2 className="font-display text-xl text-forest">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[0.76rem] text-muted">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-muted transition-colors hover:bg-shell hover:text-forest"
            aria-label="Close"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-line bg-shell/40 px-6 py-3.5">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
