import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { AdminPageHeader, Card, Stat, StatusPill } from "@/components/admin/ui";
import { prisma } from "@/lib/db";
import { formatPrice } from "@/lib/catalog";

export default async function AdminDashboard() {
  const [products, published, priceOnRequest, orders, newOrders, recent] = await Promise.all([
    prisma.product.count(),
    prisma.product.count({ where: { published: true } }),
    prisma.product.count({ where: { price: null } }),
    prisma.order.count(),
    prisma.order.count({ where: { status: "new" } }),
    prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      take: 5,
      include: { items: true },
    }),
  ]);

  return (
    <>
      <AdminPageHeader
        eyebrow="Overview"
        title="Dashboard"
        description="Catalogue and orders at a glance."
        action={
          <Link
            href="/admin/products/new"
            className="rounded-full bg-forest px-5 py-2.5 text-[0.82rem] font-medium text-cream transition-colors hover:bg-pine"
          >
            Add product
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Products" value={products} hint={`${published} published`} />
        <Stat
          label="Price on request"
          value={priceOnRequest}
          tone="warn"
          hint="Made-to-order items"
        />
        <Stat label="Orders" value={orders} hint="All time" />
        <Stat
          label="New orders"
          value={newOrders}
          tone={newOrders > 0 ? "warn" : "good"}
          hint={newOrders > 0 ? "Waiting to be confirmed" : "Nothing waiting"}
        />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Recent orders
            </h2>
            <Link
              href="/admin/orders"
              className="text-[0.76rem] text-forest hover:underline"
            >
              View all
            </Link>
          </div>

          {recent.length === 0 ? (
            <p className="px-5 py-10 text-center text-[0.84rem] text-muted">
              No orders yet. They will appear here as soon as a checkout is sent.
            </p>
          ) : (
            <ul className="divide-y divide-line">
              {recent.map((order) => (
                <li key={order.id}>
                  <Link
                    href={`/admin/orders/${order.id}`}
                    className="flex items-center gap-3 px-5 py-3 transition-colors hover:bg-shell/40"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.84rem] font-medium text-ink">
                        {order.customerName}
                      </p>
                      <p className="text-[0.7rem] text-muted">
                        {order.reference} ·{" "}
                        {order.createdAt.toLocaleDateString("en-PK", {
                          day: "numeric",
                          month: "short",
                        })}
                      </p>
                    </div>
                    <StatusPill status={order.status} />
                    <span className="w-20 text-right text-[0.8rem] text-forest">
                      {order.quoteCount > 0 && order.subtotal === 0
                        ? "Quote"
                        : formatPrice(order.subtotal)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
            Quick links
          </h2>
          <div className="mt-3 flex flex-col gap-1.5">
            {[
              { href: "/admin/products", label: "Manage catalogue" },
              { href: "/admin/orders", label: "Process orders" },
              { href: "/admin/settings", label: "Store settings" },
              { href: "/", label: "Open storefront" },
            ].map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="group flex items-center justify-between rounded-xl px-3 py-2 text-[0.82rem] text-forest transition-colors hover:bg-shell"
              >
                {link.label}
                <ArrowUpRight className="size-3.5 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
