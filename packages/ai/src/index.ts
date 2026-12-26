import type { z } from 'zod';

export type Part = { text: string } | { /** A JPEG. */ image: Buffer };
export interface AiRequest<T> {
  /** Who the model is and how it writes. The same for every request, so it is paid for once. */
  system: string;
  /** The lecture. Requests that share it word for word read it from the provider's cache at a tenth of the price. */
  context?: string;
  prompt: Part[];
  schema: z.ZodType<T>;
  effort?: 'low' | 'medium' | 'high';
}
export interface Usage { model: string; input: number; cached: number; output: number; /** In dollars. Null when the provider has a free plan, so the price is not known. */ cost: number | null }

/** The one door to any AI provider. The engines never know which one is behind it. */
export interface Ai {
  /** How many requests may run together. */
  readonly parallel: number;
  /** How many slides it can look at together without missing details. */
  readonly slidesAtOnce: number;
  /** Whether it can find mistakes in an explanation. Asking one that cannot only wastes the student's time. */
  readonly canReview: boolean;
  ask<T>(request: AiRequest<T>, signal?: AbortSignal): Promise<{ data: T; usage: Usage }>;
}

export type AiProblem = 'key' | 'credit' | 'busy' | 'offline' | 'refused' | 'invalid' | 'local';
export class AiError extends Error {
  readonly problem: AiProblem;
  constructor(problem: AiProblem, detail = '') {
    super(detail || problem);
    this.problem = problem;
  }
}
/** Checks an answer before anything uses it. An answer in the wrong shape never reaches the database. */
export function readAnswer<T>(text: string, schema: z.ZodType<T>): T {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new AiError('invalid', 'the answer is not complete JSON');
  }
  const read = schema.safeParse(value);
  if (!read.success) throw new AiError('invalid', read.error.issues.slice(0, 3).map((i) => `${i.path.join('.')}: ${i.message}`).join('; '));
  return read.data;
}
/** A badly shaped answer is asked for once more. Every other failure is passed on. */
export async function twice<T>(ask: () => Promise<T>): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    if (error instanceof AiError && error.problem === 'invalid') return ask();
    throw error;
  }
}

export * from './claude.ts';
export * from './gemini.ts';
