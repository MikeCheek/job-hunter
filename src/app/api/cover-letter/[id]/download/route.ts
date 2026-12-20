import { NextRequest, NextResponse } from "next/server"
import { readFile } from "fs/promises"
import { db } from "@/lib/db"
import { resolvePdfFile, contentDisposition } from "@/lib/services/pdf-storage"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params

    const clVersion = await db.coverLetterVersion.findUnique({ where: { id } })
    if (!clVersion) {
      return NextResponse.json({ error: "Cover letter version not found" }, { status: 404 })
    }

    if (!clVersion.pdfPath) {
      return NextResponse.json(
        { error: "PDF not available for this cover letter — save it first to compile" },
        { status: 404 }
      )
    }

    const filePath = resolvePdfFile(clVersion.pdfPath)
    if (!filePath) {
      return NextResponse.json({ error: "PDF file not found on disk" }, { status: 404 })
    }

    const buffer = await readFile(filePath)
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition("attachment", `Cover letter - ${clVersion.jobTitle || "document"}.pdf`),
      },
    })
  } catch (error) {
    console.error("Cover letter download failed:", error)
    return NextResponse.json({ error: "Failed to download cover letter" }, { status: 500 })
  }
}
