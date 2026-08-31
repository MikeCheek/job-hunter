/**
 * Seeds the database with realistic mock data for local testing/demos.
 *
 * Reconstructed from our conversation's schema, NOT verified against your
 * actual current prisma/schema.prisma (this sandbox session reset, so I no
 * longer have your real project files to check against). Several fields
 * used below (starred, seniorityLevel, originalLanguage, cvRules, etc.)
 * were added at various points this session — if any field name here
 * doesn't match your real schema, `npx prisma db seed` will fail with a
 * clear TypeScript error naming the exact mismatched field, which is the
 * fastest way to reconcile it: just adjust that one line.
 *
 * Idempotent — running it again does nothing if the mock profile already
 * exists, rather than creating duplicates.
 */
import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

const MOCK_EMAIL = "jamie.rivera@example.com"

async function main() {
  const existing = await prisma.profile.findFirst({ where: { email: MOCK_EMAIL } })
  if (existing) {
    console.log("Mock profile already exists — skipping seed. Delete it first to reseed.")
    return
  }

  console.log("Seeding mock data...")

  const profile = await prisma.profile.create({
    data: {
      name: "Jamie Rivera",
      email: MOCK_EMAIL,
      phone: "+1 555-0142",
      location: "Austin, TX",
      summary:
        "Full-stack engineer with 5 years building data-heavy web applications. Comfortable across the stack, with particular depth in React, Node.js, and PostgreSQL. Recently focused on applying ML models to production systems.",
      linkedInUrl: "https://linkedin.com/in/jamierivera-example",
      githubUsername: "jamierivera-demo",
      portfolioUrl: "https://jamierivera.example.dev",

      skills: {
        create: [
          { name: "TypeScript", category: "Languages", proficiency: 5 },
          { name: "React", category: "Frameworks", proficiency: 5 },
          { name: "Node.js", category: "Frameworks", proficiency: 4 },
          { name: "PostgreSQL", category: "Tools", proficiency: 4 },
          { name: "Python", category: "Languages", proficiency: 3 },
          { name: "Docker", category: "Tools", proficiency: 4 },
          { name: "Team leadership", category: "Soft Skills", proficiency: 4 },
        ],
      },

      experiences: {
        create: [
          {
            company: "Northwind Data Co.",
            position: "Senior Software Engineer",
            location: "Remote",
            description:
              "Led development of the internal analytics platform serving 200+ business users. Migrated legacy monolith to a service-based architecture, cutting deploy time from 40 minutes to under 5.",
            startDate: new Date("2022-03-01"),
            endDate: null,
            current: true,
            achievements: [
              "Reduced API p95 latency by 60% through query optimization and caching",
              "Mentored 3 junior engineers, two of whom were promoted within a year",
              "Designed the event-sourcing pipeline now used by 4 other teams",
            ],
          },
          {
            company: "Fernwood Labs",
            position: "Software Engineer",
            location: "Austin, TX",
            description:
              "Built customer-facing features for a B2B SaaS product in the logistics space, from initial React prototypes through production rollout.",
            startDate: new Date("2019-06-01"),
            endDate: new Date("2022-02-01"),
            current: false,
            achievements: [
              "Shipped the route-optimization dashboard, adopted by 80% of active customers within 3 months",
              "Introduced automated end-to-end testing, cutting regression bugs by half",
            ],
          },
        ],
      },

      education: {
        create: [
          {
            institution: "University of Texas at Austin",
            degree: "B.S.",
            field: "Computer Science",
            startDate: new Date("2015-08-01"),
            endDate: new Date("2019-05-01"),
            gpa: 3.7,
            description: "Focus in distributed systems and machine learning.",
          },
        ],
      },

      projects: {
        create: [
          {
            name: "routeoptimizer",
            description:
              "Open-source route optimization library using a genetic algorithm approach, with a live playground demo.",
            url: "https://routeoptimizer-demo.example.dev",
            repoUrl: "https://github.com/jamierivera-demo/routeoptimizer",
            readme: null,
            technologies: ["Python", "NumPy", "FastAPI"],
            highlights: ["420+ GitHub stars", "Featured in a PyCon lightning talk"],
            source: "github",
          },
          {
            name: "budgetbuddy",
            description: "A personal finance tracker with automatic transaction categorization.",
            url: "https://budgetbuddy-demo.example.dev",
            repoUrl: "https://github.com/jamierivera-demo/budgetbuddy",
            readme: null,
            technologies: ["TypeScript", "Next.js", "PostgreSQL"],
            highlights: ["Used daily by 200+ beta testers"],
            source: "github",
          },
        ],
      },

      certifications: {
        create: [
          {
            name: "AWS Certified Solutions Architect – Associate",
            issuer: "Amazon Web Services",
            date: new Date("2023-04-01"),
            url: "",
          },
        ],
      },

      settings: {
        create: {
          defaultAiProvider: "openrouter",
          temperature: 0.7,
          defaultKeywords: ["Software Engineer", "Full Stack Engineer"],
          defaultLocations: ["Austin, TX", "Remote"],
          excludeKeywords: ["Staffing agency"],
          minMatchScore: 50,
          emailAlerts: false,
          alertFrequency: "daily",
          cvRules: [
            "Maximum 1 page",
            "No text overflow — content must fit cleanly within the page",
            "Include at most 3 of the most relevant projects",
            "Always include education and work experience sections",
            "Highlight experience and skills tailored to the specific position being applied for",
            "List skills most relevant to the position first, then other skills",
            "Include a brief mention of soft skills and personal interests",
          ],
          coverLetterRules: [
            "Maximum 1 page",
            "No text overflow — content must fit cleanly within the page",
            "Tailor the tone and content to the specific position and company",
            "Reference specific, genuine connections between the candidate's background and the role — avoid generic phrasing",
          ],
        },
      },
    },
  })

  console.log(`Created profile: ${profile.name} (${profile.id})`)

  const jobsData = [
    {
      title: "Senior Full Stack Engineer",
      company: "Beacon Analytics",
      location: "Remote",
      description:
        "We're looking for a senior full stack engineer to help build our next-generation analytics platform. You'll work across the stack, from React on the frontend to PostgreSQL data pipelines on the backend.",
      requirements: ["5+ years professional experience", "Strong TypeScript/React skills", "Experience with PostgreSQL at scale"],
      responsibilities: ["Design and build new platform features", "Mentor junior engineers", "Participate in on-call rotation"],
      salaryMin: 140000,
      salaryMax: 175000,
      currency: "USD",
      jobType: "full-time",
      seniorityLevel: "Mid-Senior level",
      remote: true,
      source: "linkedin",
      sourceUrl: "https://linkedin.com/jobs/view/mock-1",
      starred: true,
      postedDate: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000),
      matchScore: 88,
    },
    {
      title: "Backend Engineer, Python",
      company: "Fernhill Robotics",
      location: "Austin, TX",
      description:
        "Join our backend team building the control systems software for autonomous warehouse robots. Python-heavy, real-time constraints, genuinely hard problems.",
      requirements: ["Strong Python fundamentals", "Experience with real-time or embedded systems a plus"],
      responsibilities: ["Build and maintain fleet coordination services", "Write extensive automated tests"],
      salaryMin: 120000,
      salaryMax: 150000,
      currency: "USD",
      jobType: "full-time",
      seniorityLevel: "Mid-Senior level",
      remote: false,
      source: "indeed",
      sourceUrl: "https://indeed.com/viewjob?mock=2",
      starred: false,
      postedDate: new Date(Date.now() - 8 * 24 * 60 * 60 * 1000),
      matchScore: 61,
    },
    {
      title: "Frontend Engineer (Contract)",
      company: "Willow Creative Studio",
      location: "Remote",
      description:
        "6-month contract building marketing sites and internal tools for a small creative agency's clients. React/Next.js.",
      requirements: ["3+ years React experience", "Strong eye for UI polish"],
      responsibilities: ["Build client-facing marketing sites", "Collaborate directly with designers"],
      salaryMin: null,
      salaryMax: null,
      currency: "USD",
      jobType: "contract",
      seniorityLevel: "Associate",
      remote: true,
      source: "linkedin",
      sourceUrl: "https://linkedin.com/jobs/view/mock-3",
      starred: false,
      postedDate: new Date(Date.now() - 1 * 24 * 60 * 60 * 1000),
      matchScore: null, // not yet analyzed — demonstrates the "Analyze" flow
    },
  ]

  for (const jobData of jobsData) {
    const { matchScore, ...jobFields } = jobData
    const job = await prisma.job.create({ data: jobFields })

    if (matchScore != null) {
      await prisma.jobAnalysis.create({
        data: {
          jobId: job.id,
          matchScore,
          skillMatch: ["TypeScript", "React", "PostgreSQL"],
          skillGap: matchScore < 70 ? ["Python", "Real-time systems"] : [],
          experienceMatch: matchScore >= 70,
          educationMatch: true,
          summary:
            matchScore >= 80
              ? "Strong match — your production experience with TypeScript and PostgreSQL aligns closely with this role's core requirements."
              : "Moderate match — core web skills transfer well, but this role leans more heavily on domain experience you haven't listed.",
          recommendation:
            matchScore >= 80 ? "Strong Fit" : matchScore >= 60 ? "Good Fit" : "Moderate Fit",
          suggestedCvFocus: ["Lead with backend/data platform experience", "Highlight mentorship and system design work"],
          salaryEstimate: jobData.salaryMin ? `$${jobData.salaryMin.toLocaleString()} - $${jobData.salaryMax?.toLocaleString()}` : undefined,
        },
      })
    }

    console.log(`Created job: ${job.title} at ${job.company}`)
  }

  console.log("Seed complete.")
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
