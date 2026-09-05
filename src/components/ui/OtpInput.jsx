import { useEffect, useRef } from 'react'

/**
 * One box per digit of a verification code.
 *
 * Typing moves you forward, backspace moves you back, and pasting the whole
 * code from the email fills every box at once — which is what most people
 * actually do.
 *
 * `length` follows whatever Supabase is set to send (6 to 10 digits), so the
 * boxes shrink a little as the code gets longer and still fit on a phone.
 */
export default function OtpInput({ value = '', onChange, length = 6, disabled = false, autoFocus = true }) {
  const boxes = useRef([])

  useEffect(() => {
    if (autoFocus) boxes.current[0]?.focus()
  }, [autoFocus])

  /** Digits only, never longer than the code. */
  const clean = (s) => s.replace(/\D/g, '').slice(0, length)

  function setDigit(index, digit) {
    const next = value.padEnd(length, ' ').split('')
    next[index] = digit || ' '
    onChange(clean(next.join('').replace(/ /g, '')))
    if (digit && index < length - 1) boxes.current[index + 1]?.focus()
  }

  function handleKeyDown(e, index) {
    if (e.key === 'Backspace' && !value[index] && index > 0) {
      boxes.current[index - 1]?.focus()
    }
    if (e.key === 'ArrowLeft' && index > 0) boxes.current[index - 1]?.focus()
    if (e.key === 'ArrowRight' && index < length - 1) boxes.current[index + 1]?.focus()
  }

  function handlePaste(e) {
    e.preventDefault()
    const pasted = clean(e.clipboardData.getData('text'))
    if (!pasted) return
    onChange(pasted)
    boxes.current[Math.min(pasted.length, length - 1)]?.focus()
  }

  // Long codes need slimmer boxes to stay on one line on a small phone.
  const roomy = length <= 6
  const size = roomy ? 'h-14 text-2xl' : 'h-12 text-xl'
  const gap = roomy ? 'gap-2' : 'gap-1.5'

  return (
    <div className={`flex justify-between ${gap}`} onPaste={handlePaste}>
      {Array.from({ length }, (_, i) => (
        <input
          key={i}
          ref={(el) => (boxes.current[i] = el)}
          value={value[i] ?? ''}
          onChange={(e) => setDigit(i, clean(e.target.value).slice(-1))}
          onKeyDown={(e) => handleKeyDown(e, i)}
          onFocus={(e) => e.target.select()}
          disabled={disabled}
          inputMode="numeric"
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Digit ${i + 1} of ${length}`}
          className={`${size} w-full min-w-0 rounded-2xl border border-ink/15 bg-white text-center font-bold text-ink
            shadow-[inset_0_2px_4px_rgba(26,26,26,0.07),inset_0_-1px_0_rgba(255,255,255,0.7)]
            focus:border-brand focus:shadow-[inset_0_2px_4px_rgba(26,26,26,0.07),0_0_0_3px_rgba(27,67,50,0.12)]
            focus:outline-none disabled:opacity-50`}
        />
      ))}
    </div>
  )
}
