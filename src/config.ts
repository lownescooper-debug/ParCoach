// Par Coach Backend — Configuration

// JWT secret — env var in production, file secret or dev fallback otherwise
const JWT_SECRET =
  process.env.JWT_SECRET ||
  (() => {
    try {
      const { readFileSync, existsSync } = require('fs');
      if (existsSync('/run/secrets/jwt_secret')) {
        return readFileSync('/run/secrets/jwt_secret', 'utf-8').trim();
      }
    } catch {}
    return null;
  })() ||
  'par-coach-dev-jwt-secret-do-not-use-in-production';

const isProduction = process.env.NODE_ENV === 'production';

export const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  host: process.env.HOST || '0.0.0.0',
  isProduction,
  jwt: {
    secret: JWT_SECRET,
    accessExpiresIn: 15 * 60,      // 15 minutes
    refreshExpiresIn: 30 * 24 * 3600, // 30 days
  },
  rateLimiting: {
    max: isProduction ? 60 : 100,
    timeWindow: 60 * 1000, // 1 minute
  },
  ai: {
    provider: (process.env.AI_PROVIDER as string) || 'fallback', // 'fallback' | 'openai'
    openaiKey: process.env.OPENAI_API_KEY || '',
    openaiModel: 'gpt-4o',
  },
  storage: {
    uploadsDir: process.env.UPLOADS_DIR || resolveEnvSafe('uploads'),
  },
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY || '',
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    products: {
      monthly: process.env.STRIPE_MONTHLY_PRICE_ID || 'price_1TyERMDjdeat9kj6pObICcAL',
      annual: process.env.STRIPE_ANNUAL_PRICE_ID || 'price_1TyERUDjdeat9kj6Rv27At32',
    },
  },
  cors: {
    // In production, restrict to known origins; in dev, allow all
    origin: isProduction
      ? (process.env.CORS_ORIGINS || '').split(',').filter(Boolean)
      : true,
  },
};

function resolveEnvSafe(dir: string): string {
  try {
    const { resolve } = require('path');
    return resolve(process.cwd(), dir);
  } catch {
    return dir;
  }
}
