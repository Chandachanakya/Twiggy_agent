import { ArrowRight, PackageCheck, RotateCcw } from 'lucide-react';
import { formatInr } from '../lib/currency.ts';
import type { OrderRecord } from '../types.ts';

interface OrdersViewProps {
  orders: OrderRecord[];
  loading: boolean;
  error: string | null;
  busyOrderId: string | null;
  onRetry: () => void;
  onAdvanceOrder: (orderId: string) => void;
  onCancelOrder: (orderId: string) => void;
}

const STATUS_LABEL: Record<OrderRecord['status'], string> = {
  confirmed: 'Confirmed',
  preparing: 'Preparing',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
  cancelled: 'Cancelled',
};

const NEXT_LABEL: Partial<Record<OrderRecord['status'], string>> = {
  confirmed: 'Simulate: Preparing',
  preparing: 'Simulate: Out for delivery',
  out_for_delivery: 'Simulate: Delivered',
};

export function OrdersView({
  orders,
  loading,
  error,
  busyOrderId,
  onRetry,
  onAdvanceOrder,
  onCancelOrder,
}: OrdersViewProps) {
  return (
    <section className="mx-auto max-w-5xl px-4 sm:px-6 py-8">
      <div className="pb-6 border-b border-[#E6E2DC]">
        <h1 className="font-display text-3xl font-bold tracking-tight text-[#1B1917]">
          Your Orders
        </h1>
        <p className="mt-1 text-sm text-[#66605A]">
          Track active deliveries, cancel eligible orders, or step through the order lifecycle.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="self-start sm:self-auto inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-800 hover:bg-red-100 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-6 space-y-4">
          <div className="h-36 rounded-xl border border-[#E6E2DC] bg-white animate-pulse" />
        </div>
      ) : orders.length === 0 ? (
        <div className="mt-6 rounded-xl border border-[#E6E2DC] bg-white p-12 text-center">
          <PackageCheck className="mx-auto h-6 w-6 text-[#66605A] mb-3" />
          <h2 className="font-display text-lg font-semibold text-[#1B1917]">No orders yet</h2>
          <p className="mt-1 text-sm text-[#66605A]">
            Once you confirm an order preview, it will appear here with live status tracking.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-5">
          {orders.map((order) => {
            const canCancel = order.status === 'confirmed' || order.status === 'preparing';
            const nextAction = NEXT_LABEL[order.status];
            const isBusy = busyOrderId === order.order_id;

            return (
              <article
                key={order.order_id}
                className="rounded-xl border border-[#E6E2DC] bg-white p-5 sm:p-6 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-mono tabular-nums text-[#66605A]">
                      {order.order_id} · {new Date(order.created_at).toLocaleString()}
                    </p>
                    <h2 className="mt-1 font-display text-xl font-semibold text-[#1B1917]">
                      {order.restaurant_name}
                    </h2>
                    <p className="text-xs text-[#66605A]">
                      Deliver to {order.delivery_address.line1}, {order.delivery_address.city} · ETA ~{order.eta_minutes} min
                    </p>
                  </div>

                  <div className="text-left sm:text-right shrink-0">
                    <span
                      className={`text-xs font-semibold ${
                        order.status === 'cancelled'
                          ? 'text-red-700'
                          : order.status === 'delivered'
                          ? 'text-emerald-700'
                          : 'text-[#C2410C]'
                      }`}
                    >
                      {STATUS_LABEL[order.status]}
                    </span>
                    <p className="font-mono tabular-nums text-lg font-bold text-[#1B1917]">
                      {formatInr(order.total, { allowZero: true })}
                    </p>
                  </div>
                </div>

                <div className="border-t border-[#E6E2DC] pt-3 space-y-1.5 text-sm text-[#1B1917]">
                  {order.items.map((item, idx) => (
                    <div key={idx} className="flex justify-between gap-3">
                      <span className="min-w-0">
                        {item.quantity}× {item.name}{' '}
                        <span className="text-xs font-mono tabular-nums text-[#66605A]">
                          ({formatInr(item.unit_price)})
                        </span>
                      </span>
                      <span className="font-mono tabular-nums font-medium text-[#1B1917] shrink-0">
                        {formatInr(item.line_total)}
                      </span>
                    </div>
                  ))}
                  <div className="flex justify-between text-xs text-[#66605A] pt-1.5 border-t border-[#F3F0EB]">
                    <span>Subtotal {formatInr(order.subtotal, { allowZero: true })} · Fees &amp; GST</span>
                    <span className="font-mono tabular-nums">
                      {formatInr(order.fees, { allowZero: true })}
                    </span>
                  </div>
                </div>

                {order.status_history.length > 0 && (
                  <div className="border-t border-[#E6E2DC] pt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#66605A]">
                    {order.status_history.map((entry, idx) => (
                      <span key={idx}>
                        {STATUS_LABEL[entry.status as OrderRecord['status']] ?? entry.status}{' '}
                        <span className="font-mono tabular-nums">
                          {new Date(entry.at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </span>
                    ))}
                  </div>
                )}

                {(nextAction || canCancel) && (
                  <div className="pt-2 flex flex-wrap items-center gap-3">
                    {nextAction && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onAdvanceOrder(order.order_id)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B1917] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#33302C] disabled:opacity-50"
                      >
                        <span>{nextAction}</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => onCancelOrder(order.order_id)}
                        className="rounded-lg border border-red-200 bg-white px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
                      >
                        Cancel Order
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
