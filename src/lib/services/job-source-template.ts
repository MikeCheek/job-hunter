// Substitutes known placeholders in a job source's search URL template.
// {keywords} and {location} are the only ones supported — kept simple and
// explicit rather than a generic templating engine, since the only real
// use case here is "build a URL the same way LinkedIn/Indeed do for a
// given search".
export function buildSearchUrlFromTemplate(
  template: string,
  params: { keywords: string; location?: string }
): string {
  return template
    .replace(/\{keywords\}/g, encodeURIComponent(params.keywords))
    .replace(/\{location\}/g, encodeURIComponent(params.location || ""))
}

export function templateHasPlaceholder(template: string): boolean {
  return /\{keywords\}/.test(template)
}
