import { z } from "zod";

export const jobSchema = z.object({
  title: z.string().min(1, "Job title is required").max(200),
  company: z.string().min(1, "Company name is required").max(200),
  location: z.string().max(200).optional(),
  description: z.string().max(50000).optional(),
  url: z.string().url("Invalid URL").optional().or(z.literal("")),
  salary: z.string().max(100).optional(),
  source: z.string().max(50).optional(),
  remote: z.boolean().optional(),
});

export const jobSearchSchema = z.object({
  keywords: z.string().min(1, "Search keywords are required").max(200),
  location: z.string().max(200).optional(),
  page: z.number().int().min(1).optional(),
  sources: z.array(z.enum(["linkedin", "indeed", "manual"])).optional(),
});

export const manualJobSchema = z.object({
  description: z.string().min(10, "Job description must be at least 10 characters").max(50000),
});

export type JobInput = z.infer<typeof jobSchema>;
export type JobSearchInput = z.infer<typeof jobSearchSchema>;
export type ManualJobInput = z.infer<typeof manualJobSchema>;
