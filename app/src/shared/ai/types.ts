import type { z } from "zod";

export interface GenerateStructuredParams<T> {
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T, z.ZodTypeDef, unknown>;
  schemaName: string;
}

export interface AIProvider {
  readonly name: string;
  generateStructured<T>(params: GenerateStructuredParams<T>): Promise<T>;
}

export type AIProviderKind = "mock" | "gemini" | "openai" | "ollama";
