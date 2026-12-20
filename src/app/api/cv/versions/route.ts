import { NextRequest } from "next/server"
import { listVersions, saveVersion } from "@/lib/services/document-versions"

export async function GET() {
  return listVersions("cv")
}

export async function POST(req: NextRequest) {
  return saveVersion("cv", req, "create")
}

export async function PUT(req: NextRequest) {
  return saveVersion("cv", req, "update")
}
