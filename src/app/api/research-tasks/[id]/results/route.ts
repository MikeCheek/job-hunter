import { NextRequest, NextResponse } from "next/server"
import { reconcileStaleTasks } from "@/lib/services/research-task"
import { resultsCsv, searchResults } from "@/lib/services/search-results"

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    await reconcileStaleTasks()
    const results = await searchResults(id)
    if (!results) return NextResponse.json({ error: "Search not found" }, { status: 404 })
    if (new URL(req.url).searchParams.get("format") !== "csv") return NextResponse.json(results)
    return new NextResponse(resultsCsv(results.jobs), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="jobs-${results.createdAt.toISOString().slice(0, 10)}.csv"`,
      },
    })
  } catch (error) {
    console.error("Failed to load search results:", error)
    return NextResponse.json({ error: "The results couldn't be loaded" }, { status: 500 })
  }
}
