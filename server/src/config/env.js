import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const WEAK_SECRET_PREFIXES = ['dev-', 'replace-with-'];

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    APP_ENV: z.enum(['development', 'staging', 'production']).optional(),
    PORT: z.coerce.number().int().positive().default(5000),
    CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
    MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/fleetsphere'),
    REQUIRE_MONGODB_TRANSACTIONS: z.enum(['true', 'false']).optional(),
    JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-in-production-32chars'),
    JWT_REFRESH_SECRET: z.string().min(16).default('dev-refresh-secret-change-in-production-32chars'),
    JWT_ACCESS_TTL: z.string().default('15m'),
    JWT_REFRESH_TTL_DAYS: z.coerce.number().int().positive().default(7),
    COOKIE_SECURE: z
      .string()
      .optional()
      .transform((v) => v === 'true'),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    STORAGE_PROVIDER: z.enum(['local', 's3']).default('local'),
    LOCAL_UPLOAD_DIR: z.string().default('./uploads'),
    MAX_UPLOAD_MB: z.coerce.number().positive().default(10),
    S3_ENDPOINT: z.string().optional().default(''),
    S3_REGION: z.string().default('us-east-1'),
    S3_BUCKET: z.string().optional().default(''),
    S3_ACCESS_KEY_ID: z.string().optional().default(''),
    S3_SECRET_ACCESS_KEY: z.string().optional().default(''),
    MAP_STYLE_URL: z.string().optional().default(''),
    ROUTING_PROVIDER: z.enum(['none', 'osrm', 'openrouteservice']).default('none'),
    ROUTING_API_URL: z.string().optional().default(''),
    ROUTING_API_KEY: z.string().optional().default(''),
    SMTP_HOST: z.string().optional().default(''),
    SMTP_PORT: z.coerce.number().int().positive().default(587),
    SMTP_USER: z.string().optional().default(''),
    SMTP_PASS: z.string().optional().default(''),
    SMTP_FROM: z.string().default('no-reply@fleetsphere.local'),
    ENABLE_SWAGGER: z
      .string()
      .optional()
      .transform((v) => (v === undefined ? true : v === 'true')),
  })
  .superRefine((data, ctx) => {
    const isProduction = data.NODE_ENV === 'production';
    const isStrictDeployEnv = isProduction || data.APP_ENV === 'staging' || data.APP_ENV === 'production';

    if (data.COOKIE_SAME_SITE === 'none' && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: "COOKIE_SECURE must be true when COOKIE_SAME_SITE is 'none'",
      });
    }

    if (isStrictDeployEnv && !data.COOKIE_SECURE) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['COOKIE_SECURE'],
        message: 'COOKIE_SECURE must be true in staging and production environments',
      });
    }

    if (isStrictDeployEnv && data.REQUIRE_MONGODB_TRANSACTIONS === 'false') {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['REQUIRE_MONGODB_TRANSACTIONS'],
        message: 'REQUIRE_MONGODB_TRANSACTIONS cannot be disabled in staging or production',
      });
    }

    if (isProduction) {
      if (
        data.JWT_ACCESS_SECRET.length < 32 ||
        data.JWT_REFRESH_SECRET.length < 32 ||
        WEAK_SECRET_PREFIXES.some(
          (prefix) =>
            data.JWT_ACCESS_SECRET.startsWith(prefix) || data.JWT_REFRESH_SECRET.startsWith(prefix)
        )
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message:
            'Production deployment requires explicit non-default JWT_ACCESS_SECRET and JWT_REFRESH_SECRET (>= 32 chars)',
        });
      }

      if (data.JWT_ACCESS_SECRET === data.JWT_REFRESH_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be distinct in production',
        });
      }

      if (data.STORAGE_PROVIDER === 's3' && (!data.S3_BUCKET || !data.S3_ACCESS_KEY_ID || !data.S3_SECRET_ACCESS_KEY)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['STORAGE_PROVIDER'],
          message: 'STORAGE_PROVIDER=s3 requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY',
        });
      }
    }
  })
  .transform((data) => {
    const isStrictDeployEnv =
      data.NODE_ENV === 'production' || data.APP_ENV === 'staging' || data.APP_ENV === 'production';

    return {
      ...data,
      APP_ENV: data.APP_ENV || (data.NODE_ENV === 'production' ? 'production' : 'development'),
      REQUIRE_MONGODB_TRANSACTIONS:
        data.REQUIRE_MONGODB_TRANSACTIONS !== undefined
          ? data.REQUIRE_MONGODB_TRANSACTIONS === 'true'
          : isStrictDeployEnv,
    };
  });

export function parseEnv(rawEnv = process.env) {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    const err = new Error(`Invalid environment configuration: ${JSON.stringify(fieldErrors)}`);
    err.fieldErrors = fieldErrors;
    throw err;
  }
  return parsed.data;
}

let env;
try {
  env = parseEnv(process.env);
} catch (err) {
  console.error(err.message);
  process.exit(1);
}

export default env;
