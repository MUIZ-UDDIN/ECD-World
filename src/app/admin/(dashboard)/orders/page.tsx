import Link from "next/link";
import { AdminPageHeader, Card, EmptyState, StatusPill } from "@/components/admin/ui";
import { formatPrice } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { cn } from "@/lib/utils";

const STATUSES = ["all", "new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const { status = "all" } = await searchParams;
  const active = STATUSES.includes(status) ? status : "all";

  const [orders, grouped] = await Promise.all([
    prisma.order.findMany({
      where: active === "all" ? undefined : { status: active },
      orderBy: { createdAt: "desc" },
      include: { items: true },
    }),
    prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);

  const counts = Object.fromEntries(grouped.map((row) => [row.status, row._count._all]));
  const total = grouped.reduce((sum, row) => sum + row._count._all, 0);

  return (
    <>
      <AdminPageHeader
        eyebrow="Operations"
        title="Orders"
        description="Every checkout sent from the storefront."
      />

      <div className="no-scrollbar mb-4 flex gap-1.5 overflow-x-auto">
        {STATUSES.map((item) => {
          const count = item === "all" ? total : (counts[item] ?? 0);
          return (
            <Link
              key={item}
              href={item === "all" ? "/admin/orders" : `/admin/orders?status=${item}`}
              className={cn(
                "flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[0.76rem] font-medium capitalize transition-colors",
                active === item
                  ? "border-forest bg-forest text-cream"
                  : "border-line bg-white/70 text-forest hover:border-forest/30",
              )}
            >
              {item}
              <span className="text-[0.66rem] opacity-60">{count}</span>
            </Link>
          );
        })}
      </div>

      {orders.length === 0 ? (
        <EmptyState
          title="No orders here"
          description="When a customer completes checkout, the order lands in this list with a WhatsApp reference."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-[0.82rem]">
              <thead className="border-b border-line bg-shell/40 text-[0.64rem] tracking-[0.14em] text-muted uppercase">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Reference</th>
                  <th className="px-4 py-2.5 font-semibold">Customer</th>
                  <th className="px-4 py-2.5 font-semibold">Items</th>
                  <th className="px-4 py-2.5 font-semibold">Total</th>
                  <th className="px-4 py-2.5 font-semibold">Status</th>
                  <th className="px-4 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {orders.map((order) => (
                  <tr key={order.id} className="transition-colors hover:bg-shell/30">
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{order.reference}</p>
                      <p className="text-[0.7rem] text-muted">
                        {order.createdAt.toLocaleDateString("en-PK", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p className="text-ink">{order.customerName}</p>
                      <p className="text-[0.7rem] text-muted">{order.city}</p>
                    </td>
                    <td className="px-4 py-3 text-muted">{order.items.length}</td>
                    <td className="px-4 py-3">
                      {order.subtotal === 0 && order.quoteCount > 0 ? (
                        <span className="text-clay">Quote</span>
                      ) : (
                        <span className="text-forest">{formatPrice(order.subtotal)}</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <StatusPill status={order.status} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/orders/${order.id}`}
                        className="rounded-full border border-line px-3 py-1.5 text-[0.74rem] text-forest transition-colors hover:border-forest/40 hover:bg-shell"
                      >
                        Open
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
