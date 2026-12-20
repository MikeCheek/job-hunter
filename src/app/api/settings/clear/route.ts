import { NextResponse } from "next/server"
import { db } from "@/lib/db"
import { deleteAllRows, deleteFiles } from "@/lib/services/backup"

export async function DELETE() {
  try {
    // One transaction: either everything is cleared or nothing is.
    await db.$transaction((tx) => deleteAllRows(tx), { timeout: 60_000 })
    // Compiled PDFs and the profile picture belonged to rows that no longer
    // exist.
    await deleteFiles()
    return NextResponse.json({ success: true })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to clear data"
    console.error("Failed to clear all data:", error)
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
