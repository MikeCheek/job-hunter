"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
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
  const [importedData, setImportedData] = useState<ExtractedProfile | null>(null)
  const [profileData, setProfileData] = useState<Record<string, any> | null>(null)
  const [activeTab, setActiveTab] = useState("basic")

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
    try {
      const profileRes = await fetch("/api/profile")
      const profile = profileRes.ok ? await profileRes.json() : null

      const profilePayload: Record<string, any> = {}
      if (data.firstName) profilePayload.firstName = data.firstName
      if (data.lastName) profilePayload.lastName = data.lastName
      if (data.email) profilePayload.email = data.email
      if (data.phone) profilePayload.phone = data.phone
      if (data.location) profilePayload.location = data.location
      if (data.summary) profilePayload.summary = data.summary
      if (data.linkedinUrl) profilePayload.linkedinUrl = data.linkedinUrl
      if (data.githubUrl) profilePayload.githubUrl = data.githubUrl
      if (data.portfolioUrl) profilePayload.portfolioUrl = data.portfolioUrl

      if (Object.keys(profilePayload).length > 0) {
        await fetch("/api/profile", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(profilePayload),
        })
      }

      for (const skill of data.skills) {
        await fetch("/api/profile/skills", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(skill),
        })
      }

      for (const exp of data.experiences) {
        const payload: Record<string, any> = {
          company: exp.company,
          position: exp.position,
          location: exp.location || null,
          description: exp.description || null,
          current: exp.current || false,
          achievements: exp.achievements || [],
        }
        if (exp.startDate) {
          try { payload.startDate = new Date(exp.startDate).toISOString() } catch {}
        }
        if (exp.endDate) {
          try { payload.endDate = new Date(exp.endDate).toISOString() } catch {}
        }
        await fetch("/api/profile/experience", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      }

      for (const edu of data.education) {
        const payload: Record<string, any> = {
          institution: edu.institution,
          degree: edu.degree,
          field: edu.field || null,
          gpa: edu.gpa || null,
          description: edu.description || null,
        }
        if (edu.startDate) {
          try { payload.startDate = new Date(edu.startDate).toISOString() } catch {}
        }
        if (edu.endDate) {
          try { payload.endDate = new Date(edu.endDate).toISOString() } catch {}
        }
        await fetch("/api/profile/education", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      }

      for (const proj of data.projects) {
        await fetch("/api/profile/projects", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: proj.name,
            description: proj.description || null,
            url: proj.url || null,
            technologies: proj.technologies || [],
            highlights: proj.highlights || [],
          }),
        })
      }

      for (const cert of data.certifications) {
        const payload: Record<string, any> = {
          name: cert.name,
          issuer: cert.issuer || null,
          url: cert.url || null,
        }
        if (cert.date) {
          try { payload.date = new Date(cert.date).toISOString() } catch {}
        }
        await fetch("/api/profile/certifications", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        })
      }

      setImportedData(data)
      window.location.reload()
    } catch (err) {
      console.error("Import save error:", err)
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-sm text-muted-foreground">
          Manage your profile information, skills, and external integrations.
        </p>
      </div>

      <ImportCv onImport={handleImport} />

      <ProfileCompletionCard data={profileData} onNavigateToTab={setActiveTab} />

      <Tabs
        value={activeTab}
        onValueChange={(v) => {
          if (v) setActiveTab(v)
          refreshProfile()
        }}
      >
        <TabsList variant="line">
          <TabsTrigger value="basic">Basic Info</TabsTrigger>
          <TabsTrigger value="skills">Skills</TabsTrigger>
          <TabsTrigger value="experience">Experience</TabsTrigger>
          <TabsTrigger value="projects">Projects</TabsTrigger>
          <TabsTrigger value="education">Education</TabsTrigger>
          <TabsTrigger value="certifications">Certifications</TabsTrigger>
          <TabsTrigger value="sync">External Sync</TabsTrigger>
        </TabsList>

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
    </div>
  )
}
