"use client"

import { PageContainer } from "@/components/layout/PageContainer"
import { Suspense } from "react"
import { JobComparator } from "@/components/jobs/JobComparator"

export default function CompareJobsPage() {
  return (
    <PageContainer title="Compare Jobs" description="Choose two listings to compare them side by side.">
      <Suspense fallback={null}>
        <JobComparator />
      </Suspense>
    </PageContainer>
  )
}
