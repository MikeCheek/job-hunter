"use client"

import { Suspense } from "react"
import { JobComparator } from "@/components/jobs/JobComparator"

export default function CompareJobsPage() {
  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6">
      <div>
        <p className="text-sm text-muted-foreground">
          Select two job positions to compare them side by side
        </p>
      </div>
      <Suspense fallback={null}>
        <JobComparator />
      </Suspense>
    </div>
  )
}
