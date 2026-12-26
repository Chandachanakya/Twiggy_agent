import { useEffect, useState } from 'react';
import { Minus, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { computeFeeBreakdown, formatInr } from '../lib/currency.ts';
import type { CartView, OrderPreview } from '../types.ts';

interface CartDrawerProps {
  open: boolean;
  cart: CartView | null;
  preview: OrderPreview | null;
  busy: boolean;
  error: string | null;
  onClose: () => void;
  onUpdateQuantity: (dishId: string, quantity: number) => void;
  onClearCart: () => void;
  onPreviewOrder: (address?: { line1: string; city: string; postal_code: string }) => void;
  onPlaceOrder: (confirmationId: string, highValueConfirmed: boolean) => void;
  onDismissPreview: () => void;
}

export function CartDrawer({
  open,
  cart,
  preview,
  busy,
  error,
  onClose,
  onUpdateQuantity,
  onClearCart,
  onPreviewOrder,
  onPlaceOrder,
  onDismissPreview,
}: CartDrawerProps) {
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);

  // Close drawer with Escape key for keyboard accessibility
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isEmpty = !cart || cart.items.length === 0;
  const feeBreakdown = cart ? computeFeeBreakdown(cart.subtotal, cart.fees) : null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/35"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Your cart and checkout"
        className="relative z-10 w-full max-w-md bg-white h-full border-l border-[#E6E2DC] flex flex-col"
      >
        <div className="px-6 py-4 border-b border-[#E6E2DC] flex items-center justify-between">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-[#1B1917]">Your Cart</h2>
            {cart?.restaurant_name && (
              <p className="text-xs text-[#66605A] truncate">{cart.restaurant_name}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cart"
            className="p-2 rounded-lg text-[#66605A] hover:text-[#1B1917] hover:bg-[#F3F0EB] shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {error && (
            <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {error}
            </div>
          )}

          {isEmpty ? (
            <div className="py-12 text-center text-sm text-[#66605A]">
              Your cart is empty. Add compliant dishes from any open restaurant to preview your bill.
            </div>
          ) : (
            <>
              <div className="divide-y divide-[#E6E2DC]">
                {cart.items.map((item) => (
                  <div
                    key={item.dish_id}
                    data-testid="cart-item-row"
                    className="py-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#1B1917] leading-snug line-clamp-2">
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs font-mono tabular-nums text-[#66605A]">
                        {formatInr(item.unit_price)} each
                      </p>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span className="text-sm font-mono font-bold tabular-nums text-[#1B1917]">
                        {formatInr(item.line_total)}
                      </span>
                      <div className="flex items-center gap-1">
                        <div className="flex items-center gap-1 border border-[#D8D3CA] rounded-lg px-1 py-0.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onUpdateQuantity(item.dish_id, item.quantity - 1)}
                            aria-label={`Decrease quantity of ${item.name}`}
                            className="p-1 text-[#66605A] hover:text-[#1B1917] disabled:opacity-50"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center text-xs font-mono tabular-nums font-semibold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => onUpdateQuantity(item.dish_id, item.quantity + 1)}
                            aria-label={`Increase quantity of ${item.name}`}
                            className="p-1 text-[#66605A] hover:text-[#1B1917] disabled:opacity-50"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => onUpdateQuantity(item.dish_id, 0)}
                          aria-label={`Remove ${item.name} from cart`}
                          className="p-1.5 rounded-lg text-[#66605A] hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={onClearCart}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#66605A] hover:text-red-700 disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear cart</span>
              </button>

              {cart.violations.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 space-y-1">
                  {cart.violations.map((v, i) => (
                    <p key={i}>{v}</p>
                  ))}
                </div>
              )}

              <div className="border-t border-[#E6E2DC] pt-4 space-y-2 text-sm">
                <div className="flex justify-between text-[#66605A]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums text-[#1B1917]" data-testid="cart-subtotal">
                    {formatInr(cart.subtotal, { allowZero: true })}
                  </span>
                </div>

                {feeBreakdown?.exactMatch ? (
                  <>
                    <div className="flex justify-between text-xs text-[#66605A]">
                      <span>Delivery fee {cart.subtotal >= 499 ? '(Free ≥ ₹499)' : ''}</span>
                      <span
                        className={`font-mono tabular-nums ${
                          feeBreakdown.deliveryFee === 0 ? 'font-medium text-emerald-700' : ''
                        }`}
                      >
                        {feeBreakdown.deliveryFee === 0
                          ? 'Free'
                          : formatInr(feeBreakdown.deliveryFee)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-[#66605A]">
                      <span>Platform fee</span>
                      <span className="font-mono tabular-nums">
                        {formatInr(feeBreakdown.platformFee)}
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-[#66605A]">
                      <span>GST (5%)</span>
                      <span className="font-mono tabular-nums">
                        {formatInr(feeBreakdown.taxes, { allowZero: true })}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between text-xs text-[#66605A]">
                    <span>Delivery, fee &amp; GST</span>
                    <span className="font-mono tabular-nums">
                      {formatInr(cart.fees, { allowZero: true })}
                    </span>
                  </div>
                )}

                <div className="flex justify-between text-base font-bold text-[#1B1917] pt-2 border-t border-[#E6E2DC]">
                  <span>Total</span>
                  <span className="font-mono tabular-nums" data-testid="cart-total">
                    {formatInr(cart.total, { allowZero: true })}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-[#66605A] pt-1">
                  <span>Budget remaining (limit {formatInr(cart.budget, { allowZero: true })})</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      cart.remaining_budget < 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatInr(cart.remaining_budget, { allowZero: true, allowNegative: true })}
                  </span>
                </div>
                <div className="flex justify-between text-xs text-[#66605A]">
                  <span>Estimated delivery</span>
                  <span className="font-mono tabular-nums">
                    ~{cart.eta_minutes} min ({cart.distance_km} km)
                  </span>
                </div>
              </div>

              {preview && (
                <div
                  data-testid="order-preview-card"
                  className="rounded-xl border border-[#C2410C]/40 bg-[#FFF8F4] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#9A3412]">
                      <ShieldCheck className="h-4 w-4" />
                      <span>Order preview ready</span>
                    </div>
                    <button
                      type="button"
                      onClick={onDismissPreview}
                      className="text-xs text-[#66605A] hover:text-[#1B1917]"
                    >
                      Dismiss
                    </button>
                  </div>

                  <p className="text-xs text-[#1B1917] leading-relaxed">
                    {preview.summary_for_user}
                  </p>

                  {preview.items.length > 0 && (
                    <div className="border-t border-[#C2410C]/15 pt-2.5 space-y-1 text-xs">
                      {preview.items.map((item) => (
                        <div key={item.dish_id} className="flex justify-between gap-2 text-[#1B1917]">
                          <span className="truncate">
                            {item.quantity}× {item.name} ({formatInr(item.unit_price)})
                          </span>
                          <span className="font-mono tabular-nums font-medium shrink-0">
                            {formatInr(item.line_total)}
                          </span>
                        </div>
                      ))}
                      <div className="flex justify-between pt-1.5 border-t border-[#C2410C]/15 font-semibold text-[#1B1917]">
                        <span>Preview total (incl. {formatInr(preview.fees, { allowZero: true })} fees/GST)</span>
                        <span className="font-mono tabular-nums" data-testid="preview-total">
                          {formatInr(preview.total, { allowZero: true })}
                        </span>
                      </div>
                    </div>
                  )}

                  <p className="text-[11px] font-mono tabular-nums text-[#66605A]">
                    Confirmation {preview.confirmation_id} · expires{' '}
                    {new Date(preview.expires_at).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>

                  {preview.requires_extra_high_value_confirm && (
                    <label className="flex items-start gap-2 text-xs text-[#9A3412] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={highValueConfirmed}
                        onChange={(e) => setHighValueConfirmed(e.target.checked)}
                        className="mt-0.5 h-4 w-4 accent-[#C2410C]"
                      />
                      <span>
                        This order exceeds ₹2,000. I explicitly confirm placing this high-value order.
                      </span>
                    </label>
                  )}

                  <button
                    type="button"
                    disabled={
                      busy || (preview.requires_extra_high_value_confirm && !highValueConfirmed)
                    }
                    onClick={() => onPlaceOrder(preview.confirmation_id, highValueConfirmed)}
                    className="w-full rounded-lg bg-[#C2410C] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#9A3412] disabled:opacity-50"
                  >
                    {busy
                      ? 'Placing order...'
                      : `Confirm & Place Order (${formatInr(preview.total, { allowZero: true })})`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {!isEmpty && !preview && (
          <div className="p-6 border-t border-[#E6E2DC]">
            <button
              type="button"
              disabled={busy || cart.violations.length > 0}
              onClick={() => {
                setHighValueConfirmed(false);
                onPreviewOrder();
              }}
              className="w-full rounded-lg bg-[#C2410C] px-4 py-3 text-sm font-semibold text-white hover:bg-[#9A3412] disabled:bg-[#D8D3CA] disabled:text-[#66605A]"
            >
              {busy ? 'Validating cart...' : `Preview Order (${formatInr(cart.total, { allowZero: true })})`}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
