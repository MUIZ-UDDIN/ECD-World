"use client";

import Link from "next/link";
import { ExternalLink, MessageCircle, MoreHorizontal } from "lucide-react";
import { useCloseDetailsOutside } from "@/lib/use-close-details";

export function OrderRowMenu({ id, phone }: { id: string; phone: string }) {
  const detailsRef = useCloseDetailsOutside<HTMLDetailsElement>();

  const digits = phone.replace(/\D/g, "");
  const wa = digits
    ? digits.startsWith("92")
      ? digits
      : digits.startsWith("0")
        ? `92${digits.slice(1)}`
        : digits
    : null;

  return (
    <details className="relative" ref={detailsRef}>
      <summary
        className="flex size-8 cursor-pointer list-none items-center justify-center rounded-full text-muted transition-colors hover:bg-shell hover:text-forest"
        aria-label="Order actions"
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </summary>

      <div className="absolute top-9 right-0 z-30 w-48 overflow-hidden rounded-xl border border-line bg-cream shadow-lift">
        <Link
          href={`/admin/orders/${id}`}
          className="flex items-center gap-2 px-3 py-2 text-[0.8rem] text-forest transition-colors hover:bg-shell"
        >
          <ExternalLink className="size-3.5" aria-hidden />
          Open order
        </Link>
        {wa && (
          <a
            href={`https://wa.me/${wa}`}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-2 px-3 py-2 text-[0.8rem] text-forest transition-colors hover:bg-shell"
          >
            <MessageCircle className="size-3.5" aria-hidden />
            Message customer
          </a>
        )}
      </div>
    </details>
  );
}
