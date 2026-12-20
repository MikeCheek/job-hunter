import { NextRequest, NextResponse } from "next/server"
import { db } from "@/lib/db"
import { decryptSecret } from "@/lib/secrets"
import { KaggleSync } from "@/lib/services/profile-sync/kaggle"

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))

    const profile = await db.profile.findFirst()
    const settings = profile
      ? await db.userSettings.findUnique({ where: { profileId: profile.id } })
      : null

    const username = body.username || settings?.kaggleUsername
    if (!username) {
      return NextResponse.json({ error: "Kaggle username is required" }, { status: 400 })
    }

    const kaggleSync = new KaggleSync()
    const data = await kaggleSync.fetchProfile(username, {
      username: settings?.kaggleUsername || undefined,
      key: decryptSecret(settings?.kaggleKey) || undefined,
    })

    const allItems = [...data.notebooks, ...data.datasets, ...data.competitions]

    return NextResponse.json({
      type: "kaggle",
      items: allItems.length,
      usedApi: Boolean(settings?.kaggleUsername && settings?.kaggleKey),
      raw: {
        projects: allItems.map((item) => ({
          name: item.name,
          description: item.description,
          url: item.url,
          technologies: item.language ? [item.language] : [],
          source: "kaggle",
        })),
      },
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to fetch Kaggle data"
    console.error("Kaggle sync failed:", error)
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
