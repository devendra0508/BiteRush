import { useNavigate } from 'react-router-dom'
import { useLocationCity } from '../../context/LocationContext'

/**
 * The address bar at the top of the customer app.
 *
 * It only shows where you are — tapping it opens the full "Select Your
 * Location" screen, which is where searching, the map and saved addresses live.
 */
export default function LocationBar() {
  const { city, line, busy } = useLocationCity()
  const navigate = useNavigate()

  return (
    <button
      onClick={() => navigate('/location')}
      className="tap flex w-full items-center gap-3 py-3 text-left"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-wash text-base">
        📍
      </span>

      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-semibold tracking-[0.12em] text-ink-soft uppercase">
          Delivering to
        </span>
        <span className="block truncate text-[15px] leading-tight font-semibold text-ink">
          {busy && !city ? 'Dhoondh rahe hain…' : (city ?? 'Set your location')}
        </span>
        {line && <span className="block truncate text-xs text-ink-soft">{line}</span>}
      </span>

      <span className="shrink-0 rounded-full bg-ink/5 px-3 py-1.5 text-[11px] font-bold text-brand">
        CHANGE
      </span>
    </button>
  )
}
