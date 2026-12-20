-- What a salary is paid per (hour, day, month, year).
ALTER TABLE "Job" ADD COLUMN IF NOT EXISTS "salaryPeriod" TEXT;

-- Every job used to be marked USD, even with no salary or with one in euro.
-- Clear it where nothing in the posting mentions dollars.
ALTER TABLE "Job" ALTER COLUMN "currency" DROP DEFAULT;
UPDATE "Job" SET "currency" = NULL
WHERE "currency" = 'USD'
  AND (("salaryMin" IS NULL AND "salaryMax" IS NULL) OR "description" !~* '(\$|\yUSD\y|dollar)');
