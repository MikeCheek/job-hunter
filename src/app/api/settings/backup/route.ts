import { NextRequest, NextResponse } from "next/server"
import { BackupError, checkBackup, createBackup, restoreBackup } from "@/lib/services/backup"

export async function GET() {
  try {
    const backup = await createBackup()
    return new NextResponse(JSON.stringify(backup), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="jobfinder-backup-${backup.createdAt.slice(0, 10)}.json"`,
        "Cache-Control": "no-store",
      },
    })
  } catch (error) {
    console.error("Backup failed:", error)
    return NextResponse.json({ error: "The backup couldn't be made" }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const content = await req.json().catch(() => {
      throw new BackupError("This file isn't a JobFinder backup, or it isn't complete.")
    })
    return NextResponse.json({ restored: await restoreBackup(checkBackup(content)) })
  } catch (error) {
    if (error instanceof BackupError) return NextResponse.json({ error: error.message }, { status: 400 })
    console.error("Restore failed:", error)
    return NextResponse.json({ error: "The backup couldn't be restored" }, { status: 500 })
  }
}
