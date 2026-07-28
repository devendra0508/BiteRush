import { Link } from 'react-router-dom'

/**
 * One restaurant in the browse list, styled like a POLAROID pinned to the
 * page: a paper frame around the photo (which sits in a sunken well), the
 * name written underneath like a caption, and stickers slapped on top.
 */
export default function RestaurantCard({ restaurant, rescueCount = 0 }) {
  const { id, name, description, cuisine, address, image_url, is_open, rating, distance } =
    restaurant

  return (
    <Link
      to={`/r/${id}`}
      className="tap block rounded-[20px] bg-white p-3 shadow-[var(--shadow-soft)] hover:shadow-[var(--shadow-lift)]"
    >
      {/* The photo, set into the frame */}
      <div className="deboss relative aspect-[16/9] overflow-hidden rounded-xl bg-cream-deep">
        {image_url ? (
          <img
            src={image_url}
            alt={name}
            loading="lazy"
            className={`h-full w-full object-cover ${is_open ? '' : 'grayscale'}`}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-3xl">🍽️</div>
        )}

        {!is_open && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/55">
            <span className="-rotate-3 rounded-md bg-cream px-4 py-1.5 text-xs font-bold tracking-wide text-ink uppercase shadow-[0_2px_4px_rgba(0,0,0,0.3)]">
              Abhi band hai · Closed
            </span>
          </div>
        )}

        {is_open && rescueCount > 0 && (
          <span className="absolute top-3 left-3 -rotate-2 rounded-full bg-night px-3 py-1 text-[11px] font-semibold text-amber shadow-[0_2px_4px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.15)]">
            🌙 {rescueCount} rescue {rescueCount === 1 ? 'deal' : 'deals'}
          </span>
        )}
      </div>

      {/* The caption under the photo */}
      <div className="px-1.5 pt-3 pb-1">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-lg leading-snug text-ink">{name}</h3>
          {rating != null && (
            <span className="flex shrink-0 items-center gap-1 rounded-full bg-gradient-to-b from-brand-soft to-brand px-2.5 py-1 text-[11px] font-bold text-white shadow-[0_2px_3px_rgba(27,67,50,0.35),inset_0_1px_0_rgba(255,255,255,0.25)]">
              ★ {Number(rating).toFixed(1)}
            </span>
          )}
        </div>

        {/* Cuisine and how far away it is — the two things people scan for */}
        {(cuisine || distance != null) && (
          <p className="mt-1 text-sm font-medium text-ink-soft">
            {cuisine}
            {cuisine && distance != null && ' · '}
            {distance != null && `${distance} km away`}
          </p>
        )}

        {description && (
          <p className="mt-1 line-clamp-2 text-sm text-ink-soft">{description}</p>
        )}
        {address && (
          <p className="mt-2 line-clamp-1 text-xs text-ink-soft/80">📍 {address}</p>
        )}
      </div>
    </Link>
  )
}
