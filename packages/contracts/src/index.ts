/** Shapes shared by the API and the web app. Both sides check data against these, so they cannot drift apart. */
import { z } from 'zod';

export const HealthResponse = z.object({
  app: z.literal('fahim'),
  status: z.enum(['ok', 'degraded']),
  database: z.enum(['up', 'down']),
  aiProvider: z.literal('mock'),
});
export type HealthResponse = z.infer<typeof HealthResponse>;

/** Every failed request answers with this shape. `requestId` finds the matching line in the server log. */
export const ErrorResponse = z.object({
  error: z.object({ code: z.string(), message: z.string(), requestId: z.string() }),
});
export type ErrorResponse = z.infer<typeof ErrorResponse>;
