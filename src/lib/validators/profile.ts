import { z } from "zod";

export const profileSchema = z.object({
  firstName: z.string().min(1, "First name is required").max(100),
  lastName: z.string().min(1, "Last name is required").max(100),
  email: z.string().email("Invalid email address"),
  phone: z.string().max(20).optional(),
  location: z.string().max(200).optional(),
  summary: z.string().max(2000).optional(),
  linkedinUrl: z.string().url("Invalid URL").optional().or(z.literal("")),
  githubUrl: z.string().url("Invalid URL").optional().or(z.literal("")),
  portfolioUrl: z.string().url("Invalid URL").optional().or(z.literal("")),
});

export const skillSchema = z.object({
  name: z.string().min(1, "Skill name is required").max(100),
  category: z.string().max(100).optional(),
  proficiency: z.number().int().min(1).max(5).optional(),
});

export const experienceSchema = z.object({
  position: z.string().min(1, "Job title is required").max(200),
  company: z.string().min(1, "Company name is required").max(200),
  location: z.string().max(200).optional(),
  description: z.string().max(5000).optional(),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().optional(),
  current: z.boolean().optional(),
  achievements: z.array(z.string()).optional(),
});

export const educationSchema = z.object({
  degree: z.string().min(1, "Degree is required").max(200),
  institution: z.string().min(1, "Institution name is required").max(200),
  field: z.string().max(200).optional(),
  startDate: z.string().min(1, "Start date is required"),
  endDate: z.string().optional(),
  gpa: z.number().min(0).max(10).optional(),
  description: z.string().max(2000).optional(),
});

export const projectSchema = z.object({
  name: z.string().min(1, "Project name is required").max(200),
  description: z.string().max(2000).optional(),
  url: z.string().url("Invalid URL").optional().or(z.literal("")),
  repoUrl: z.string().url("Invalid URL").optional().or(z.literal("")),
  technologies: z.array(z.string()).optional(),
  highlights: z.array(z.string()).optional(),
  source: z.string().max(100).optional(),
});

export const certificationSchema = z.object({
  name: z.string().min(1, "Certification name is required").max(200),
  issuer: z.string().max(200).optional(),
  date: z.string().optional(),
  expiryDate: z.string().optional(),
  url: z.string().url("Invalid URL").optional().or(z.literal("")),
});

export type ProfileInput = z.infer<typeof profileSchema>;
export type SkillInput = z.infer<typeof skillSchema>;
export type ExperienceInput = z.infer<typeof experienceSchema>;
export type EducationInput = z.infer<typeof educationSchema>;
export type ProjectInput = z.infer<typeof projectSchema>;
export type CertificationInput = z.infer<typeof certificationSchema>;
