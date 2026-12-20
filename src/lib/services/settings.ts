import type { UserSettings } from "@prisma/client"
import { decryptSecret } from "@/lib/secrets"

// Secrets stored in settings are write-only from the browser's point of
// view: GET only reports whether each one is set, never its value. On PUT,
// an empty string means "leave unchanged" (the input field is always empty
// when the page loads) and null means "clear it".
export const SECRET_FIELDS = ["githubToken", "kaggleKey", "adzunaAppKey"] as const

export function toPublicSettings(settings: UserSettings) {
  // openrouterApiKey is a legacy column — the key is env-only now — so it
  // is dropped here along with the real secrets.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { githubToken, kaggleKey, adzunaAppKey, openrouterApiKey, ...rest } = settings
  return {
    ...rest,
    githubToken: "",
    kaggleKey: "",
    adzunaAppKey: "",
    githubTokenSet: Boolean(githubToken),
    kaggleKeySet: Boolean(kaggleKey),
    adzunaAppKeySet: Boolean(adzunaAppKey),
  }
}

export function adzunaKeys(settings: UserSettings | null | undefined, env: NodeJS.ProcessEnv = process.env) {
  const appId = settings?.adzunaAppId?.trim() || env.ADZUNA_APP_ID?.trim()
  const appKey = decryptSecret(settings?.adzunaAppKey) || env.ADZUNA_APP_KEY?.trim()
  return appId && appKey ? { appId, appKey } : null
}

