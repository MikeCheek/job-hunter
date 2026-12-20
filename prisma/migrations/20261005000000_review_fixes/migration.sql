-- Code-review fixes: indexes for common queries, and deleting a
-- pipeline step now removes its per-application progress rows (CASCADE)
-- instead of being blocked. Written to be safe to re-run.
-- DropForeignKey
ALTER TABLE "ApplicationStep" DROP CONSTRAINT IF EXISTS "ApplicationStep_stepId_fkey";

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Job_createdAt_idx" ON "Job"("createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Job_hidden_idx" ON "Job"("hidden");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Job_source_idx" ON "Job"("source");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Job_jobSourceId_idx" ON "Job"("jobSourceId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "CompanyJob_companyId_idx" ON "CompanyJob"("companyId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Application_jobId_idx" ON "Application"("jobId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Application_status_idx" ON "Application"("status");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ProcessLog_status_idx" ON "ProcessLog"("status");

-- AddForeignKey
ALTER TABLE "ApplicationStep" ADD CONSTRAINT "ApplicationStep_stepId_fkey" FOREIGN KEY ("stepId") REFERENCES "RecruitmentStep"("id") ON DELETE CASCADE ON UPDATE CASCADE;

