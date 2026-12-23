import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  REDIS_URL: z.string().min(1, 'REDIS_URL is required'),
  JWT_ACCESS_PRIVATE_KEY: z.string().min(1, 'JWT_ACCESS_PRIVATE_KEY is required'),
  JWT_ACCESS_PUBLIC_KEY: z.string().min(1, 'JWT_ACCESS_PUBLIC_KEY is required'),
  JWT_REFRESH_PRIVATE_KEY: z.string().min(1, 'JWT_REFRESH_PRIVATE_KEY is required'),
  JWT_REFRESH_PUBLIC_KEY: z.string().min(1, 'JWT_REFRESH_PUBLIC_KEY is required'),
  TOKEN_PEPPER: z.string().regex(/^[0-9a-f]{64}$/, 'TOKEN_PEPPER must be a 64-character hex string'),
  PAYOUT_ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/, 'PAYOUT_ENCRYPTION_KEY must be a 64-character hex string').optional(),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  AWS_REGION: z.string().min(1, 'AWS_REGION is required'),
  AWS_S3_BUCKET: z.string().min(1, 'AWS_S3_BUCKET is required'),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment variables');
}

export const env = parsed.data;

export const isProduction = env.NODE_ENV === 'production';
export const isDevelopment = env.NODE_ENV === 'development';