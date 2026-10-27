import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const rootEnv = fileURLToPath(new URL('../../../.env', import.meta.url));
if (existsSync(rootEnv)) process.loadEnvFile(rootEnv);

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8787),
  HOST: z.string().default('127.0.0.1'),
  CORS_ORIGINS: z
    .string()
    .default('http://localhost:5173,http://127.0.0.1:5173')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  DATA_USER_AGENT: z
    .string()
    .default('TerraWatch/0.1 (+https://github.com/farisbadawi/terra-watch)'),
  FIRMS_MAP_KEY: z.string().optional(),
  /** Where long lived upstream data (NWS zone shapes, decoded GFS hours) is cached on disk. Empty disables the disk cache. */
  CACHE_DIR: z.string().default(fileURLToPath(new URL('../.cache', import.meta.url))),
});

export type Env = z.infer<typeof envSchema>;

export const loadEnv = (source: NodeJS.ProcessEnv = process.env): Env => envSchema.parse(source);
