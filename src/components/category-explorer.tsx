import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { priceLabel, type Category, type Product } from "@/lib/catalog";

/**
 * Expandable collection browser for the shop: each collection opens to show
 * the products and stock status inside it.
 */
export function CategoryExplorer({
  products,
  categories,
}: {
  products: Product[];
  categories: Category[];
}) {
  const groups = categories
    .map((category) => ({
      ...category,
      products: products.filter((product) =>
        product.categories.some((item) => item.slug === category.slug),
      ),
    }))
    .filter((group) => group.products.length > 0);

  if (groups.length === 0) return null;

  return (
    <section className="mb-8 rounded-3xl border border-line bg-white/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <p className="text-[0.62rem] font-semibold tracking-[0.16em] text-clay uppercase">
            Browse by collection
          </p>
          <p className="mt-0.5 text-[0.82rem] text-muted">
            Expand a collection to see its products, prices and what is in stock.
          </p>
        </div>
        <span className="text-[0.72rem] text-muted">{groups.length} collections</span>
      </div>

      <div className="mt-3 grid gap-2 md:grid-cols-2">
        {groups.map((group) => (
          <details
            key={group.slug}
            className="group rounded-2xl border border-line bg-cream/60"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 marker:hidden">
              <span className="flex items-center gap-2 text-[0.86rem] font-medium text-forest">
                {group.name}
                <span className="rounded-full border border-line bg-white px-2 py-0.5 text-[0.64rem] text-muted">
                  {group.products.length}
                </span>
              </span>
              <ChevronDown
                className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="border-t border-line px-4 py-3">
              <ul className="space-y-1.5">
                {group.products.map((product) => (
                  <li
                    key={product.slug}
                    className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1"
                  >
                    <Link
                      href={`/product/${product.slug}`}
                      className="text-[0.8rem] font-medium text-forest underline-offset-2 hover:text-clay hover:underline"
                    >
                      {product.name}
                    </Link>
                    <span className="flex items-center gap-2 text-[0.72rem] text-muted">
                      <span>{priceLabel(product)}</span>
                      <span
                        className={
                          product.inStock
                            ? "rounded-full border border-moss/30 bg-moss/10 px-2 py-0.5 text-[0.62rem] font-medium text-pine"
                            : "rounded-full border border-clay/30 bg-blush/40 px-2 py-0.5 text-[0.62rem] font-medium text-clay"
                        }
                      >
                        {product.inStock ? "In stock" : "Out of stock"}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
              <Link
                href={`/shop/${group.slug}`}
                className="mt-2.5 inline-flex text-[0.74rem] font-medium text-forest underline-offset-2 hover:text-clay hover:underline"
              >
                View {group.name} collection →
              </Link>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
