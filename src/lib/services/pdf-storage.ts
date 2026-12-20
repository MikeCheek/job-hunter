import { mkdir, writeFile, unlink } from "fs/promises"
import { existsSync } from "fs"
import { join } from "path"
import { randomBytes } from "crypto"

// Generated PDFs live in public/pdfs/<file>.pdf and are served through
// /api/pdfs/<file>.pdf (Next can't serve files written at runtime from
// public/ directly). The DB stores that URL as `pdfPath`.

const PDF_FILENAME_RE = /^[a-zA-Z0-9_-]+\.pdf$/

export function pdfDir(): string {
  return join(process.cwd(), "public", "pdfs")
}

export async function savePdf(prefix: "cv" | "cover-letter", pdf: Buffer): Promise<string> {
  const fileName = `${prefix}-${Date.now()}-${randomBytes(4).toString("hex")}.pdf`
  await mkdir(pdfDir(), { recursive: true })
  await writeFile(join(pdfDir(), fileName), pdf)
  return `/api/pdfs/${fileName}`
}

// Maps a stored pdfPath (whatever its historical format — "/api/pdfs/x.pdf"
// or "/pdfs/x.pdf") to the real file on disk. Only the final path segment is
// used and it must match the generated-filename pattern, so a crafted
// pdfPath like "../../.env" can never resolve outside public/pdfs.
export function resolvePdfFile(pdfPath: string | null | undefined): string | null {
  if (!pdfPath) return null
  const fileName = pdfPath.split("/").pop() || ""
  if (!PDF_FILENAME_RE.test(fileName)) return null
  const fullPath = join(pdfDir(), fileName)
  return existsSync(fullPath) ? fullPath : null
}

export async function deletePdf(pdfPath: string | null | undefined): Promise<void> {
  const file = resolvePdfFile(pdfPath)
  if (!file) return
  await unlink(file).catch(() => {})
}

// RFC 6266/5987 Content-Disposition: an ASCII-only fallback plus a UTF-8
// encoded filename*, so titles with accents, dashes or quotes can't produce
// an invalid header.
export function contentDisposition(type: "inline" | "attachment", fileName: string): string {
  const asciiFallback = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_")
  return `${type}; filename="${asciiFallback}"; filename*=UTF-8''${encodeURIComponent(fileName)}`
}
