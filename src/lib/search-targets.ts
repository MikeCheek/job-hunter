import { countryCode, countryName, isRemotePlace, resolveLocation } from "@/lib/locations"

// Turns the places somebody wants to work in into the searches to make. Job
// boards can't be asked for "Europe": LinkedIn answers with ten jobs, nearly
// all from two countries. Each country is searched by itself.

const EU = "de fr it es nl pl be at ie pt se dk fi cz ro hu gr lu sk bg hr si ee lv lt cy mt".split(" ")

const REGIONS: Array<{ name: string; also: RegExp; countries: string[] }> = [
  // The largest job markets come first, in case a search is cancelled.
  { name: "Europe", also: /^(?:europe|europa)$/i, countries: ["de", "fr", "gb", ...EU.slice(2), "ch", "no", "is"] },
  { name: "European Union", also: /^(?:european union|eu|ue|unione europea)$/i, countries: EU },
  { name: "DACH", also: /^(?:dach|d-a-ch)$/i, countries: ["de", "at", "ch"] },
  { name: "Nordics", also: /^(?:nordics|nordic countries|scandinavia|paesi nordici)$/i, countries: ["se", "dk", "no", "fi", "is"] },
  { name: "Benelux", also: /^benelux$/i, countries: ["nl", "be", "lu"] },
]

export const REGION_NAMES = REGIONS.map((region) => region.name)

export const regionCountries = (place: string): string[] | null =>
  REGIONS.find((region) => region.also.test(place.trim()))?.countries ?? null

export interface SearchTarget {
  // What it's called in the results.
  label: string
  // What the job boards are asked for.
  location: string
  // Two letters, when the place says which country it's in.
  country: string | null
  remoteOnly: boolean
  // Part of a region: a board that doesn't cover this country is no problem.
  fromRegion: boolean
}

export function searchTargets(places: string[], home?: string | null): SearchTarget[] {
  const targets = new Map<string, SearchTarget>()
  const add = (target: SearchTarget) => {
    const key = `${target.location.toLowerCase()}|${target.remoteOnly}`
    if (!targets.has(key)) targets.set(key, target)
  }
  const regions = places.filter((place) => regionCountries(place))
  const named = places.filter((place) => !regionCountries(place) && !isRemotePlace(place))

  for (const place of named) add({ label: place, location: place, country: countryCode(place), remoteOnly: false, fromRegion: false })
  for (const region of regions) {
    for (const country of regionCountries(region)!) {
      add({ label: countryName(country), location: countryName(country), country, remoteOnly: false, fromRegion: true })
    }
  }
  if (places.some(isRemotePlace)) {
    // Remote jobs in each country that was named. Those of a region are already
    // found by searching all of it.
    const countries = [...new Set(named.map(countryCode).filter((code): code is string => Boolean(code)))]
    for (const country of countries) {
      add({ label: `Remote in ${countryName(country)}`, location: countryName(country), country, remoteOnly: true, fromRegion: false })
    }
    if (countries.length === 0 && (regions.length === 0 || named.length > 0)) {
      const { location } = resolveLocation("Remote", named, home)
      add({ label: `Remote (${location})`, location, country: countryCode(location), remoteOnly: true, fromRegion: false })
    }
  }
  if (targets.size === 0) add({ label: "Anywhere", location: "", country: null, remoteOnly: false, fromRegion: false })
  return [...targets.values()]
}

const GENERIC = new Set(
  ("senior junior lead mid level entry staff principal head chief intern internship stage graduate manager engineer developer specialist consultant analyst assistant " +
    "expert officer job jobs role work remote full time part and the for with of in di da per il la con e o").split(" ")
)
const wordsOf = (text: string) => text.toLowerCase().match(/[\p{L}\d][\p{L}\d+#.]*/gu)?.map((word) => word.replace(/\.+$/, "")) ?? []

// Boards fill their answer with other jobs when they run out of matching ones.
// True if the ad contains what makes the search specific ("python" in "python
// developer"), or its words when all of them are general.
export function matchedKeywords(job: { title: string; description: string }, keywords: string[]): string[] {
  const title = new Set(wordsOf(job.title))
  const text = new Set([...title, ...wordsOf(job.description)])
  return keywords.filter((keyword) => {
    const words = wordsOf(keyword)
    const specific = words.filter((word) => !GENERIC.has(word))
    return specific.length > 0 ? specific.every((word) => text.has(word)) : words.some((word) => title.has(word))
  })
}

export function mentionsKeywords(job: { title: string; description: string }, keywords: string[]): boolean {
  return matchedKeywords(job, keywords).length > 0
}
