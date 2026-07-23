import { z } from "zod"

export const coverLetterSchema = z.object({
  greeting: z.string(),
  opening: z.string(),
  body: z.string(),
  closing: z.string(),
  signature: z.string(),
})

export type CoverLetterContent = z.infer<typeof coverLetterSchema>
