import { z } from "zod"

export const cvExperienceSchema = z.object({
  company: z.string(),
  role: z.string(),
  location: z.string().optional().default(""),
  period: z.string(),
  bullets: z.array(z.string()),
})

export const cvProjectSchema = z.object({
  name: z.string(),
  description: z.string(),
  highlights: z.array(z.string()),
})

export const cvEducationSchema = z.object({
  institution: z.string(),
  degree: z.string(),
  period: z.string(),
  details: z.string().optional(),
})

export const cvContentSchema = z.object({
  summary: z.string(),
  skills: z.array(z.string()),
  experience: z.array(cvExperienceSchema),
  projects: z.array(cvProjectSchema),
  education: z.array(cvEducationSchema),
})

export type CvContent = z.infer<typeof cvContentSchema>
export type CvExperience = z.infer<typeof cvExperienceSchema>
export type CvProject = z.infer<typeof cvProjectSchema>
export type CvEducation = z.infer<typeof cvEducationSchema>
