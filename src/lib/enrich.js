import { searchPlaces } from './geo'
import { draftDescription, guessCuisine } from './importers'

/**
 * Fill in a restaurant's details from its name — no API keys, no cost.
 *
 *   · address, city and map pin  -> OpenStreetMap (open data, free to query)
 *   · cuisine and description    -> worked out from the name itself
 *
 * Nothing is fetched from Swiggy or Zomato: their terms forbid it, and their
 * pages are built by JavaScript behind bot protection anyway.
 *
 * Everything here is a SUGGESTION. The owner sees it all on the next screen
 * and edits whatever is wrong.
 */
export async function enrichRestaurant({ name, city }) {
  let place = null

  try {
    // Ask the open map for this restaurant by name (and city, if we know it).
    const [best] = await searchPlaces([name, city].filter(Boolean).join(', '))
    if (best) place = best
  } catch {
    // The map being unreachable must not stop the rest.
  }

  const cuisine = guessCuisine(name)

  return {
    name,
    city: place?.city ?? city ?? null,
    // Nominatim gives a long "a, b, c, city, state, India" line; the first
    // couple of parts are the useful street address.
    address: place ? place.subtitle.split(',').slice(0, 2).join(',').trim() || null : null,
    lat: place?.lat ?? null,
    lng: place?.lng ?? null,
    cuisine,
    description: draftDescription({
      name,
      cuisine,
      area: place?.title ?? null,
      city: place?.city ?? city ?? null,
    }),
    foundOnMap: Boolean(place),
    aiNote: null,
  }
}
