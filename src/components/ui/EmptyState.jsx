/**
 * Shown when a list has nothing in it — a stitched cloth patch on the page,
 * instead of a blank screen.
 */
export default function EmptyState({ emoji = '🍽️', title, body, action }) {
  return (
    <div className="stitched flex flex-col items-center rounded-[20px] bg-cream-deep/60 px-6 py-16 text-center shadow-[inset_0_2px_5px_rgba(26,26,26,0.06),inset_0_-1px_0_rgba(255,255,255,0.7)]">
      <span className="text-4xl drop-shadow-[0_2px_1px_rgba(26,26,26,0.15)]">{emoji}</span>
      <h3 className="mt-4 text-xl text-ink">{title}</h3>
      {body && <p className="mt-2 max-w-xs text-sm text-ink-soft">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  )
}
