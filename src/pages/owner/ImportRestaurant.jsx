import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import Papa from 'papaparse'
import { supabase } from '../../lib/supabase'
import { useOwner } from '../../context/OwnerContext'
import { parseMenuRows, restaurantNameFromUrl, SAMPLE_CSV, saveDraft } from '../../lib/importers'
import { enrichRestaurant } from '../../lib/enrich'
import { friendlyError } from '../../lib/validate'
import { rupees } from '../../lib/money'
import OwnerShell from '../../components/layout/OwnerShell'
import Button from '../../components/ui/Button'
import Input from '../../components/ui/Input'

/** Turn the sample into a file the browser downloads. */
function downloadSample() {
  const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'biterush-menu-sample.csv'
  a.click()
  URL.revokeObjectURL(url)
}

/**
 * Quick Import — two shortcuts for an owner who is setting up.
 *
 *   1. Paste a Swiggy/Zomato link: we read the restaurant's name straight
 *      out of the web address. Their page is never fetched or scraped.
 *   2. Upload the menu as a CSV: every row is checked before anything is
 *      saved, and nothing is inserted until the owner sees the preview.
 */
export default function ImportRestaurant() {
  const { restaurant, hasRestaurant } = useOwner()
  const navigate = useNavigate()
  const fileRef = useRef(null)

  // --- Step 1: the link ---
  const [link, setLink] = useState('')
  const detected = link.trim() ? restaurantNameFromUrl(link) : null

  // The auto-filled details, once the server has looked them up.
  const [filling, setFilling] = useState(false)
  const [filled, setFilled] = useState(null)
  const [fillError, setFillError] = useState('')

  /** Ask the server for the address, map pin and a draft description. */
  async function autoFill() {
    if (!detected || filling) return
    setFilling(true)
    setFillError('')
    setFilled(null)
    try {
      setFilled(await enrichRestaurant({ name: detected.name }))
    } catch (err) {
      setFillError(friendlyError(err, 'Details nahi mil paayi 😅 — naam khud bhar lo.'))
    } finally {
      setFilling(false)
    }
  }

  /** Carry everything we found to the restaurant form. */
  function applyDetails(details) {
    saveDraft(details)
    navigate(`/owner/restaurant?name=${encodeURIComponent(details.name)}`)
  }

  // --- Step 2: the menu file ---
  const [rows, setRows] = useState([])
  const [problems, setProblems] = useState([])
  const [fileName, setFileName] = useState('')
  const [fileError, setFileError] = useState('')
  const [importing, setImporting] = useState(false)
  const [done, setDone] = useState(0)

  function resetFile() {
    setRows([])
    setProblems([])
    setFileName('')
    setFileError('')
    setDone(0)
  }

  function handleFile(e) {
    const file = e.target.files?.[0]
    e.target.value = '' // so picking the same file twice still counts
    if (!file) return

    resetFile()
    setFileName(file.name)

    const lower = file.name.toLowerCase()

    if (lower.endsWith('.xlsx') || lower.endsWith('.xls')) {
      setFileError(
        'Bhai, Excel file seedha nahi padh sakte 😅 — Excel mein File → Save As → ' +
          'CSV (Comma delimited) karo, phir woh file upload karo.',
      )
      return
    }
    if (!lower.endsWith('.csv') && file.type !== 'text/csv') {
      setFileError('Sirf CSV file chalegi 😅 — .csv wali file choose karo.')
      return
    }
    if (file.size > 2 * 1024 * 1024) {
      setFileError('File 2 MB se choti honi chahiye. Itna bada menu? Do parts mein upload karo.')
      return
    }

    Papa.parse(file, {
      header: true,
      skipEmptyLines: 'greedy',
      complete: ({ data, meta }) => {
        const headers = meta?.fields ?? []
        const hasName = headers.some((h) =>
          ['item_name', 'name', 'item', 'dish'].includes(String(h).trim().toLowerCase().replace(/\s+/g, '_')),
        )
        const hasPrice = headers.some((h) =>
          ['price', 'cost', 'amount', 'rate'].includes(String(h).trim().toLowerCase()),
        )

        if (!hasName || !hasPrice) {
          setFileError(
            'File mein zaroori columns nahi mile 😅 — kam se kam "item_name" aur "price" ' +
              'chahiye. Neeche se sample CSV download karke dekh lo.',
          )
          return
        }

        const parsed = parseMenuRows(data)
        if (!parsed.rows.length) {
          setFileError('Ek bhi sahi dish nahi mili is file mein 😅 — sample CSV se format check karo.')
        }
        setRows(parsed.rows)
        setProblems(parsed.problems)
        if (parsed.skipped) {
          setProblems((p) => [
            ...p,
            { line: 0, message: `Pehli 200 dishes hi li hain — baaki ${parsed.skipped} chhod di.` },
          ])
        }
      },
      error: () => setFileError('File padhi nahi gayi 😅 — dobara try karo.'),
    })
  }

  /** Save every checked row to this restaurant's menu. */
  async function importRows() {
    if (!rows.length || importing) return
    setImporting(true)
    setFileError('')

    const { error } = await supabase
      .from('menu_items')
      .insert(rows.map((r) => ({ ...r, restaurant_id: restaurant.id })))

    setImporting(false)
    if (error) {
      setFileError(friendlyError(error, 'Menu save nahi hua 😅 — thodi der baad try karo.'))
      return
    }

    setDone(rows.length)
    setRows([])
    setTimeout(() => navigate('/owner/menu'), 1200)
  }

  return (
    <OwnerShell>
      <header className="pt-10 pb-6">
        <p className="text-xs font-semibold tracking-[0.18em] text-brand uppercase">
          Quick Import
        </p>
        <h1 className="mt-2 text-3xl leading-tight text-ink">Shortcut se shuru karo 📋</h1>
        <p className="mt-2 text-[15px] text-ink-soft">
          Paste a link to fill in your restaurant name, or upload your menu as a file
          instead of typing every dish.
        </p>
      </header>

      {/* ---- 1. The link ---- */}
      <section className="rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
        <h2 className="text-sm font-semibold tracking-wide text-ink-soft uppercase">
          1 · Restaurant ka naam
        </h2>
        <p className="mt-2 mb-4 text-sm text-ink-soft">
          Paste your Swiggy or Zomato page link. We only read the name out of the web
          address — we never open their page or copy anything from it.
        </p>

        <Input
          label="Swiggy / Zomato link"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          placeholder="https://www.swiggy.com/restaurants/pizza-palace-bhopal-123456"
          maxLength={300}
        />

        {link.trim() && (
          detected ? (
            <div className="mt-4 rounded-2xl bg-brand-wash p-4">
              <p className="text-xs font-semibold tracking-wide text-brand uppercase">
                Naam mil gaya ({detected.source})
              </p>
              <p className="mt-1 text-lg font-semibold text-ink">{detected.name}</p>
              <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                <Button variant="brand" full loading={filling} onClick={autoFill}>
                  ✨ Auto-fill everything
                </Button>
                <Button variant="ghost" full onClick={() => applyDetails({ name: detected.name })}>
                  Just the name
                </Button>
              </div>
              <p className="mt-2 text-xs text-ink-soft">
                Auto-fill finds the real address and map pin on OpenStreetMap, and
                suggests a cuisine and description from the name.
              </p>
            </div>
          ) : (
            <p className="mt-3 rounded-2xl bg-amber/15 px-4 py-3 text-sm text-ink">
              Is link mein naam nahi mila 😅 — restaurant ke page ka poora link paste karo.
            </p>
          )
        )}

        {fillError && (
          <p className="mt-3 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{fillError}</p>
        )}

        {/* What the lookup found — everything here is editable afterwards */}
        {filled && (
          <div className="mt-4 rounded-2xl border border-ink/10 p-4">
            <p className="text-xs font-semibold tracking-wide text-ink-soft uppercase">
              Yeh mila — sab edit ho sakta hai
            </p>

            <dl className="mt-3 space-y-2 text-sm">
              <div>
                <dt className="text-xs text-ink-soft">Name</dt>
                <dd className="font-semibold text-ink">{filled.name}</dd>
              </div>
              {filled.cuisine && (
                <div>
                  <dt className="text-xs text-ink-soft">Cuisine · guessed from the name</dt>
                  <dd className="text-ink">{filled.cuisine}</dd>
                </div>
              )}
              {filled.description && (
                <div>
                  <dt className="text-xs text-ink-soft">Description · suggested</dt>
                  <dd className="text-ink">{filled.description}</dd>
                </div>
              )}
              {filled.city && (
                <div>
                  <dt className="text-xs text-ink-soft">City · from OpenStreetMap</dt>
                  <dd className="text-ink">
                    {filled.city}
                    {filled.address ? ` · ${filled.address}` : ''}
                  </dd>
                </div>
              )}
              {filled.lat != null && (
                <div>
                  <dt className="text-xs text-ink-soft">Map pin</dt>
                  <dd className="text-ink">
                    {filled.lat.toFixed(5)}, {filled.lng.toFixed(5)}
                  </dd>
                </div>
              )}
            </dl>

            {!filled.foundOnMap && (
              <p className="mt-3 text-xs text-ink-soft">
                Map par yeh jagah nahi mili — city aur pin khud daal dena.
              </p>
            )}
            {filled.aiNote && <p className="mt-2 text-xs text-ink-soft">{filled.aiNote}</p>}

            <p className="mt-3 rounded-xl bg-amber/10 px-3 py-2 text-xs text-ink">
              ⚠️ Cuisine aur description sirf naam dekh ke guess ki hain — padh ke theek
              kar lena before customers see it.
            </p>

            <div className="mt-4">
              <Button variant="brand" full onClick={() => applyDetails(filled)}>
                Use these details &amp; continue
              </Button>
            </div>
          </div>
        )}
      </section>

      {/* ---- 2. The menu file ---- */}
      <section className="mt-4 rounded-[20px] bg-white p-5 shadow-[var(--shadow-soft)]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-wide text-ink-soft uppercase">
              2 · Poora menu upload karo
            </h2>
            <p className="mt-2 text-sm text-ink-soft">
              A CSV file with columns <strong className="text-ink">item_name</strong>,
              description, <strong className="text-ink">price</strong>, category.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-3">
          <Button variant="ghost" size="sm" onClick={downloadSample}>
            ⬇ Download sample CSV
          </Button>
          <Button
            variant="brand"
            size="sm"
            onClick={() => fileRef.current?.click()}
            disabled={!hasRestaurant}
          >
            📄 Choose CSV file
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept=".csv,text/csv,.xlsx,.xls"
            onChange={handleFile}
            className="hidden"
          />
        </div>

        {!hasRestaurant && (
          <p className="mt-4 rounded-2xl bg-amber/15 px-4 py-3 text-sm text-ink">
            Pehle restaurant banao, phir menu upload kar paoge.{' '}
            <Link to="/owner/restaurant" className="font-semibold text-brand underline">
              Restaurant banao →
            </Link>
          </p>
        )}

        {fileName && !fileError && (
          <p className="mt-4 text-xs text-ink-soft">📄 {fileName}</p>
        )}

        {fileError && (
          <p className="mt-4 rounded-2xl bg-danger/8 px-4 py-3 text-sm text-danger">{fileError}</p>
        )}

        {done > 0 && (
          <p className="mt-4 rounded-2xl bg-brand-wash px-4 py-3 text-sm font-semibold text-brand">
            ✅ {done} {done === 1 ? 'dish' : 'dishes'} menu mein add ho gayi! Le chalte hain…
          </p>
        )}

        {/* Preview before anything is saved */}
        {rows.length > 0 && (
          <div className="mt-5">
            <div className="mb-2 flex items-baseline justify-between">
              <h3 className="text-sm font-semibold text-ink">
                {rows.length} {rows.length === 1 ? 'dish' : 'dishes'} ready
              </h3>
              <button onClick={resetFile} className="tap text-xs font-semibold text-ink-soft">
                Clear
              </button>
            </div>

            <div className="max-h-72 overflow-auto rounded-2xl border border-ink/10">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 bg-cream-deep text-xs text-ink-soft uppercase">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Dish</th>
                    <th className="px-3 py-2 font-semibold">Category</th>
                    <th className="px-3 py-2 text-right font-semibold">Price</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className={i % 2 ? 'bg-cream/40' : ''}>
                      <td className="px-3 py-2">
                        <span className="font-medium text-ink">{r.name}</span>
                        {r.description && (
                          <span className="block truncate text-xs text-ink-soft">
                            {r.description}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-ink-soft capitalize">{r.category}</td>
                      <td className="px-3 py-2 text-right font-semibold text-ink">
                        {rupees(r.price)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-4">
              <Button variant="brand" size="lg" full loading={importing} onClick={importRows}>
                Import {rows.length} {rows.length === 1 ? 'dish' : 'dishes'}
              </Button>
            </div>
          </div>
        )}

        {/* Rows we could not use */}
        {problems.length > 0 && (
          <div className="mt-4 rounded-2xl bg-amber/10 p-4">
            <p className="text-sm font-semibold text-ink">
              {problems.length} {problems.length === 1 ? 'row' : 'rows'} chhod di:
            </p>
            <ul className="mt-2 space-y-1 text-xs text-ink-soft">
              {problems.slice(0, 8).map((p, i) => (
                <li key={i}>· {p.message}</li>
              ))}
              {problems.length > 8 && <li>· …aur {problems.length - 8} aur</li>}
            </ul>
            <p className="mt-2 text-xs text-ink-soft">
              Baaki dishes theek hain — unhe import kar sakte ho.
            </p>
          </div>
        )}
      </section>
    </OwnerShell>
  )
}
