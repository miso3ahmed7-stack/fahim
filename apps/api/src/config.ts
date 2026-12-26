import { z } from 'zod';

const port = z.coerce.number().int().min(1).max(65535);
const Env = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  API_PORT: port,
  FILES_FOLDER: z.string().min(1),
  /** Where the student's AI choices and keys are kept. */
  AI_SETTINGS: z.string().min(1),
  /** Where the local model lives. */
  LOCAL_AI: z.string().min(1),
  LOGS_FOLDER: z.string().min(1),
  /** Hosts the browser may use to reach the API, such as localhost:5173. */
  ALLOWED_HOSTS: z.string().default('').transform((v) => v.split(',').filter(Boolean)),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error', 'silent']).default('info'),
});

export type Config = ReturnType<typeof readConfig>;

/** Reads settings once, at start. A wrong or missing one stops the server and names it, without printing its value. */
export function readConfig(env: Record<string, string | undefined>) {
  const read = Env.safeParse(env);
  if (!read.success) {
    const names = [...new Set(read.error.issues.map((i) => i.path.join('.')))].join(', ');
    throw new Error(`Missing or wrong settings: ${names}`);
  }
  const e = read.data;
  return { databaseUrl: e.DATABASE_URL, port: e.API_PORT, filesFolder: e.FILES_FOLDER, aiSettings: e.AI_SETTINGS, localAi: e.LOCAL_AI, logsFolder: e.LOGS_FOLDER, allowedHosts: e.ALLOWED_HOSTS, logLevel: e.LOG_LEVEL };
}
