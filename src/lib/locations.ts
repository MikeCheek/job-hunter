const REMOTE = /^(?:(?:fully |full |100% )?remote|remoto|da remoto|smart ?working|anywhere|work from home)$/i

export const isRemotePlace = (place: string): boolean => REMOTE.test(place.trim())

let countries: Map<string, string> | null = null
function codeOfCountry(name: string): string | null {
  if (!countries) {
    countries = new Map([["usa", "us"], ["uk", "gb"], ["uae", "ae"], ["polska", "pl"], ["deutschland", "de"], ["schweiz", "ch"], ["\u00f6sterreich", "at"]])
    const letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    for (const locale of ["en", "it"]) {
      const names = new Intl.DisplayNames([locale], { type: "region", fallback: "none" })
      for (const a of letters) for (const b of letters) {
        const country = names.of(a + b)
        // Old codes count as the current one: DD is Germany, like DE.
        if (country) countries.set(country.toLowerCase(), Intl.getCanonicalLocales(`und-${a + b}`)[0].slice(4).toLowerCase())
      }
    }
  }
  return countries.get(name.toLowerCase()) ?? null
}
const isCountry = (name: string) => codeOfCountry(name) !== null
// "TX", "MI", "Italy": the second half of a place, when it follows a city.
const isRegion = (part: string) => /^[A-Z]{2}$/.test(part) || isCountry(part)

// "Austin, TX, Remote" is two places, not three. A semicolon separates places
// for certain; with commas alone, a country or a two-letter state or province
// stays with the city before it.
export function splitLocations(text: string): string[] {
  if (text.includes(";")) return text.split(";").map((p) => p.trim()).filter(Boolean)
  const places: string[] = []
  let canJoin = false
  for (const part of text.split(",").map((p) => p.trim()).filter(Boolean)) {
    if (canJoin && isRegion(part)) {
      places[places.length - 1] += `, ${part}`
      // "Austin, TX, USA"
      canJoin = !isCountry(part)
    } else {
      places.push(part)
      canJoin = !isRegion(part) && !isRemotePlace(part)
    }
  }
  return places
}

export function joinLocations(places: string[]): string {
  const text = places.join("; ")
  return places.length === 1 && text.includes(",") ? `${text};` : text
}

export function countryName(code: string): string {
  return new Intl.DisplayNames(["en"], { type: "region" }).of(code.toUpperCase()) ?? code
}

function countryOf(place: string | null | undefined): string | null {
  const parts = (place || "").split(",").map((p) => p.trim()).filter(Boolean)
  const last = parts.at(-1)
  if (!last || isRemotePlace(last)) return null
  if (isCountry(last)) return last
  // Two letters after a city: "Austin, TX" in the US, "Milano, MI" in Italy.
  return null
}

// Keep each explicitly listed country on postings with multiple locations.
export function listedCountryCodes(location: string | null | undefined): string[] {
  return [...new Set((location ?? "").split(/;|\s[&|/]\s/).flatMap((place) => {
    const code = countryCode(place) ?? (place.trim() === "NL" ? "nl" : null)
    return code ? [code] : []
  }))]
}

// "Milan, Italy" → "it"
export function countryCode(place: string | null | undefined): string | null {
  return codeOfCountry(countryOf(place) ?? "")
}

// "Milan, Italy" → "Milan"; "Italy" → ""
export function withoutCountry(place: string | null | undefined): string {
  const parts = (place || "").split(",").map((p) => p.trim()).filter(Boolean)
  if (parts.length > 0 && isCountry(parts[parts.length - 1])) parts.pop()
  return parts.filter((part) => !isRemotePlace(part) && !/^worldwide$/i.test(part)).join(", ")
}

// Job boards don't know a place called "Remote": LinkedIn answers with office
// jobs from all over the world. It means remote jobs in the person's country.
export function resolveLocation(
  place: string,
  otherPlaces: string[],
  home: string | null | undefined
): { location: string; remoteOnly: boolean } {
  if (!isRemotePlace(place)) return { location: place, remoteOnly: false }
  for (const other of [...otherPlaces, home]) {
    const country = countryOf(other)
    if (country) return { location: country, remoteOnly: true }
  }
  // Without a country, the closest thing is the place itself: boards list the
  // remote jobs open to people there.
  const nearby = [...otherPlaces, home].find((p) => p && !isRemotePlace(p))
  return { location: nearby ?? "Worldwide", remoteOnly: true }
}
