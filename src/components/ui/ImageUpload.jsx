import { useRef, useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { uploadImage } from '../../lib/storage'

/**
 * Pick a photo, upload it, and hand back the public URL.
 *
 * `value` is the URL currently saved (or null), and `onChange(url)` fires
 * with the new one. The picture is uploaded straight away so the form only
 * ever has to save a short piece of text.
 */
export default function ImageUpload({
  label,
  value,
  onChange,
  hint,
  aspect = 'aspect-[16/9]',
  fallback = '🍽️',
}) {
  const { user } = useAuth()
  const fileRef = useRef(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleFile(e) {
    const file = e.target.files?.[0]
    // Clear it so picking the same file twice still counts as a change.
    e.target.value = ''
    if (!file) return

    setBusy(true)
    setError('')
    try {
      onChange(await uploadImage(file, user.id))
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      {label && <span className="mb-1.5 block text-sm font-semibold text-ink">{label}</span>}

      <div
        className={`relative w-full overflow-hidden rounded-[20px] border border-ink/10 bg-cream-deep ${aspect}`}
      >
        {value ? (
          <img src={value} alt="" className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-4xl opacity-60">
            {fallback}
          </div>
        )}

        {busy && (
          <div className="absolute inset-0 flex items-center justify-center bg-ink/45">
            <div className="h-7 w-7 animate-spin rounded-full border-[3px] border-white/30 border-t-white" />
          </div>
        )}
      </div>

      <div className="mt-2 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          className="tap rounded-full border border-ink/15 px-4 py-2 text-xs font-semibold text-ink disabled:opacity-50"
        >
          {value ? 'Change photo' : 'Upload photo'}
        </button>
        {value && !busy && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="tap rounded-full px-4 py-2 text-xs font-semibold text-ink-soft"
          >
            Remove
          </button>
        )}
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        onChange={handleFile}
        className="hidden"
      />

      {error ? (
        <p className="mt-1.5 text-xs text-danger">{error}</p>
      ) : (
        hint && <p className="mt-1.5 text-xs text-ink-soft">{hint}</p>
      )}
    </div>
  )
}
