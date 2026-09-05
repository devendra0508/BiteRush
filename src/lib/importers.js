import { CATEGORIES } from './config'

/**
 * Quick Restaurant Import.
 *
 * Two shortcuts for an owner setting up shop:
 *   1. Paste a Swiggy/Zomato link and we read the restaurant's name out of
 *      the web address itself. We do NOT fetch or scrape their page — that
 *      would break their terms of use. The name is simply sitting in the URL.
 *   2. Upload a CSV of the menu and we check every row before it goes near
 *      the database.
 */

// Words that appear in these URLs but are never a restaurant's name.
const NOISE = new Set([
  'restaurants', 'restaurant', 'city', 'menu', 'order', 'order-online',
  'delivery', 'dine-out', 'info', 'reviews', 'photos', 'book', 'india',
  'www', 'in', 'home',
])

/** "pizza-palace-bhopal" -> "Pizza Palace Bhopal" */
function slugToName(slug) {
  return slug
    .replace(/[_+]/g, '-')
    // Drop the id restaurants tack on the end: "-rest12345" or "-948312".
    .replace(/-(rest)?\d{3,}$/i, '')
    .split('-')
    .filter(Boolean)
    .map((word) => (word.length <= 2 ? word.toUpperCase() : word[0].toUpperCase() + word.slice(1)))
    .join(' ')
    .trim()
    .slice(0, 120)
}

/**
 * Pull a restaurant name out of a Swiggy or Zomato link.
 * Returns { name, source } or null when there is nothing name-like in it.
 */
export function restaurantNameFromUrl(input) {
  const raw = String(input ?? '').trim()
  if (!raw) return null

  let path = raw
  let source = 'link'

  // Only treat it as a web address if it actually looks like one. Otherwise
  // "punjabi-tadka-kolar-road" would parse as a hostname with no path.
  const looksLikeUrl = /^https?:\/\//i.test(raw) || raw.includes('/') || /\.[a-z]{2,}/i.test(raw)

  if (looksLikeUrl) {
    try {
      const url = new URL(raw.startsWith('http') ? raw : `https://${raw}`)
      const host = url.hostname.toLowerCase()
      if (host.includes('swiggy')) source = 'Swiggy'
      else if (host.includes('zomato')) source = 'Zomato'
      path = url.pathname
    } catch {
      // Malformed — fall through and treat the text as a slug.
    }
  }

  const parts = path
    .split('/')
    .map((p) => decodeURIComponent(p).trim().toLowerCase())
    .filter((p) => p && !NOISE.has(p) && !/^\d+$/.test(p))

  if (!parts.length) return null

  // The restaurant slug is the hyphenated one; failing that, the longest.
  const hyphenated = parts.filter((p) => p.includes('-'))
  const slug = (hyphenated.length ? hyphenated : parts).sort((a, b) => b.length - a.length)[0]

  const name = slugToName(slug)
  if (name.length < 2) return null

  return { name, source }
}

// ---------------------------------------------------------------
// CSV menu import
// ---------------------------------------------------------------

/** Column names people actually use, mapped to the ones we need. */
const HEADERS = {
  item_name: ['item_name', 'name', 'item', 'dish', 'dish_name', 'product', 'title'],
  description: ['description', 'desc', 'details', 'about'],
  price: ['price', 'cost', 'amount', 'rate', 'mrp'],
  category: ['category', 'type', 'section', 'course'],
}

/** Loose category names -> the four we store. */
const CATEGORY_ALIASES = {
  main: ['main', 'mains', 'main course', 'maincourse', 'meal', 'meals', 'entree'],
  side: ['side', 'sides', 'starter', 'starters', 'appetizer', 'snacks', 'snack', 'bread'],
  drink: ['drink', 'drinks', 'beverage', 'beverages', 'shakes', 'juice'],
  dessert: ['dessert', 'desserts', 'sweet', 'sweets', 'mithai'],
}

const VALID_CATEGORIES = CATEGORIES.map((c) => c.value)

/** Tidy a header: "Item Name " -> "item_name" */
function normaliseHeader(h) {
  return String(h ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')
}

/** Work out which of their columns is which of ours. */
export function mapColumns(headerRow = []) {
  const seen = headerRow.map(normaliseHeader)
  const found = {}
  for (const [want, aliases] of Object.entries(HEADERS)) {
    const hit = seen.find((h) => aliases.includes(h) || aliases.includes(h.replace(/_/g, ' ')))
    if (hit) found[want] = hit
  }
  return found
}

/** "₹ 1,299.50" -> 1299.5   |   junk -> null */
function readPrice(value) {
  const cleaned = String(value ?? '').replace(/[₹$,\s]/g, '').trim()
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? n : null
}

/**
 * Check every row of the uploaded menu.
 *
 * Returns { rows, problems, skipped } — `rows` are ready to insert, and
 * `problems` explain, in plain words, what was wrong with the rest.
 */
export function parseMenuRows(records = [], { max = 200 } = {}) {
  const rows = []
  const problems = []

  records.slice(0, max).forEach((record, i) => {
    // +2 because spreadsheets count from 1 AND the header is row 1.
    const line = i + 2
    const get = (key) => {
      const entry = Object.entries(record).find(([k]) => {
        const n = normaliseHeader(k)
        return HEADERS[key].includes(n) || HEADERS[key].includes(n.replace(/_/g, ' '))
      })
      return entry ? String(entry[1] ?? '').trim() : ''
    }

    const name = get('item_name')
    const priceText = get('price')

    // A blank line in the middle of a file is normal — quietly ignore it.
    if (!name && !priceText) return

    if (!name) {
      problems.push({ line, message: `Row ${line}: dish ka naam missing hai 😅` })
      return
    }
    if (name.length > 120) {
      problems.push({ line, message: `Row ${line}: "${name.slice(0, 20)}…" ka naam bahut lamba hai (120 characters max)` })
      return
    }

    const price = readPrice(priceText)
    if (price === null) {
      problems.push({ line, message: `Row ${line}: "${name}" ki price samajh nahi aayi — numbers hi likho 😅` })
      return
    }
    if (price < 0 || price > 100000) {
      problems.push({ line, message: `Row ${line}: "${name}" ki price ₹0 se ₹1,00,000 ke beech honi chahiye` })
      return
    }

    // Category is optional: anything unrecognised becomes a main dish.
    const raw = get('category').toLowerCase()
    let category = 'main'
    if (raw) {
      const match = Object.entries(CATEGORY_ALIASES).find(([, aliases]) => aliases.includes(raw))
      category = match ? match[0] : VALID_CATEGORIES.includes(raw) ? raw : 'main'
    }

    rows.push({
      name,
      description: get('description').slice(0, 300) || null,
      price: Math.round(price * 100) / 100,
      category,
      is_available: true,
    })
  })

  return {
    rows,
    problems,
    skipped: records.length > max ? records.length - max : 0,
  }
}

/** The example file owners can download, so the format is never a guess. */
export const SAMPLE_CSV = `item_name,description,price,category
Masala Dosa,Crisp rice crepe with spiced potato,120,main
Paneer Butter Masala,Rich tomato gravy with soft paneer,220,main
Medu Vada,Two crunchy lentil doughnuts,60,side
Filter Coffee,Strong and frothy in a steel tumbler,45,drink
Gulab Jamun,Two warm syrupy pieces,60,dessert
`

// ---------------------------------------------------------------
// Handing a draft from the import screen to the restaurant form
// ---------------------------------------------------------------

const DRAFT_KEY = 'biterush.import.draft'

/** Park the auto-filled details for the next screen to pick up. */
export function saveDraft(draft) {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    /* a private window with storage blocked — the name still travels in the URL */
  }
}

/** Read the parked draft, and clear it so a refresh does not re-apply it. */
export function takeDraft() {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY)
    sessionStorage.removeItem(DRAFT_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

// ---------------------------------------------------------------
// Guessing the cuisine from the name — no AI, no keys, no cost
// ---------------------------------------------------------------

/**
 * Indian restaurant names usually say what they sell. "Anna's Dosa Corner"
 * is South Indian; "Punjabi Tadka" is North Indian. This is a lookup table,
 * not intelligence — but for onboarding it fills the box with something
 * sensible that the owner corrects in two seconds.
 *
 * Order matters: the first cuisine whose words appear in the name wins,
 * so put the specific ones above the general ones.
 */
const CUISINE_HINTS = [
  ['South Indian', ['dosa', 'idli', 'vada', 'sambar', 'udupi', 'anna', 'madras', 'chettinad', 'saravana', 'filter coffee']],
  ['Hyderabadi', ['biryani', 'biriyani', 'hyderabad', 'dum']],
  ['North Indian', ['punjabi', 'tadka', 'dhaba', 'tandoor', 'paratha', 'kulcha', 'chole', 'rajma', 'amritsar', 'lassi']],
  ['Mughlai', ['mughlai', 'kebab', 'kabab', 'seekh', 'nawab', 'shahi']],
  ['Chinese', ['chinese', 'noodle', 'wok', 'hakka', 'manchurian', 'dragon', 'china']],
  ['Italian', ['pizza', 'pasta', 'italiano', 'napoli', 'trattoria']],
  ['Fast Food', ['burger', 'fries', 'fast food', 'snack', 'quick bite']],
  ['Rolls & Wraps', ['roll', 'wrap', 'kathi', 'frankie']],
  ['Street Food', ['chaat', 'golgappa', 'pani puri', 'bhel', 'vada pav', 'samosa', 'kachori']],
  ['Cafe & Bakery', ['cafe', 'coffee', 'bakery', 'brew', 'patisserie', 'bake']],
  ['Desserts', ['sweet', 'mithai', 'ice cream', 'dessert', 'cake', 'halwai']],
  ['Healthy Bowls', ['bowl', 'salad', 'healthy', 'green', 'fresh']],
  ['Gujarati', ['gujarati', 'thepla', 'dhokla', 'kathiyawadi']],
  ['Bengali', ['bengali', 'kolkata', 'calcutta', 'macher']],
  ['Maharashtrian', ['maharashtrian', 'misal', 'puran poli']],
  ['Continental', ['continental', 'grill', 'steak', 'sizzler']],
]

/** Best guess at the cuisine, or null when the name gives nothing away. */
export function guessCuisine(name = '') {
  const text = ` ${String(name).toLowerCase()} `
  for (const [cuisine, words] of CUISINE_HINTS) {
    if (words.some((w) => text.includes(w))) return cuisine
  }
  return null
}

/** A first-draft description, built from the name, cuisine and area. */
export function draftDescription({ name, cuisine, area, city }) {
  const where = area || city
  const place = where ? ` in ${where}` : ''

  const lines = {
    'South Indian': `Crisp dosas, soft idlis and strong filter coffee${place}.`,
    Hyderabadi: `Dum biryani layered with saffron and fried onions${place}.`,
    'North Indian': `Rich curries and hot tandoori breads${place}.`,
    Mughlai: `Slow-cooked kebabs and rich Mughlai gravies${place}.`,
    Chinese: `Wok-tossed noodles and Indo-Chinese favourites${place}.`,
    Italian: `Hand-stretched pizzas and comforting pasta${place}.`,
    'Fast Food': `Quick bites made hot to order${place}.`,
    'Rolls & Wraps': `Freshly rolled wraps, straight off the tawa${place}.`,
    'Street Food': `Chatpata street food, made fresh through the day${place}.`,
    'Cafe & Bakery': `Fresh brews and bakes${place}.`,
    Desserts: `Sweets and desserts made fresh${place}.`,
    'Healthy Bowls': `Filling bowls of grains, greens and good sauces${place}.`,
    Gujarati: `Homely Gujarati cooking${place}.`,
    Bengali: `Bengali home-style cooking${place}.`,
    Maharashtrian: `Maharashtrian classics, made the old way${place}.`,
    Continental: `Grills and continental plates${place}.`,
  }

  const opener = lines[cuisine] ?? `Freshly made food${place}.`
  return `${opener} Order from ${name} on BiteRush.`
}
