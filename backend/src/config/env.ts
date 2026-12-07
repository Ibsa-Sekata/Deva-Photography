import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z
    .string()
    .min(32, 'JWT_SECRET must be at least 32 characters long'),
  JWT_EXPIRES_IN: z.string().min(1).default('1d'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  TRUST_PROXY: z.coerce.number().int().min(0).max(10).default(0),
  UPLOAD_DIR: z.string().trim().min(1).default('uploads'),
  MAX_PHOTO_SIZE_MB: z.coerce.number().int().min(1).max(100).default(50),
  STUDIO_TIMEZONE: z.string().trim().min(1).default('Africa/Addis_Ababa'),
  PASSWORD_RESET_EXPIRES_MINUTES: z.coerce.number().int().min(5).max(120).default(15),
  MAIL_PROVIDER: z.enum(['dev_sink', 'webhook', 'disabled']).optional(),
  MAIL_FROM: z.string().email().default('no-reply@devaphotography.local'),
  MAIL_WEBHOOK_URL: z.string().optional(),
  MAIL_WEBHOOK_API_KEY: z.string().optional(),
  APP_BASE_URL: z.string().url().default('http://localhost:5173'),
});

function loadEnv() {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const formatted = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${formatted}`);
  }

  const data = parsed.data;
  const mailProvider =
    data.MAIL_PROVIDER ?? (data.NODE_ENV === 'production' ? 'disabled' : 'dev_sink');

  if (
    data.NODE_ENV === 'production' &&
    data.JWT_SECRET.includes('replace_with_a_long_random_secret')
  ) {
    throw new Error('Production JWT_SECRET cannot use the example placeholder value.');
  }

  if (data.NODE_ENV === 'production' && mailProvider === 'dev_sink') {
    throw new Error('MAIL_PROVIDER=dev_sink is not allowed in production.');
  }

  if (mailProvider === 'webhook' && !data.MAIL_WEBHOOK_URL) {
    throw new Error('MAIL_WEBHOOK_URL is required when MAIL_PROVIDER=webhook.');
  }

  const corsOrigins = data.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (corsOrigins.length === 0) {
    throw new Error('CORS_ORIGIN must include at least one allowed origin.');
  }

  let validatedTz = data.STUDIO_TIMEZONE;
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: validatedTz }).format(new Date());
  } catch {
    validatedTz = 'UTC';
  }

  return {
    ...data,
    MAIL_PROVIDER: mailProvider,
    CORS_ORIGINS: corsOrigins,
    STUDIO_TIMEZONE: validatedTz,
  } as const;
}

export const env = loadEnv();
export type AppEnv = typeof env;
