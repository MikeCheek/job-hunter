import { describe, expect, it } from "vitest"
import { joinLocations, resolveLocation, splitLocations } from "@/lib/locations"
import { indeedSearchUrl } from "@/lib/services/job-search/indeed-url"

describe("locations", () => {
  it.each([
    ["Austin, TX, Remote", ["Austin, TX", "Remote"]],
    ["Milan, Italy", ["Milan, Italy"]],
    ["Milano, MI, Roma, RM", ["Milano, MI", "Roma, RM"]],
    ["Milano, Italia, Remoto", ["Milano, Italia", "Remoto"]],
    ["Austin, TX, USA", ["Austin, TX, USA"]],
    ["Berlin, Milan, Remote", ["Berlin", "Milan", "Remote"]],
    ["Italy, Germany", ["Italy", "Germany"]],
    ["Remote, Italy", ["Remote", "Italy"]],
    ["San Francisco, California; Remote", ["San Francisco, California", "Remote"]],
    [" , ", []],
  ])("splits %s", (text, places) => expect(splitLocations(text)).toEqual(places))

  it("keeps saved places as they were", () => {
    for (const places of [["Austin, TX", "Remote"], ["San Francisco, California"], ["Milan"], []]) {
      expect(splitLocations(joinLocations(places))).toEqual(places)
    }
  })

  it("reads Remote as remote jobs in the person's country", () => {
    expect(resolveLocation("Remote", ["Milan, Italy"], null)).toEqual({ location: "Italy", remoteOnly: true })
    expect(resolveLocation("remoto", ["Milan"], "Turin, Italy")).toEqual({ location: "Italy", remoteOnly: true })
    expect(resolveLocation("Remote", ["Austin, TX"], null)).toEqual({ location: "Austin, TX", remoteOnly: true })
    expect(resolveLocation("Remote", [], null)).toEqual({ location: "Worldwide", remoteOnly: true })
    expect(resolveLocation("Remote, Oregon", [], "Turin, Italy")).toEqual({ location: "Remote, Oregon", remoteOnly: false })
  })
})

it("builds the link to the same search on Indeed", () => {
  const url = new URL(indeedSearchUrl({ keywords: "c++ developer", location: "Milano, MI", jobType: "Full time", remote: true, indeedDomain: "it.indeed.com" }))
  expect(url.origin).toBe("https://it.indeed.com")
  expect(Object.fromEntries(url.searchParams)).toEqual({ q: "c++ developer", l: "Milano, MI", jt: "fulltime", sc: "0kf:attr(DSQF7);" })
  expect(new URL(indeedSearchUrl({ keywords: "x", indeedDomain: "evil.com" })).origin).toBe("https://www.indeed.com")
})
