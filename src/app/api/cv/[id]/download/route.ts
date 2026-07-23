import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import * as fs from "fs"
import * as path from "path"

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
      return NextResponse.json({ error: "PDF not available for this CV" }, { status: 404 })
    }

    const filePath = path.join(process.cwd(), "public", cvVersion.pdfPath)

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: "PDF file not found on disk" }, { status: 404 })
    }

    const buffer = fs.readFileSync(filePath)
    const uint8Array = new Uint8Array(buffer)

    return new NextResponse(uint8Array, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="cv-${cvVersion.jobTitle || "document"}.pdf"`,
      },
    })
  } catch (error) {
    return NextResponse.json({ error: "Failed to download CV" }, { status: 400 })
  }
}
