-- Country-specific Indeed site for searches (Settings → Search Preferences).
ALTER TABLE "UserSettings" ADD COLUMN IF NOT EXISTS "indeedDomain" TEXT NOT NULL DEFAULT 'www.indeed.com';
