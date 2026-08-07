// Par Coach Backend — Auth Routes

import { FastifyInstance } from 'fastify';
import bcrypt from 'bcryptjs';
import { v4 as uuid } from 'uuid';
import { config } from '../config.js';
import { queryOne, execute, queryAll } from '../lib/teamDb.js';
import { generateTokens, verifyRefreshToken, authMiddleware } from './middleware.js';
import { ConflictError, UnauthorizedError, ValidationError } from '../lib/errors.js';

// Inline streak computation to avoid circular import
function getStreakStats(userId: string): { current_streak: number; longest_streak: number } {
  const allDates = queryAll<{ check_in_date: string }>(
    `SELECT check_in_date FROM streaks WHERE user_id = '${userId}' ORDER BY check_in_date DESC`
  );
  const dates = allDates.map((d) => d.check_in_date);
  if (dates.length === 0) return { current_streak: 0, longest_streak: 0 };

  const sorted = [...dates].sort((a, b) => b.localeCompare(a));
  const today = new Date().toISOString().split('T')[0];

  let current = 0;
  let expectedDate = today;
  for (const d of sorted) {
    if (d === expectedDate) {
      current++;
      const prev = new Date(expectedDate);
      prev.setDate(prev.getDate() - 1);
      expectedDate = prev.toISOString().split('T')[0];
    } else if (d < expectedDate) break;
  }

  let longest = 0, run = 1;
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0) run = 1;
    else {
      const curr = new Date(sorted[i]);
      const prev = new Date(sorted[i - 1]);
      if (Math.round((prev.getTime() - curr.getTime()) / 86400000) === 1) run++;
      else run = 1;
    }
    if (run > longest) longest = run;
  }
  return { current_streak: current, longest_streak: longest };
}

interface UserRow {
  id: string;
  email: string;
  password_hash: string;
  name: string;
  handicap: number | null;
  home_course: string | null;
  is_premium: number;
  onboarding_complete: number;
  created_at: string;
}

export function registerAuthRoutes(app: FastifyInstance): void {
  // POST /api/auth/register
  app.post('/api/auth/register', async (request, reply) => {
    const { email, password, name, handicap } = request.body as {
      email?: string;
      password?: string;
      name?: string;
      handicap?: number;
    };

    // Validate
    if (!email || !password || !name) {
      throw new ValidationError('email, password, and name are required');
    }
    if (password.length < 8) {
      throw new ValidationError('Password must be at least 8 characters');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new ValidationError('Invalid email format');
    }

    // Check if email already exists
    const existingCheck = queryOne<UserRow>(
      `SELECT id FROM users WHERE email = '${email.replace(/'/g, "''")}'`
    );
    if (existingCheck) {
      throw new ConflictError('Email already registered');
    }

    const id = uuid();
    const passwordHash = bcrypt.hashSync(password, 10);

    execute(
      `INSERT INTO users (id, email, password_hash, name, handicap) VALUES ('${id}', '${email.replace(/'/g, "''")}', '${passwordHash}', '${name.replace(/'/g, "''")}', ${handicap ?? 'NULL'})`
    );

    const tokens = generateTokens({ userId: id, email });

    reply.status(201).send({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: config.jwt.accessExpiresIn,
      user: {
        id,
        email,
        name,
        handicap: handicap ?? null,
        home_course: null,
        is_premium: false,
        onboarding_complete: false,
        created_at: new Date().toISOString(),
      },
    });
  });

  // POST /api/auth/login
  app.post('/api/auth/login', async (request, reply) => {
    const { email, password } = request.body as { email?: string; password?: string };

    if (!email || !password) {
      throw new ValidationError('email and password are required');
    }

    const user = queryOne<UserRow>(
      `SELECT * FROM users WHERE email = '${email.replace(/'/g, "''")}'`
    );

    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const tokens = generateTokens({ userId: user.id, email: user.email });

    reply.send({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: config.jwt.accessExpiresIn,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        handicap: user.handicap,
        home_course: user.home_course,
        is_premium: user.is_premium === 1,
        onboarding_complete: user.onboarding_complete === 1,
        created_at: user.created_at,
      },
    });
  });

  // POST /api/auth/refresh
  app.post('/api/auth/refresh', async (request, reply) => {
    const { refreshToken } = request.body as { refreshToken?: string };

    if (!refreshToken) {
      throw new ValidationError('refreshToken is required');
    }

    const payload = verifyRefreshToken(refreshToken);
    const tokens = generateTokens({ userId: payload.userId, email: payload.email });

    reply.send({
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiresIn: config.jwt.accessExpiresIn,
    });
  });

  // GET /api/users/me
  app.get('/api/users/me', { preHandler: [authMiddleware] }, async (request, reply) => {
    const user = queryOne<UserRow>(`SELECT * FROM users WHERE id = '${request.user!.userId}'`);
    if (!user) throw new UnauthorizedError('User not found');

    const streaks = getStreakStats(user.id);

    reply.send({
      id: user.id,
      email: user.email,
      name: user.name,
      handicap: user.handicap,
      home_course: user.home_course,
      is_premium: user.is_premium === 1,
      onboarding_complete: user.onboarding_complete === 1,
      current_streak: streaks.current_streak,
      longest_streak: streaks.longest_streak,
      created_at: user.created_at,
    });
  });

  // PUT /api/users/me
  app.put('/api/users/me', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { name, handicap, home_course } = request.body as {
      name?: string;
      handicap?: number;
      home_course?: string;
    };
    const userId = request.user!.userId;
    const updates: string[] = [];

    if (name !== undefined) updates.push(`name = '${name.replace(/'/g, "''")}'`);
    if (handicap !== undefined) updates.push(`handicap = ${handicap}`);
    if (home_course !== undefined) updates.push(`home_course = '${home_course.replace(/'/g, "''")}'`);
    updates.push(`updated_at = datetime('now')`);

    if (updates.length > 1) {
      execute(`UPDATE users SET ${updates.join(', ')} WHERE id = '${userId}'`);
    }

    const user = queryOne<UserRow>(`SELECT * FROM users WHERE id = '${userId}'`);
    reply.send({
      id: user!.id,
      email: user!.email,
      name: user!.name,
      handicap: user!.handicap,
      home_course: user!.home_course,
      is_premium: user!.is_premium === 1,
      onboarding_complete: user!.onboarding_complete === 1,
      created_at: user!.created_at,
    });
  });

  // GET /api/users/me/subscription
  app.get('/api/users/me/subscription', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;

    const user = queryOne<UserRow>(`SELECT * FROM users WHERE id = '${userId}'`);
    if (!user) throw new UnauthorizedError('User not found');

    const sub = queryOne<{
      id: string; plan: string; status: string;
      current_period_start: string; current_period_end: string;
      stripe_subscription_id: string | null;
      created_at: string; updated_at: string;
    }>(`SELECT * FROM subscriptions WHERE user_id = '${userId}'`);

    reply.send({
      is_premium: user.is_premium === 1,
      subscription: sub ? {
        id: sub.id,
        plan: sub.plan,
        status: sub.status,
        current_period_start: sub.current_period_start,
        current_period_end: sub.current_period_end,
        stripe_subscription_id: sub.stripe_subscription_id,
        created_at: sub.created_at,
        updated_at: sub.updated_at,
      } : null,
    });
  });
}