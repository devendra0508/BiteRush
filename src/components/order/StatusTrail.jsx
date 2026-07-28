import { ORDER_FLOW } from '../../lib/config'

/**
 * The four-step progress trail on the tracking screen.
 * Steps already passed are filled in; the current one is highlighted.
 */
export default function StatusTrail({ status }) {
  const at = ORDER_FLOW.findIndex((s) => s.value === status)

  return (
    <ol className="space-y-0">
      {ORDER_FLOW.map((step, i) => {
        const done = i < at
        const current = i === at
        const last = i === ORDER_FLOW.length - 1

        return (
          <li key={step.value} className="flex gap-4">
            {/* Dot and the line joining it to the next one */}
            <div className="flex flex-col items-center">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  done
                    ? 'bg-brand text-white'
                    : current
                      ? 'bg-amber text-ink'
                      : 'bg-ink/10 text-ink-soft'
                }`}
              >
                {done ? '✓' : i + 1}
              </span>
              {!last && (
                <span className={`w-0.5 flex-1 ${done ? 'bg-brand' : 'bg-ink/10'}`} />
              )}
            </div>

            <div className={`pb-6 ${current ? '' : 'opacity-70'}`}>
              <p
                className={`text-[15px] font-semibold ${
                  current ? 'text-ink' : done ? 'text-brand' : 'text-ink-soft'
                }`}
              >
                {step.label}
              </p>
              <p className="text-xs text-ink-soft">{step.hint}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
