"use client";

import Link from "next/link";
import { ExternalLink, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { deleteProductAction } from "@/lib/admin-actions";
import { useCloseDetailsOutside } from "@/lib/use-close-details";

export function ProductRowMenu({ id, slug }: { id: string; slug: string }) {
  const detailsRef = useCloseDetailsOutside<HTMLDetailsElement>();

  return (
    <details className="relative" ref={detailsRef}>
      <summary
        className="flex size-8 cursor-pointer list-none items-center justify-center rounded-full text-muted transition-colors hover:bg-shell hover:text-forest"
        aria-label="Product actions"
      >
        <MoreHorizontal className="size-4" aria-hidden />
      </summary>

      <div className="absolute top-9 right-0 z-30 w-44 overflow-hidden rounded-xl border border-line bg-cream shadow-lift">
        <Link
          href={`/admin/products/${id}`}
          className="flex items-center gap-2 px-3 py-2 text-[0.8rem] text-forest transition-colors hover:bg-shell"
        >
          <Pencil className="size-3.5" aria-hidden />
          Edit
        </Link>
        <Link
          href={`/product/${slug}`}
          target="_blank"
          className="flex items-center gap-2 px-3 py-2 text-[0.8rem] text-forest transition-colors hover:bg-shell"
        >
          <ExternalLink className="size-3.5" aria-hidden />
          View on site
        </Link>
        <form action={deleteProductAction}>
          <input type="hidden" name="id" value={id} />
          <button
            type="submit"
            onClick={(event) => {
              if (!window.confirm("Delete this product? This cannot be undone.")) {
                event.preventDefault();
              }
            }}
            className="flex w-full items-center gap-2 px-3 py-2 text-left text-[0.8rem] text-clay transition-colors hover:bg-blush/30"
          >
            <Trash2 className="size-3.5" aria-hidden />
            Delete
          </button>
        </form>
      </div>
    </details>
  );
}
