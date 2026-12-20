-- Local AI Lab as an AI provider (Settings → AI Provider).
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "localAiBaseUrl" TEXT;
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "localAiModel" TEXT;
