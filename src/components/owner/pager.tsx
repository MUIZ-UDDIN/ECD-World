import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

/**
 * Shared Stock-style pagination: "Showing X–Y of Z" + Prev / page numbers (windowed) / Next.
 */
export function OwnerPager({
  page,
  pages,
  total,
  pageSize,
  href,
}: {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  href: (target: number) => string;
}) {
  if (pages <= 1) return null;
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);

  const numbers: (number | "…")[] = [];
  if (pages <= 7) {
    for (let n = 1; n <= pages; n += 1) numbers.push(n);
  } else {
    numbers.push(1);
    if (page > 3) numbers.push("…");
    for (let n = Math.max(2, page - 1); n <= Math.min(pages - 1, page + 1); n += 1) {
      numbers.push(n);
    }
    if (page < pages - 2) numbers.push("…");
    numbers.push(pages);
  }

  const arrow =
    "flex size-8 items-center justify-center rounded-full text-forest transition-colors hover:bg-shell";

  return (
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
      <p className="text-[0.74rem] text-muted">
        Showing {start}–{end} of {total}
      </p>
      <nav aria-label="Pagination" className="flex items-center gap-1">
        <Link
          prefetch={false}
          href={href(Math.max(1, page - 1))}
          aria-disabled={page <= 1}
          aria-label="Previous page"
          className={`${arrow} ${page <= 1 ? "pointer-events-none opacity-30" : ""}`}
        >
          <ChevronLeft className="size-4" aria-hidden />
        </Link>
        {numbers.map((item, index) =>
          item === "…" ? (
            <span key={`ellipsis-${index}`} className="px-1 text-[0.78rem] text-muted" aria-hidden>
              …
            </span>
          ) : (
            <Link
              key={item}
              prefetch={false}
              href={href(item)}
              aria-current={item === page ? "page" : undefined}
              aria-label={`Page ${item}`}
              className={`flex size-8 items-center justify-center rounded-full text-[0.76rem] transition-colors ${
                item === page ? "bg-forest text-cream" : "text-forest hover:bg-shell"
              }`}
            >
              {item}
            </Link>
          ),
        )}
        <Link
          prefetch={false}
          href={href(Math.min(pages, page + 1))}
          aria-disabled={page >= pages}
          aria-label="Next page"
          className={`${arrow} ${page >= pages ? "pointer-events-none opacity-30" : ""}`}
        >
          <ChevronRight className="size-4" aria-hidden />
        </Link>
      </nav>
    </div>
  );
}
