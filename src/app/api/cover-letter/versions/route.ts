import { NextRequest } from "next/server"
import { listVersions, saveVersion } from "@/lib/services/document-versions"

export async function GET() {
  return listVersions("cover-letter")
}

export async function POST(req: NextRequest) {
  return saveVersion("cover-letter", req, "create")
}

export async function PUT(req: NextRequest) {
  return saveVersion("cover-letter", req, "update")
}
