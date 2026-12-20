import { NextRequest, NextResponse } from "next/server"
import { filterFindings, readFindingFilters } from "@/lib/research-findings"
import { reconcileStaleTasks } from "@/lib/services/research-task"
import { coverageCsv, resultsCsv, searchResults } from "@/lib/services/search-results"

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    await reconcileStaleTasks()
    const results = await searchResults(id)
    if (!results) return NextResponse.json({ error: "Search not found" }, { status: 404 })
    const query = req.nextUrl.searchParams
    const format = query.get("format")
    if (format !== "csv" && format !== "coverage") return NextResponse.json(results)

    const date = results.createdAt.toISOString().slice(0, 10)
    const filtered = query.get("scope") === "filtered"
    const filters = readFindingFilters(query)
    const scope = filtered ? [
      "Filtered", filters.country ? `Country=${filters.country}` : "",
      filters.text ? `Text=${filters.text}` : "", filters.remote ? `Remote=${filters.remote}` : "",
      filters.availability ? `Availability=${filters.availability}` : "", filters.days ? `Posted within ${filters.days} days` : "",
      filters.includeOther ? "Closed and off-topic included" : "Keyword matches, closed excluded unless selected",
      filters.onlyTargetCountries ? "Explicitly out-of-scope countries excluded" : "",
    ].filter(Boolean).join(" | ") : "All"
    const entries = filtered ? filterFindings(results.jobs, filters) : results.jobs
    const filename = format === "coverage" ? `jobs-${date}-coverage.csv` : `jobs-${date}${filtered ? "-filtered" : ""}.csv`
    return new NextResponse(format === "coverage" ? coverageCsv(results) : resultsCsv(entries, results, scope), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    })
  } catch (error) {
    console.error("Failed to load search results:", error)
    return NextResponse.json({ error: "The results couldn't be loaded" }, { status: 500 })
  }
}
