import { NextRequest, NextResponse } from "next/server"
import { LinkedInCompanySync, LinkedInCompanyAuthwallError } from "@/lib/services/company-sync/linkedin-company"

export async function POST(req: NextRequest) {
  try {
    const { url } = await req.json()
    if (!url || typeof url !== "string" || !url.includes("linkedin.com/company")) {
      return NextResponse.json(
        { error: "Provide a valid LinkedIn company URL (e.g. linkedin.com/company/...)" },
        { status: 400 }
      )
    }

    const sync = new LinkedInCompanySync()
    const data = await sync.fetchCompany(url)

    return NextResponse.json(data)
  } catch (error) {
    if (error instanceof LinkedInCompanyAuthwallError) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    const message = error instanceof Error ? error.message : "Failed to fetch company from LinkedIn"
    console.error("LinkedIn company fetch failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
