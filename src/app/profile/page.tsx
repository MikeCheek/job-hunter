"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { PageContainer } from "@/components/layout/PageContainer"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { ProfileForm } from "@/components/profile/ProfileForm"
import { SkillsManager } from "@/components/profile/SkillsManager"
import { ExperienceList } from "@/components/profile/ExperienceList"
import { ProjectsList } from "@/components/profile/ProjectsList"
import { EducationList } from "@/components/profile/EducationList"
import { CertificationsList } from "@/components/profile/CertificationsList"
import { ExternalSyncPanel } from "@/components/profile/ExternalSyncPanel"
import { ImportCv } from "@/components/profile/ImportCv"
import { ProfileCompletionCard } from "@/components/profile/ProfileCompletionCard"
import type { ExtractedProfile } from "@/lib/ai/schemas/extracted-profile"

export default function ProfilePage() {
  const [loading, setLoading] = useState(true)
  const [profileData, setProfileData] = useState<Record<string, unknown> | null>(null)
  const [activeTab, setActiveTab] = useState("basic")
  // Each tab loads its own data when it mounts; a new key makes them reload.
  const [importCount, setImportCount] = useState(0)

  async function refreshProfile() {
    try {
      const res = await fetch("/api/profile")
      if (res.ok) {
        setProfileData(await res.json())
      }
    } catch {
      // Profile may not exist yet, that's fine
    }
  }

  useEffect(() => {
    async function fetchProfile() {
      await refreshProfile()
      setLoading(false)
    }
    fetchProfile()
  }, [])

  async function handleImport(data: ExtractedProfile) {
    const failed: string[] = []
    async function save(what: string, url: string, payload: Record<string, unknown>, method = "POST") {
      try {
        const res = await fetch(url, {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
        // 409: the skill is already there.
        if (!res.ok && res.status !== 409) failed.push(what)
      } catch {
        failed.push(what)
      }
    }
    const iso = (value: string) => {
      const date = new Date(value)
      return value && !Number.isNaN(date.getTime()) ? date.toISOString() : undefined
    }
    // The profile needs a start date, and one must not be made up.
    const undated = (item: { startDate: string }) => !iso(item.startDate)

    const basic = Object.fromEntries(
      (
        ["firstName", "lastName", "email", "phone", "location", "summary", "linkedinUrl", "githubUrl", "portfolioUrl"] as const
      ).flatMap((key) => (data[key] ? [[key, data[key]]] : []))
    )
    if (Object.keys(basic).length > 0) await save("your basic information", "/api/profile", basic, "PUT")

    for (const skill of data.skills) await save(skill.name, "/api/profile/skills", skill)

    for (const exp of data.experiences) {
      const what = `${exp.position} at ${exp.company}`
      if (undated(exp)) {
        failed.push(`${what} (no start date)`)
        continue
      }
      await save(what, "/api/profile/experience", {
        company: exp.company,
        position: exp.position,
        location: exp.location || null,
        description: exp.description || null,
        current: exp.current || false,
        achievements: exp.achievements,
        startDate: iso(exp.startDate),
        endDate: iso(exp.endDate),
      })
    }

    for (const edu of data.education) {
      const what = `${edu.degree}, ${edu.institution}`
      // Many CVs only give the year a degree was finished.
      const startDate = iso(edu.startDate) ?? iso(edu.endDate)
      if (!startDate) {
        failed.push(`${what} (no dates)`)
        continue
      }
      await save(what, "/api/profile/education", {
        institution: edu.institution,
        degree: edu.degree,
        field: edu.field || null,
        gpa: edu.gpa || null,
        description: edu.description || null,
        startDate,
        endDate: iso(edu.endDate),
      })
    }

    for (const proj of data.projects) {
      await save(proj.name, "/api/profile/projects", {
        name: proj.name,
        description: proj.description || null,
        url: proj.url || null,
        technologies: proj.technologies,
        highlights: proj.highlights,
      })
    }

    for (const cert of data.certifications) {
      await save(cert.name, "/api/profile/certifications", {
        name: cert.name,
        issuer: cert.issuer || null,
        url: cert.url || null,
        date: iso(cert.date),
      })
    }

    await refreshProfile()
    setImportCount((count) => count + 1)
    return failed
  }

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <PageContainer title="Profile" description="Manage the experience, skills, and projects used in job matching and documents.">

      <ImportCv onImport={handleImport} />

      <ProfileCompletionCard data={profileData} onNavigateToTab={setActiveTab} />

      <Tabs
        key={importCount}
        value={activeTab}
        onValueChange={(v) => {
          if (v) setActiveTab(v)
          refreshProfile()
        }}
      >
        <div className="min-w-0 overflow-x-auto pb-2 scrollbar-thin">
          <TabsList variant="line">
            <TabsTrigger value="basic">Basic Info</TabsTrigger>
            <TabsTrigger value="skills">Skills</TabsTrigger>
            <TabsTrigger value="experience">Experience</TabsTrigger>
            <TabsTrigger value="projects">Projects</TabsTrigger>
            <TabsTrigger value="education">Education</TabsTrigger>
            <TabsTrigger value="certifications">Certifications</TabsTrigger>
            <TabsTrigger value="sync">External Sync</TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="basic">
          <ProfileForm />
        </TabsContent>

        <TabsContent value="skills">
          <SkillsManager />
        </TabsContent>

        <TabsContent value="experience">
          <ExperienceList />
        </TabsContent>

        <TabsContent value="projects">
          <ProjectsList />
        </TabsContent>

        <TabsContent value="education">
          <EducationList />
        </TabsContent>

        <TabsContent value="certifications">
          <CertificationsList />
        </TabsContent>

        <TabsContent value="sync">
          <ExternalSyncPanel />
        </TabsContent>
      </Tabs>
    </PageContainer>
  )
}
