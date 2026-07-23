import { NextRequest, NextResponse } from "next/server"
import { readFile } from "fs/promises"
import { join, extname } from "path"

const CONTENT_TYPES: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ filename: string }> }
) {
  const { filename } = await params

  // Only allow the exact filename patterns this app generates — blocks
  // path traversal and any other unexpected input.
  if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp)$/i.test(filename)) {
    return NextResponse.json({ error: "Invalid filename" }, { status: 400 })
  }

  const filePath = join(process.cwd(), "public", "uploads", filename)
  const contentType = CONTENT_TYPES[extname(filename).toLowerCase()] || "application/octet-stream"

  try {
    const data = await readFile(filePath)
    return new NextResponse(new Uint8Array(data), {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    })
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 })
  }
}
