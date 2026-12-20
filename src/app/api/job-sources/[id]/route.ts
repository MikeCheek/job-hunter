import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    // Jobs from a source are hidden from the main list by default; once the
    // source is gone they'd be unreachable. Remove the ones you haven't
    // acted on (no application, not starred) and unhide the rest.
    await db.$transaction([
      db.job.deleteMany({ where: { jobSourceId: id, hidden: true, starred: false, applications: { none: {} } } }),
      db.job.updateMany({ where: { jobSourceId: id }, data: { hidden: false } }),
      db.jobSource.delete({ where: { id } }),
    ])
    return NextResponse.json({ success: true })
  } catch {
    return NextResponse.json({ error: "Failed to delete job source" }, { status: 500 })
  }
}
