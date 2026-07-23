"use client"

import { PageContainer } from "@/components/layout/PageContainer"
import { StatsCards } from "@/components/dashboard/StatsCards"
import { RecentApplications } from "@/components/dashboard/RecentApplications"
import { TopJobMatches } from "@/components/dashboard/TopJobMatches"
import { ActivityTimeline } from "@/components/dashboard/ActivityTimeline"
import { SkillGapOverview } from "@/components/dashboard/SkillGapOverview"
import { ApplicationRateChart } from "@/components/dashboard/ApplicationRateChart"
import { JobMatchChart } from "@/components/dashboard/JobMatchChart"
import { PipelineChart } from "@/components/dashboard/PipelineChart"

export default function DashboardPage() {
  return (
    <PageContainer
      title="Dashboard"
      description="Welcome back! Here's an overview of your job search."
    >
      <StatsCards />

      <div className="grid gap-6 lg:grid-cols-2">
        <RecentApplications />
        <TopJobMatches />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ActivityTimeline />
        <SkillGapOverview />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ApplicationRateChart />
        <JobMatchChart />
      </div>

      <PipelineChart />
    </PageContainer>
  )
}
