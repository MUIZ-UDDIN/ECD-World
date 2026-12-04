import { OrderRowMenu } from "@/components/admin/order-row-menu";
import { OrdersFilter } from "@/components/admin/orders-filter";
import { AdminPageHeader, Card, EmptyState, StatusPill } from "@/components/admin/ui";
import { formatPrice } from "@/lib/catalog";
import { prisma } from "@/lib/db";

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
        action={<OrdersFilter active={active} counts={counts} total={total} />}
      />

      {orders.length === 0 ? (
        <EmptyState
          title="No orders here"
          description="When a customer completes checkout, the order lands in this list with a WhatsApp reference."
        />
      ) : (
        <Card>
          <table className="w-full text-left text-[0.82rem]">
            <thead className="border-b border-line bg-shell/40 text-[0.64rem] tracking-[0.14em] text-muted uppercase">
              <tr>
                <th className="px-4 py-2.5 font-semibold">Reference</th>
                <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Customer</th>
                <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">Items</th>
                <th className="hidden px-4 py-2.5 text-right font-semibold sm:table-cell">Total</th>
                <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">Status</th>
                <th className="w-10 px-2 py-2.5" />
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

                    <p className="mt-0.5 text-[0.72rem] text-muted md:hidden">
                      {order.customerName} ·{" "}
                      {order.subtotal === 0 && order.quoteCount > 0
                        ? "Quote"
                        : formatPrice(order.subtotal)}
                    </p>
                    <div className="mt-1.5 sm:hidden">
                      <StatusPill status={order.status} />
                    </div>
                  </td>

                  <td className="hidden px-4 py-3 md:table-cell">
                    <p className="text-ink">{order.customerName}</p>
                    <p className="text-[0.7rem] text-muted">{order.city}</p>
                  </td>

                  <td className="hidden px-4 py-3 text-muted lg:table-cell">
                    {order.items.length}
                  </td>

                  <td className="hidden px-4 py-3 text-right whitespace-nowrap sm:table-cell">
                    {order.subtotal === 0 && order.quoteCount > 0 ? (
                      <span className="text-clay">Quote</span>
                    ) : (
                      <span className="text-forest">{formatPrice(order.subtotal)}</span>
                    )}
                  </td>

                  <td className="hidden px-4 py-3 sm:table-cell">
                    <StatusPill status={order.status} />
                  </td>

                  <td className="px-2 py-3 text-right">
                    <OrderRowMenu id={order.id} phone={order.phone} />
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
