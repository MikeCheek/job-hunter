import Link from "next/link"
import { ArrowRight, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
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
      description="See where your applications stand and find your next role."
      actions={
        <>
          <Button variant="outline" className="h-10" render={<Link href="/applications" />} nativeButton={false}>
            Applications <ArrowRight />
          </Button>
          <Button className="h-10" render={<Link href="/jobs" />} nativeButton={false}>
            <Search /> Find jobs
          </Button>
        </>
      }
    >
      <StatsCards />

      <section aria-label="Recent applications and top matches" className="grid items-start gap-4 xl:grid-cols-2">
        <RecentApplications />
        <TopJobMatches />
      </section>

      <section aria-labelledby="insights-heading" className="space-y-4">
        <h2 id="insights-heading" className="text-xl font-semibold tracking-tight">Search insights</h2>
        <div className="grid items-start gap-4 xl:grid-cols-2">
          <ActivityTimeline />
          <SkillGapOverview />
          <ApplicationRateChart />
          <JobMatchChart />
          <div className="min-w-0 xl:col-span-2"><PipelineChart /></div>
        </div>
      </section>
    </PageContainer>
  )
}
