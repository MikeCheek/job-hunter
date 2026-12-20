import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto"

// Encryption at rest for the tokens saved in Settings (GitHub token, Kaggle
// key). Enabled by setting SECRETS_KEY (any long random string) in the
// environment; values are then stored as "enc:v1:<iv>:<tag>:<ciphertext>"
// using AES-256-GCM. Without SECRETS_KEY values are stored as before
// (plain text), and plain-text values written earlier keep working — they
// are encrypted automatically on startup once a key is configured.

const PREFIX = "enc:v1:"

function key(): Buffer | null {
  const raw = process.env.SECRETS_KEY
  if (!raw) return null
  return createHash("sha256").update(raw).digest()
}

export function isEncrypted(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(PREFIX)
}

export function encryptSecret(plain: string): string {
  const k = key()
  if (!k || isEncrypted(plain)) return plain
  const iv = randomBytes(12)
  const cipher = createCipheriv("aes-256-gcm", k, iv)
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
  const tag = cipher.getAuthTag()
  return `${PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`
}

// Returns the plain value, or null if it can't be decrypted (no key set,
// or a different key than the one used to encrypt it).
export function decryptSecret(value: string | null | undefined): string | null {
  if (!value) return null
  if (!isEncrypted(value)) return value
  const k = key()
  if (!k) {
    console.warn("[secrets] An encrypted secret is stored but SECRETS_KEY is not set — ignoring it")
    return null
  }
  try {
    const [ivB64, tagB64, ctB64] = value.slice(PREFIX.length).split(":")
    const decipher = createDecipheriv("aes-256-gcm", k, Buffer.from(ivB64, "base64"))
    decipher.setAuthTag(Buffer.from(tagB64, "base64"))
    return Buffer.concat([decipher.update(Buffer.from(ctB64, "base64")), decipher.final()]).toString("utf8")
  } catch {
    console.warn("[secrets] Could not decrypt a stored secret — was SECRETS_KEY changed?")
    return null
  }
}
