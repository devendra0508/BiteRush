import { effectivePrice, isRescueActive, savings } from '../../lib/rescue'
import { rupees } from '../../lib/money'

/**
 * One dish on a restaurant's menu, with an add / quantity stepper.
 * Shows the struck-through original price when a rescue deal is live.
 */
export default function MenuItemCard({ item, qty, onAdd, onIncrease, onDecrease }) {
  const onOffer = isRescueActive(item)
  const price = effectivePrice(item)
  const saved = savings(item)
  const unavailable = !item.is_available

  return (
    <div
      className={`flex gap-4 rounded-[20px] bg-white p-4 shadow-[var(--shadow-soft)] ${
        unavailable ? 'opacity-55' : ''
      }`}
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-2">
          <h3 className="text-[15px] leading-snug font-semibold text-ink">{item.name}</h3>
        </div>

        {onOffer && (
          <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-night px-2.5 py-1 text-[10px] font-semibold text-amber">
            🌙 Saving food from waste · {item.rescue_discount_pct}% off
          </span>
        )}

        {/* The price, on a little tag tied to the dish */}
        <div className="mt-2 flex items-baseline gap-2">
          <span className="inline-flex -rotate-1 items-center gap-1.5 rounded-md bg-cream-deep px-2 py-0.5 font-semibold text-ink shadow-[inset_0_1px_2px_rgba(26,26,26,0.1),0_1px_0_rgba(255,255,255,0.8)]">
            <span className="h-1.5 w-1.5 rounded-full bg-white shadow-[inset_0_1px_1px_rgba(26,26,26,0.35)]" />
            {rupees(price)}
          </span>
          {onOffer && (
            <>
              <span className="text-sm text-ink-soft line-through">{rupees(item.price)}</span>
              <span className="text-xs font-semibold text-brand">save {rupees(saved)}</span>
            </>
          )}
        </div>

        {item.description && (
          <p className="mt-1.5 line-clamp-2 text-xs text-ink-soft">{item.description}</p>
        )}

        {unavailable && (
          <p className="mt-2 text-xs font-semibold text-ink-soft">Aaj khatam · Sold out</p>
        )}
      </div>

      {/* Photo in a sunken mat + add button */}
      <div className="relative w-24 shrink-0">
        <div className="deboss aspect-square overflow-hidden rounded-2xl bg-cream-deep">
          {item.image_url ? (
            <img
              src={item.image_url}
              alt={item.name}
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full items-center justify-center text-2xl">🍛</div>
          )}
        </div>

        {!unavailable && (
          <div className="absolute -bottom-2 left-1/2 -translate-x-1/2">
            {qty > 0 ? (
              <div className="flex items-center gap-0.5 rounded-full bg-gradient-to-b from-brand-soft to-brand px-1 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_3px_0_#0d2418,0_5px_10px_rgba(27,67,50,0.3)]">
                <button
                  onClick={onDecrease}
                  aria-label={`Remove one ${item.name}`}
                  className="tap flex h-7 w-7 items-center justify-center rounded-full text-lg leading-none font-bold text-white"
                >
                  −
                </button>
                <span className="min-w-5 text-center text-sm font-bold text-white">{qty}</span>
                <button
                  onClick={onIncrease}
                  aria-label={`Add another ${item.name}`}
                  className="tap flex h-7 w-7 items-center justify-center rounded-full text-lg leading-none font-bold text-white"
                >
                  +
                </button>
              </div>
            ) : (
              <button
                onClick={onAdd}
                className="tap rounded-full bg-gradient-to-b from-white to-cream-deep px-5 py-2 text-sm font-bold text-brand ring-1 ring-brand/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_3px_0_rgba(26,26,26,0.14),0_5px_10px_rgba(26,26,26,0.12)] active:translate-y-[2px] active:shadow-[inset_0_1px_0_rgba(255,255,255,0.9),0_1px_0_rgba(26,26,26,0.14)]"
              >
                ADD
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
