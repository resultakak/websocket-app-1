import { z } from 'zod';
import dotenv from 'dotenv';

// Load environment variables from .env file
dotenv.config();

const envSchema = z.object({
  // Server
  PORT: z.string().default('3000').transform(Number),
  WS_PATH: z.string().default('/ws'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Redis
  REDIS_URL: z.string().default('redis://localhost:6379'),

  // JWT
  JWT_SECRET: z.string().optional(),
  JWT_PUBLIC_KEY: z.string().optional(),
  JWT_ALGORITHM: z.enum(['HS256', 'RS256']).default('HS256'),
  JWT_EXPIRATION: z.string().default('1h'),

  // Rate Limiting
  RATE_LIMIT_WINDOW_MS: z.string().default('60000').transform(Number),
  RATE_LIMIT_MAX_REQUESTS: z.string().default('100').transform(Number),

  // CORS
  CORS_ORIGIN: z.string().default('*'),

  // Logging
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
});

function validateConfig(): z.infer<typeof envSchema> {
  const parsed = envSchema.safeParse(process.env);

  if (!parsed.success) {
    const errors = parsed.error.issues.map((e) => `${e.path.join('.')}: ${e.message}`).join('\n');
    throw new Error(`Configuration validation failed:\n${errors}`);
  }

  const config = parsed.data;

  // Validate JWT configuration
  if (config.JWT_ALGORITHM === 'HS256' && !config.JWT_SECRET) {
    throw new Error('JWT_SECRET is required when using HS256 algorithm');
  }

  if (config.JWT_ALGORITHM === 'RS256' && !config.JWT_PUBLIC_KEY) {
    throw new Error('JWT_PUBLIC_KEY is required when using RS256 algorithm');
  }

  return config;
}

export const config = validateConfig();

export type Config = typeof config;
