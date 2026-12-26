import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  INSTANCE_ID: z.string().trim().min(1).default("api-1"),
  CORS_ORIGIN: z.string().trim().default("http://localhost:5173"),
  DATABASE_URL: z.string().trim().min(1, "DATABASE_URL is required"),
  JWT_SECRET: z.string().trim().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN: z.string().trim().default("7d"),
  ADMIN_EMAIL: z.string().trim().email().default("admin@krikbuzz.live"),
  ADMIN_PASSWORD: z.string().trim().min(6).default("admin12345"),
  ADMIN_NAME: z.string().trim().min(1).default("Match Admin"),
  REDIS_URL: z.string().trim().optional().default(""),
  GEMINI_API_KEY: z.string().trim().optional().default(""),
  GEMINI_MODEL: z.string().trim().default("gemini-3.5-flash-lite"),
  CRICKET_API_KEY: z.string().trim().optional().default(""),
  CRICKET_API_CACHE_TTL_MS: z.coerce.number().int().min(60_000).default(20 * 60_000),
  SIMULATOR_ENABLED: z
    .string()
    .optional()
    .default("true")
    .transform((v) => v.toLowerCase() !== "false"),
  SIMULATOR_INTERVAL_MS: z.coerce.number().int().min(500).default(2500),
  VAPID_PUBLIC_KEY: z.string().trim().optional().default(""),
  VAPID_PRIVATE_KEY: z.string().trim().optional().default(""),
  VAPID_SUBJECT: z.string().trim().default("mailto:admin@krikbuzz.live"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error("[env] Invalid environment configuration:", parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const raw = parsed.data;

export const env = {
  ...raw,
  isProd: raw.NODE_ENV === "production",
  adminEmail: raw.ADMIN_EMAIL.toLowerCase(),
  corsOrigins: raw.CORS_ORIGIN.split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
} as const;
