import { z } from "zod";

export const applicationSchema = z.object({
  profileId: z.string().min(1, "Profile ID is required"),
  jobId: z.string().optional(),
  status: z
    .enum([
      "SAVED",
      "REVIEWING",
      "READY_TO_APPLY",
      "APPLIED",
      "INTERVIEW_SCHEDULED",
      "INTERVIEW_COMPLETED",
      "TECHNICAL_ASSESSMENT",
      "OFFER_RECEIVED",
      "NEGOTIATING",
      "ACCEPTED",
      "REJECTED",
      "WITHDRAWN",
    ])
    .optional(),
  notes: z.string().max(10000).optional(),
  resumeLatex: z.string().max(100000).optional(),
  coverLetterLatex: z.string().max(100000).optional(),
  appliedAt: z.string().datetime().optional(),
});

export const applicationUpdateSchema = z.object({
  status: z
    .enum([
      "SAVED",
      "REVIEWING",
      "READY_TO_APPLY",
      "APPLIED",
      "INTERVIEW_SCHEDULED",
      "INTERVIEW_COMPLETED",
      "TECHNICAL_ASSESSMENT",
      "OFFER_RECEIVED",
      "NEGOTIATING",
      "ACCEPTED",
      "REJECTED",
      "WITHDRAWN",
    ])
    .optional(),
  notes: z.string().max(10000).optional(),
  resumeLatex: z.string().max(100000).optional(),
  coverLetterLatex: z.string().max(100000).optional(),
  appliedAt: z.string().datetime().optional(),
});

export const applicationFilterSchema = z.object({
  profileId: z.string().optional(),
  status: z
    .enum([
      "SAVED",
      "REVIEWING",
      "READY_TO_APPLY",
      "APPLIED",
      "INTERVIEW_SCHEDULED",
      "INTERVIEW_COMPLETED",
      "TECHNICAL_ASSESSMENT",
      "OFFER_RECEIVED",
      "NEGOTIATING",
      "ACCEPTED",
      "REJECTED",
      "WITHDRAWN",
    ])
    .optional(),
  jobId: z.string().optional(),
  dateFrom: z.string().datetime().optional(),
  dateTo: z.string().datetime().optional(),
});

export const generateDocumentSchema = z.object({
  jobId: z.string().min(1, "Job ID is required"),
  profileId: z.string().min(1, "Profile ID is required"),
  templateId: z.string().min(1, "Template ID is required"),
  type: z.enum(["cv", "cover_letter"]),
});

export type ApplicationInput = z.infer<typeof applicationSchema>;
export type ApplicationUpdateInput = z.infer<typeof applicationUpdateSchema>;
export type ApplicationFilterInput = z.infer<typeof applicationFilterSchema>;
export type GenerateDocumentInput = z.infer<typeof generateDocumentSchema>;
