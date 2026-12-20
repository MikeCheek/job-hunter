import type { Job, JobAnalysis, Application, ApplicationStatus, UserSettings, Prisma } from "@prisma/client"
export type { Job, JobAnalysis, Application, ApplicationStatus, UserSettings }

// The profile with every relation the AI prompts and CV builder read.
export type FullProfile = Prisma.ProfileGetPayload<{
  include: { skills: true; experiences: true; education: true; projects: true; certifications: true }
}>

// The job fields prompts read. Kept loose (all optional except title and
// company) so both DB rows and freshly scraped results fit.
export interface JobForPrompt {
  title: string
  company: string
  location?: string | null
  description?: string | null
  requirements?: string[]
}

export interface SearchParams {
  keywords: string[]
  locations: string[]
  sources: string[]
  filters?: {
    datePosted?: string
    experienceLevel?: string
    remote?: boolean
    jobType?: string
  }
}

export interface JobSearchResult {
  jobs: Job[]
  total: number
  source: string
}

export interface AiGenerateOptions {
  temperature?: number
  maxTokens?: number
  systemPrompt?: string
}

export interface JobAnalysisResult {
  matchScore: number
  skillMatch: string[]
  skillGap: string[]
  experienceMatch: boolean
  educationMatch: boolean
  summary: string
  recommendation: string
  suggestedCvFocus: string[]
  salaryEstimate?: string
}

export interface CvContent {
  summary: string
  skills: string[]
  experience: CvExperience[]
  projects: CvProject[]
  education: CvEducation[]
}

export interface CvExperience {
  company: string
  role: string
  location?: string
  period: string
  bullets: string[]
}

export interface CvProject {
  name: string
  description: string
  highlights: string[]
}

export interface CvEducation {
  institution: string
  degree: string
  period: string
  details?: string
}

export interface CoverLetterContent {
  greeting: string
  opening: string
  body: string
  closing: string
  signature: string
}

export interface GitHubRepo {
  name: string
  description: string | null
  html_url: string
  stargazers_count: number
  forks_count: number
  topics: string[]
  languages: Record<string, number>
}

export interface KaggleData {
  notebooks: KaggleItem[]
  datasets: KaggleItem[]
  competitions: KaggleItem[]
}

export interface KaggleItem {
  name: string
  title: string
  url: string
  totalVotes?: number
  medals?: string
}

export interface PortfolioData {
  projects: PortfolioProject[]
  bio: string
}

export interface PortfolioProject {
  name: string
  description: string
  technologies: string[]
  url?: string
}

export interface ApplicationFilters {
  status?: string[]
  companies?: string[]
  dateFrom?: string
  dateTo?: string
  minMatchScore?: number
  hasCv?: boolean
  hasCoverLetter?: boolean
  sources?: string[]
  search?: string
}
