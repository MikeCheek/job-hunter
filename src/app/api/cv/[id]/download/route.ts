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

    const cvVersion = await db.cvVersion.findUnique({ where: { id } })
    if (!cvVersion) {
      return NextResponse.json({ error: "CV version not found" }, { status: 404 })
    }

    if (!cvVersion.pdfPath) {
      return NextResponse.json({ error: "PDF not available for this CV — save it first to compile" }, { status: 404 })
    }

    const filePath = resolvePdfFile(cvVersion.pdfPath)
    if (!filePath) {
      return NextResponse.json({ error: "PDF file not found on disk" }, { status: 404 })
    }

    const buffer = await readFile(filePath)
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": contentDisposition("attachment", `CV - ${cvVersion.jobTitle || "document"}.pdf`),
      },
    })
  } catch (error) {
    console.error("CV download failed:", error)
    return NextResponse.json({ error: "Failed to download CV" }, { status: 500 })
  }
}
