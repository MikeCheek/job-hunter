// Default content rules for generated CVs/cover letters. Shared by the
// server (generation) and the client (settings + builders) so there's a
// single source of truth. Keep in sync with the @default on UserSettings
// in prisma/schema.prisma.
export const DEFAULT_CV_RULES = [
  "Maximum 1 page",
  "No text overflow — content must fit cleanly within the page",
  "Include at most 3 of the most relevant projects",
  "Always include education and work experience sections",
  "Highlight experience and skills tailored to the specific position being applied for",
  "List skills most relevant to the position first, then other skills",
  "Include a brief mention of soft skills and personal interests",
];

export const DEFAULT_COVER_LETTER_RULES = [
  "Maximum 1 page",
  "No text overflow — content must fit cleanly within the page",
  "Tailor the tone and content to the specific position and company",
  "Reference specific, genuine connections between the candidate's background and the role — avoid generic phrasing",
];
