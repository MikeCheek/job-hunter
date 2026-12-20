-- What still has to happen to a job's text (see Job.textState in schema.prisma).
ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "textState" TEXT;

-- Adzuna's API keys.
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "adzunaAppId" TEXT;
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "adzunaAppKey" TEXT;

-- Follow-up reminders, each sent once.
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "followUpReminders" BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE "Application" ADD COLUMN IF NOT EXISTS "followUpRemindedAt" TIMESTAMP(3);
-- Dates that passed before reminders existed don't all ring at once.
UPDATE "Application" SET "followUpRemindedAt" = CURRENT_TIMESTAMP WHERE "followUpDate" < CURRENT_TIMESTAMP;
