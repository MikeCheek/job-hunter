import { NextRequest, NextResponse } from "next/server"
import { readFile } from "fs/promises"
import { join } from "path"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params

  // Only allow the exact filename patterns this app generates — blocks
  // path traversal (e.g. "../../etc/passwd") and any other unexpected input.
  if (!/^[a-zA-Z0-9_-]+\.pdf$/.test(filename)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 })
  }

  const filePath = join(process.cwd(), "public", "pdfs", filename)

  try {
    const data = await readFile(filePath)
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    })
  } catch {
    return NextResponse.json({ error: "PDF not found" }, { status: 404 })
  }
}
