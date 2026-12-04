import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { updateOrderStatusAction } from "@/lib/admin-actions";
import { AdminPageHeader, Card, StatusPill } from "@/components/admin/ui";
import { formatPrice } from "@/lib/catalog";
import { prisma } from "@/lib/db";

const STATUSES = ["new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  if (digits.startsWith("92")) return digits;
  if (digits.startsWith("0")) return `92${digits.slice(1)}`;
  return digits;
}

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: { items: true },
  });
  if (!order) notFound();

  const wa = waNumber(order.phone);

  return (
    <>
      <Link
        href="/admin/orders"
        className="mb-4 inline-flex items-center gap-1.5 text-[0.78rem] text-muted hover:text-forest"
      >
        <ArrowLeft className="size-3.5" aria-hidden />
        Orders
      </Link>

      <AdminPageHeader
        eyebrow={order.createdAt.toLocaleString("en-PK", {
          day: "numeric",
          month: "long",
          year: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        })}
        title={order.reference}
        description={`${order.customerName} · ${order.city}`}
        action={<StatusPill status={order.status} />}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card className="overflow-hidden">
            <div className="border-b border-line px-5 py-3">
              <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
                Items
              </h2>
            </div>
            <table className="w-full text-left text-[0.82rem]">
              <tbody className="divide-y divide-line">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-5 py-3">
                      <p className="font-medium text-ink">{item.name}</p>
                      <p className="text-[0.7rem] text-muted">{item.productSlug}</p>
                    </td>
                    <td className="px-3 py-3 text-muted">× {item.quantity}</td>
                    <td className="px-5 py-3 text-right">
                      {item.unitPrice === null ? (
                        <span className="text-clay">On request</span>
                      ) : (
                        <span className="text-forest">
                          {formatPrice(item.unitPrice * item.quantity)}
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-line bg-shell/30 px-5 py-3 text-[0.82rem]">
              <div className="flex justify-between">
                <span className="text-muted">Priced subtotal</span>
                <span className="font-medium text-forest">{formatPrice(order.subtotal)}</span>
              </div>
              {order.quoteCount > 0 && (
                <div className="mt-1 flex justify-between">
                  <span className="text-muted">On request</span>
                  <span className="text-clay">
                    {order.quoteCount} {order.quoteCount === 1 ? "item" : "items"}
                  </span>
                </div>
              )}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Delivery
            </h2>
            <dl className="mt-3 grid gap-2 text-[0.84rem] sm:grid-cols-2">
              <div>
                <dt className="text-[0.68rem] tracking-[0.12em] text-muted uppercase">Name</dt>
                <dd className="mt-0.5 text-ink">{order.customerName}</dd>
              </div>
              <div>
                <dt className="text-[0.68rem] tracking-[0.12em] text-muted uppercase">Phone</dt>
                <dd className="mt-0.5 text-ink">{order.phone}</dd>
              </div>
              <div>
                <dt className="text-[0.68rem] tracking-[0.12em] text-muted uppercase">City</dt>
                <dd className="mt-0.5 text-ink">{order.city}</dd>
              </div>
              <div>
                <dt className="text-[0.68rem] tracking-[0.12em] text-muted uppercase">Payment</dt>
                <dd className="mt-0.5 text-ink">{order.paymentMethod}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[0.68rem] tracking-[0.12em] text-muted uppercase">Address</dt>
                <dd className="mt-0.5 whitespace-pre-line text-ink">{order.address}</dd>
              </div>
              {order.notes && (
                <div className="sm:col-span-2">
                  <dt className="text-[0.68rem] tracking-[0.12em] text-muted uppercase">Notes</dt>
                  <dd className="mt-0.5 whitespace-pre-line text-ink">{order.notes}</dd>
                </div>
              )}
            </dl>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-5">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Status
            </h2>
            <form action={updateOrderStatusAction} className="mt-3 space-y-2.5">
              <input type="hidden" name="id" value={order.id} />
              <select
                name="status"
                defaultValue={order.status}
                className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] capitalize focus:border-forest focus:outline-none"
              >
                {STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="w-full rounded-full bg-forest px-5 py-2.5 text-[0.8rem] font-medium text-cream hover:bg-pine"
              >
                Update status
              </button>
            </form>
          </Card>

          <Card className="p-5">
            <h2 className="text-[0.72rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Contact
            </h2>
            {wa ? (
              <a
                href={`https://wa.me/${wa}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-full border border-forest/20 px-4 py-2.5 text-[0.8rem] font-medium text-forest hover:border-forest/40 hover:bg-shell"
              >
                <MessageCircle className="size-4" aria-hidden />
                Message customer
              </a>
            ) : (
              <p className="mt-2 text-[0.78rem] text-muted">No phone number on this order.</p>
            )}
            <p className="mt-3 text-[0.7rem] leading-relaxed text-muted">
              The order was also sent through WhatsApp at checkout. Use this to follow up
              on confirmation.
            </p>
          </Card>
        </div>
      </div>
    </>
  );
}
