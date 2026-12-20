export interface AiProvider {
  name: string
  generate(prompt: string, options?: AiProviderGenerateOptions): Promise<string>
  isAvailable(): Promise<boolean>
}

export interface AiProviderGenerateOptions {
  temperature?: number
  maxTokens?: number
  systemPrompt?: string
  // The answer must be a JSON object. Providers that can enforce it do.
  json?: boolean
}
