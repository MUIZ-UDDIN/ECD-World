import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MessageCircle } from "lucide-react";
import { ChannelPill, PaymentPill, StatusPill } from "@/components/owner/ui";
import { ownerUpdateOrderAction } from "@/lib/owner-actions";
import { formatDateTime, formatPrice, PAYMENT_METHODS, STATUS_LABELS } from "@/lib/owner-format";
import { getOwnerOrder } from "@/lib/owner-stats";

export const dynamic = "force-dynamic";

const STATUSES = ["new", "confirmed", "packed", "shipped", "delivered", "cancelled"];

function waNumber(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("92")) return digits;
  if (digits.startsWith("0")) return `92${digits.slice(1)}`;
  return digits;
}

export default async function OwnerOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await getOwnerOrder(id);
  if (!order) notFound();

  const wa = waNumber(order.phone);
  const paymentOptions = PAYMENT_METHODS.includes(order.paymentMethod as (typeof PAYMENT_METHODS)[number])
    ? [...PAYMENT_METHODS]
    : [...PAYMENT_METHODS, order.paymentMethod];

  return (
    <div>
      <Link
        prefetch={false}
        href="/owner/orders"
        className="inline-flex items-center gap-1.5 text-[0.78rem] text-muted hover:text-forest"
      >
        <ArrowLeft className="size-3.5" /> Orders
      </Link>

      <div className="mt-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[0.64rem] font-semibold tracking-[0.18em] text-clay uppercase">
            {formatDateTime(order.createdAt)}
          </p>
          <h1 className="mt-1 font-display text-[2rem] leading-tight tracking-[-0.02em] text-forest">
            {order.reference}
          </h1>
          <p className="mt-1 text-[0.84rem] text-muted">
            {order.customerName} · {order.city}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <StatusPill status={order.status} />
          <ChannelPill channel={order.channel} />
          <PaymentPill method={order.paymentMethod} />
        </div>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="overflow-hidden rounded-2xl border border-line bg-white/70">
            <table className="w-full text-left text-[0.82rem]">
              <tbody className="divide-y divide-line">
                {order.items.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <p className="font-medium text-ink">{item.name}</p>
                      <p className="text-[0.68rem] text-muted">{item.productSlug}</p>
                    </td>
                    <td className="px-2 py-3 whitespace-nowrap text-muted">× {item.quantity}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      {item.unitPrice === null ? (
                        <span className="text-clay">On request</span>
                      ) : (
                        <span className="text-forest">{formatPrice(item.unitPrice * item.quantity)}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="border-t border-line bg-shell/40 px-4 py-3 text-[0.82rem]">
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
          </div>

          <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Delivery
            </h2>
            <dl className="mt-3 grid grid-cols-2 gap-3 text-[0.84rem]">
              <div>
                <dt className="text-[0.64rem] tracking-[0.1em] text-muted uppercase">Name</dt>
                <dd className="mt-0.5 text-ink">{order.customerName}</dd>
              </div>
              <div>
                <dt className="text-[0.64rem] tracking-[0.1em] text-muted uppercase">Phone</dt>
                <dd className="mt-0.5 text-ink">{order.phone}</dd>
              </div>
              <div>
                <dt className="text-[0.64rem] tracking-[0.1em] text-muted uppercase">Payment</dt>
                <dd className="mt-0.5 text-ink">{order.paymentMethod}</dd>
              </div>
              <div>
                <dt className="text-[0.64rem] tracking-[0.1em] text-muted uppercase">Order came from</dt>
                <dd className="mt-0.5">
                  <ChannelPill channel={order.channel} />
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <dt className="text-[0.64rem] tracking-[0.1em] text-muted uppercase">City</dt>
                <dd className="mt-0.5 text-ink">{order.city}</dd>
              </div>
              <div className="col-span-2">
                <dt className="text-[0.64rem] tracking-[0.1em] text-muted uppercase">Address</dt>
                <dd className="mt-0.5 whitespace-pre-line text-ink">{order.address}</dd>
              </div>
              {order.notes && (
                <div className="col-span-2">
                  <dt className="text-[0.64rem] tracking-[0.1em] text-muted uppercase">Notes</dt>
                  <dd className="mt-0.5 whitespace-pre-line text-ink">{order.notes}</dd>
                </div>
              )}
            </dl>
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-2xl border border-line bg-white/70 p-4 sm:p-5">
            <h2 className="text-[0.66rem] font-semibold tracking-[0.16em] text-muted uppercase">
              Update order
            </h2>
            <form action={ownerUpdateOrderAction} className="mt-3 space-y-3">
              <input type="hidden" name="id" value={order.id} />

              <label className="block">
                <span className="mb-1.5 block text-[0.72rem] font-medium text-forest">Status</span>
                <select
                  name="status"
                  defaultValue={order.status}
                  className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
                >
                  {STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {STATUS_LABELS[status]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block">
                <span className="mb-1.5 block text-[0.72rem] font-medium text-forest">
                  Payment method
                </span>
                <select
                  name="paymentMethod"
                  defaultValue={order.paymentMethod}
                  className="w-full rounded-xl border border-line bg-white/80 px-3.5 py-2.5 text-[0.86rem] focus:border-forest focus:outline-none"
                >
                  {paymentOptions.map((method) => (
                    <option key={method} value={method}>
                      {method}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="submit"
                className="w-full rounded-full bg-forest px-5 py-2.5 text-[0.8rem] font-medium text-cream transition-colors hover:bg-pine"
              >
                Save changes
              </button>
              <p className="text-[0.7rem] leading-relaxed text-muted">
                Changes are logged as “Owner” in the activity feed.
              </p>
            </form>
          </div>

          {wa && (
            <a
              href={`https://wa.me/${wa}`}
              target="_blank"
              rel="noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-full border border-forest/20 bg-white/70 px-4 py-2.5 text-[0.8rem] font-medium text-forest transition-colors hover:border-forest/40 hover:bg-shell"
            >
              <MessageCircle className="size-4" aria-hidden />
              Message customer on WhatsApp
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
