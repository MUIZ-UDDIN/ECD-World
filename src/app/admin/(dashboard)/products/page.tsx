import Image from "next/image";
import Link from "next/link";
import { Search } from "lucide-react";
import { ProductRowMenu } from "@/components/admin/product-row-menu";
import { AdminPageHeader, Card, EmptyState } from "@/components/admin/ui";
import { formatPrice } from "@/lib/catalog";
import { prisma } from "@/lib/db";

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; saved?: string; deleted?: string }>;
}) {
  const { q = "", saved, deleted } = await searchParams;

  const products = await prisma.product.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q } },
            { sku: { contains: q } },
            { slug: { contains: q } },
          ],
        }
      : undefined,
    orderBy: { updatedAt: "desc" },
    include: {
      images: { orderBy: { position: "asc" }, take: 1 },
      categories: { select: { name: true, slug: true } },
    },
  });

  return (
    <>
      <AdminPageHeader
        eyebrow="Catalogue"
        title="Products"
        description={`${products.length} ${products.length === 1 ? "product" : "products"}${q ? ` matching “${q}”` : ""}.`}
        action={
          <Link
            href="/admin/products/new"
            className="rounded-full bg-forest px-5 py-2.5 text-[0.82rem] font-medium text-cream transition-colors hover:bg-pine"
          >
            Add product
          </Link>
        }
      />

      {saved && (
        <p className="mb-4 rounded-xl border border-moss/30 bg-moss/10 px-4 py-2.5 text-[0.8rem] text-pine">
          Product saved.
        </p>
      )}
      {deleted && (
        <p className="mb-4 rounded-xl border border-clay/25 bg-blush/40 px-4 py-2.5 text-[0.8rem] text-clay">
          Product deleted.
        </p>
      )}

      <form className="mb-4 flex gap-2" action="/admin/products">
        <label className="relative flex-1">
          <span className="sr-only">Search products</span>
          <Search className="absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
          <input
            name="q"
            defaultValue={q}
            placeholder="Search by name, SKU or slug…"
            className="w-full rounded-xl border border-line bg-white/80 py-2.5 pr-4 pl-10 text-[0.86rem] focus:border-forest focus:ring-2 focus:ring-forest/10 focus:outline-none"
          />
        </label>
        <button
          type="submit"
          className="rounded-xl border border-line bg-white/80 px-4 text-[0.82rem] font-medium text-forest hover:border-forest/30"
        >
          Search
        </button>
        {q && (
          <Link
            href="/admin/products"
            className="flex items-center rounded-xl px-3 text-[0.82rem] text-muted hover:text-forest"
          >
            Clear
          </Link>
        )}
      </form>

      {products.length === 0 ? (
        <EmptyState
          title="No products found"
          description={q ? "Try a different search." : "Add your first product to get started."}
          action={
            <Link
              href="/admin/products/new"
              className="inline-flex rounded-full bg-forest px-5 py-2.5 text-[0.82rem] font-medium text-cream"
            >
              Add product
            </Link>
          }
        />
      ) : (
        <Card>
          <table className="w-full table-fixed text-left text-[0.82rem] sm:table-auto">
            <thead className="border-b border-line bg-shell/40 text-[0.64rem] tracking-[0.14em] text-muted uppercase">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Product</th>
                <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">Category</th>
                <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">Price</th>
                <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">Status</th>
                <th className="w-10 px-2 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {products.map((product) => (
                <tr key={product.id} className="transition-colors hover:bg-shell/30">
                  <td className="px-4 py-2.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative size-10 shrink-0 overflow-hidden rounded-lg border border-line bg-white">
                        {product.images[0] ? (
                          <Image
                            src={product.images[0].url}
                            alt=""
                            fill
                            sizes="40px"
                            className="object-contain p-0.5"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink">{product.name}</p>
                        <p className="truncate text-[0.7rem] text-muted">
                          {product.sku ? `${product.sku} · ` : ""}
                          {product.slug}
                        </p>
                        <p className="mt-0.5 text-[0.72rem] sm:hidden">
                          {product.price === null ? (
                            <span className="text-clay">On request</span>
                          ) : (
                            <span className="text-forest">{formatPrice(product.price)}</span>
                          )}
                        </p>
                      </div>
                    </div>
                  </td>

                  <td className="hidden px-4 py-2.5 text-muted lg:table-cell">
                    {product.categories.map((category) => category.name).join(", ") || "—"}
                  </td>

                  <td className="hidden px-3 py-2.5 whitespace-nowrap sm:table-cell sm:px-4">
                    {product.price === null ? (
                      <span className="text-clay">On request</span>
                    ) : (
                      <span className="text-forest">{formatPrice(product.price)}</span>
                    )}
                  </td>

                  <td className="hidden px-4 py-2.5 sm:table-cell">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={
                          product.published
                            ? "rounded-full border border-moss/30 bg-moss/10 px-2 py-0.5 text-[0.64rem] text-pine"
                            : "rounded-full border border-line bg-shell px-2 py-0.5 text-[0.64rem] text-muted"
                        }
                      >
                        {product.published ? "Published" : "Draft"}
                      </span>
                      {!product.inStock && (
                        <span className="rounded-full border border-clay/25 bg-blush/40 px-2 py-0.5 text-[0.64rem] text-clay">
                          Out of stock
                        </span>
                      )}
                      {product.featured && (
                        <span className="hidden rounded-full border border-line bg-white px-2 py-0.5 text-[0.64rem] text-muted md:inline-flex">
                          Featured
                        </span>
                      )}
                    </div>
                  </td>

                  <td className="px-2 py-2.5 text-right">
                    <ProductRowMenu id={product.id} slug={product.slug} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
