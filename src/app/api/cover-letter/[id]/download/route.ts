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

    const clVersion = await db.coverLetterVersion.findUnique({ where: { id } })
    if (!clVersion) {
      return NextResponse.json({ error: "Cover letter version not found" }, { status: 404 })
    }

    if (!clVersion.pdfPath) {
      return NextResponse.json(
        { error: "PDF not available for this cover letter" },
        { status: 404 }
      )
    }

    const filePath = path.join(process.cwd(), "public", clVersion.pdfPath)

    if (!fs.existsSync(filePath)) {
      return NextResponse.json({ error: "PDF file not found on disk" }, { status: 404 })
    }

    const buffer = fs.readFileSync(filePath)
    const uint8Array = new Uint8Array(buffer)

    return new NextResponse(uint8Array, {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="cover-letter-${clVersion.jobTitle || "document"}.pdf"`,
      },
    })
  } catch (error) {
    return NextResponse.json({ error: "Failed to download cover letter" }, { status: 400 })
  }
}
