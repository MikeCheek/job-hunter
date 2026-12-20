import { mkdir, readdir, readFile, rm, writeFile } from "fs/promises"
import { join } from "path"
import { db } from "@/lib/db"
import { SECRET_FIELDS } from "@/lib/services/settings"

// A backup is one JSON file with every table and the generated files. It can
// be loaded into an empty or another installation, and replaces what's there.

const FORMAT = "jobfinder-backup"
const VERSION = 1

// In the order they can be created: a row's references come before it.
export const BACKED_UP = [
  "profile", "userSettings", "skill", "experience", "project", "education", "certification",
  "cvTemplate", "coverLetterTemplate", "cvVersion", "coverLetterVersion",
  "company", "companyJob", "jobSource", "job", "jobAnalysis",
  "recruitmentPipeline", "recruitmentStep", "application", "applicationStep",
  "savedSearch",
] as const

// History of what the app did, worth nothing elsewhere.
export const NOT_BACKED_UP = ["researchTask", "processLog", "notification", "openRouterUsage"] as const

type Row = Record<string, unknown>
type Table = (typeof BACKED_UP)[number] | (typeof NOT_BACKED_UP)[number]

// The operations used here are the same for every table, which Prisma's types
// can't say.
interface AnyTable {
  findMany(args: { orderBy: { id: "asc" } }): Promise<Row[]>
  deleteMany(): Promise<unknown>
  createMany(args: { data: Row[] }): Promise<unknown>
}
const table = (client: unknown, name: Table) => (client as Record<Table, AnyTable>)[name]

const FOLDERS = {
  pdfs: /^[a-zA-Z0-9_-]+\.pdf$/,
  uploads: /^[a-zA-Z0-9_-]+\.(?:jpg|jpeg|png|webp)$/i,
}
type Folder = keyof typeof FOLDERS
const folderPath = (folder: Folder) => join(process.cwd(), "public", folder)

export interface Backup {
  format: string
  version: number
  createdAt: string
  tables: Record<string, Row[]>
  // Base64.
  files: Record<Folder, Record<string, string>>
}

export class BackupError extends Error {}

export async function createBackup(): Promise<Backup> {
  const tables: Backup["tables"] = {}
  for (const name of BACKED_UP) tables[name] = await table(db, name).findMany({ orderBy: { id: "asc" } })
  // Never put stored tokens or keys into a file.
  for (const row of tables.userSettings) {
    for (const key of [...SECRET_FIELDS, "openrouterApiKey"]) row[key] = null
  }
  const files: Backup["files"] = { pdfs: {}, uploads: {} }
  for (const folder of Object.keys(FOLDERS) as Folder[]) {
    for (const file of await readdir(folderPath(folder)).catch(() => [] as string[])) {
      if (FOLDERS[folder].test(file)) files[folder][file] = (await readFile(join(folderPath(folder), file))).toString("base64")
    }
  }
  return { format: FORMAT, version: VERSION, createdAt: new Date().toISOString(), tables, files }
}

const isObject = (value: unknown): value is Row => typeof value === "object" && value !== null && !Array.isArray(value)

export function checkBackup(value: unknown): Backup {
  if (!isObject(value) || value.format !== FORMAT) throw new BackupError("This file isn't a JobFinder backup.")
  if (typeof value.version !== "number" || value.version > VERSION) {
    throw new BackupError("This backup was made by a newer version of JobFinder. Update the app first.")
  }
  const { tables, files } = value
  if (!isObject(tables) || !isObject(files)) throw new BackupError("This backup is damaged.")
  for (const name of BACKED_UP) {
    const rows = tables[name]
    if (!Array.isArray(rows) || !rows.every(isObject)) throw new BackupError("This backup is damaged: some of its data is missing.")
  }
  for (const folder of Object.keys(FOLDERS) as Folder[]) {
    const contents = files[folder]
    if (!isObject(contents)) throw new BackupError("This backup is damaged: its files are missing.")
    for (const [name, data] of Object.entries(contents)) {
      if (!FOLDERS[folder].test(name) || typeof data !== "string") throw new BackupError(`This backup contains an unexpected file: ${name}`)
    }
  }
  return value as unknown as Backup
}

// Rows go before the ones they refer to. Call it inside a transaction.
export async function deleteAllRows(client: unknown): Promise<void> {
  for (const name of [...[...BACKED_UP].reverse(), ...NOT_BACKED_UP]) await table(client, name).deleteMany()
}

// The folders stay: in Docker they are volume mount points.
export async function deleteFiles(keep: Partial<Record<Folder, string[]>> = {}): Promise<void> {
  for (const folder of Object.keys(FOLDERS) as Folder[]) {
    const kept = new Set(keep[folder])
    for (const file of await readdir(folderPath(folder)).catch(() => [] as string[])) {
      if (!kept.has(file)) await rm(join(folderPath(folder), file), { force: true }).catch(() => {})
    }
  }
}

// Replaces everything, or changes nothing if any of it doesn't fit.
export async function restoreBackup(backup: Backup): Promise<Record<string, number>> {
  if (await db.researchTask.findFirst({ where: { status: "running" } })) {
    throw new BackupError("A job search is running. Wait for it to finish or cancel it, then restore the backup.")
  }
  // Keys aren't in the backup; the ones saved here go on working.
  const current = await db.userSettings.findFirst()
  const secrets = Object.fromEntries(SECRET_FIELDS.map((key) => [key, current?.[key] ?? null]))

  for (const folder of Object.keys(FOLDERS) as Folder[]) {
    await mkdir(folderPath(folder), { recursive: true })
    for (const [name, data] of Object.entries(backup.files[folder])) {
      await writeFile(join(folderPath(folder), name), Buffer.from(data, "base64"))
    }
  }
  try {
    await db.$transaction(
      async (tx) => {
        await deleteAllRows(tx)
        for (const name of BACKED_UP) {
          const rows = name === "userSettings" ? backup.tables[name].map((row) => ({ ...row, ...secrets })) : backup.tables[name]
          for (let i = 0; i < rows.length; i += 200) await table(tx, name).createMany({ data: rows.slice(i, i + 200) })
        }
      },
      { timeout: 120_000, maxWait: 10_000 }
    )
  } catch (error) {
    console.error("[backup] Restore failed:", error)
    throw new BackupError("This backup doesn't fit this version of JobFinder. Nothing was changed.")
  }
  await deleteFiles({ pdfs: Object.keys(backup.files.pdfs), uploads: Object.keys(backup.files.uploads) })
  return Object.fromEntries(BACKED_UP.map((name) => [name, backup.tables[name].length]))
}
