-- Searches over many places: what was searched where, and how it went.
ALTER TABLE "ResearchTask" ADD COLUMN IF NOT EXISTS "coverage" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "ResearchTask" ADD COLUMN IF NOT EXISTS "stage" TEXT;
ALTER TABLE "ResearchTask" ADD COLUMN IF NOT EXISTS "thorough" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "SavedSearch" ADD COLUMN IF NOT EXISTS "thorough" BOOLEAN NOT NULL DEFAULT false;

-- Facts shown in a search's results.
ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "country" TEXT;
ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "closed" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP(3);
