// Par Coach Backend — Streak Tracking & Check-ins

import { FastifyInstance } from 'fastify';
import { v4 as uuid } from 'uuid';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, execute, queryAll } from '../lib/teamDb.js';
import { ValidationError } from '../lib/errors.js';

interface StreakRow {
  id: string;
  user_id: string;
  check_in_date: string;
  created_at: string;
}

function todayStr(): string {
  return new Date().toISOString().split('T')[0];
}

function computeStreaks(dates: string[]): { current: number; longest: number } {
  if (dates.length === 0) return { current: 0, longest: 0 };

  // Sort descending (newest first)
  const sorted = [...dates].sort((a, b) => b.localeCompare(a));
  const today = todayStr();

  // Compute current streak (starting from today, going backwards)
  let current = 0;
  let expectedDate = today;
  for (const d of sorted) {
    if (d === expectedDate) {
      current++;
      // Move expected back one day
      const prev = new Date(expectedDate);
      prev.setDate(prev.getDate() - 1);
      expectedDate = prev.toISOString().split('T')[0];
    } else if (d < expectedDate) {
      // Gap — streak broken
      break;
    }
    // If d > expectedDate (future), skip
  }

  // Compute longest streak (across all dates)
  let longest = 0;
  let run = 1;
  for (let i = 0; i < sorted.length; i++) {
    if (i === 0) {
      run = 1;
    } else {
      const curr = new Date(sorted[i]);
      const prev = new Date(sorted[i - 1]);
      const diffDays = (prev.getTime() - curr.getTime()) / (1000 * 3600 * 24);
      if (Math.round(diffDays) === 1) {
        run++;
      } else {
        run = 1;
      }
    }
    if (run > longest) longest = run;
  }

  return { current, longest };
}

export function registerStreakRoutes(app: FastifyInstance): void {
  // POST /api/streaks/check-in
  app.post(
    '/api/streaks/check-in',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const userId = request.user!.userId;
      const checkInDate = todayStr();

      // Idempotent: check if already checked in today
      const existing = queryOne<StreakRow>(
        `SELECT id FROM streaks WHERE user_id = '${userId}' AND check_in_date = '${checkInDate}'`
      );

      if (!existing) {
        const id = uuid();
        execute(
          `INSERT OR IGNORE INTO streaks (id, user_id, check_in_date)
           VALUES ('${id}', '${userId}', '${checkInDate}')`
        );
      }

      // Compute streak stats
      const allDates = queryAll<{ check_in_date: string }>(
        `SELECT check_in_date FROM streaks WHERE user_id = '${userId}' ORDER BY check_in_date DESC`
      );
      const dates = allDates.map((d) => d.check_in_date);
      const { current, longest } = computeStreaks(dates);

      // Get 30-day history
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const since = thirtyDaysAgo.toISOString().split('T')[0];
      const recentDates = queryAll<{ check_in_date: string }>(
        `SELECT check_in_date FROM streaks
         WHERE user_id = '${userId}' AND check_in_date >= '${since}'
         ORDER BY check_in_date DESC`
      );

      reply.send({
        checked_in: true,
        check_in_date: checkInDate,
        current_streak: current,
        longest_streak: longest,
        total_check_ins: dates.length,
        recent_check_ins: recentDates.map((d) => d.check_in_date),
      });
    }
  );

  // GET /api/streaks/current
  app.get(
    '/api/streaks/current',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const userId = request.user!.userId;

      const allDates = queryAll<{ check_in_date: string }>(
        `SELECT check_in_date FROM streaks WHERE user_id = '${userId}' ORDER BY check_in_date DESC`
      );
      const dates = allDates.map((d) => d.check_in_date);
      const { current, longest } = computeStreaks(dates);

      // 30-day history
      const thirtyDaysAgo = new Date();
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
      const since = thirtyDaysAgo.toISOString().split('T')[0];
      const recentDates = queryAll<{ check_in_date: string }>(
        `SELECT check_in_date FROM streaks
         WHERE user_id = '${userId}' AND check_in_date >= '${since}'
         ORDER BY check_in_date DESC`
      );

      // Did user check in today?
      const checkedInToday = dates.length > 0 && dates[0] === todayStr();

      reply.send({
        checked_in_today: checkedInToday,
        current_streak: current,
        longest_streak: longest,
        total_check_ins: dates.length,
        recent_check_ins: recentDates.map((d) => d.check_in_date),
      });
    }
  );
}

// Helper to get streak stats for user profile
export function getStreakStats(userId: string): { current_streak: number; longest_streak: number } {
  const allDates = queryAll<{ check_in_date: string }>(
    `SELECT check_in_date FROM streaks WHERE user_id = '${userId}' ORDER BY check_in_date DESC`
  );
  const dates = allDates.map((d) => d.check_in_date);
  return computeStreaks(dates) as unknown as { current_streak: number; longest_streak: number };
}
