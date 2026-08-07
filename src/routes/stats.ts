// Par Coach Backend — Stats Routes

import { FastifyInstance } from 'fastify';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, queryAll } from '../lib/teamDb.js';
import { NotFoundError } from '../lib/errors.js';

interface StatsRow {
  id: string; user_id: string; week_start_date: string;
  sessions_completed: number; total_practice_min: number;
  drills_completed: number; drills_attempted: number;
  avg_rating: number | null; category_stats: string | null;
  created_at: string;
}

interface SessionRow {
  id: string; duration_min: number | null;
  completed: number; date: string;
}

interface DrillResultRow {
  rating: number | null; category: string;
}

export function registerStatsRoutes(app: FastifyInstance): void {
  // GET /api/stats/current
  app.get('/api/stats/current', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;

    // Get current week's stats
    const weekStart = getMonday(new Date());
    let stats = queryOne<StatsRow>(
      `SELECT * FROM user_stats WHERE user_id = '${userId}' AND week_start_date = '${weekStart}'`
    );

    // If no stored stats, compute from raw data
    if (!stats) {
      stats = computeWeekStats(userId, weekStart);
    }

    reply.send(parseStats(stats));
  });

  // GET /api/stats/history
  app.get('/api/stats/history', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const stats = queryAll<StatsRow>(
      `SELECT * FROM user_stats WHERE user_id = '${userId}' ORDER BY week_start_date DESC LIMIT 12`
    );

    // If we have fewer than 12 weeks, compute from raw data
    if (stats.length < 4) {
      // Compute from practice_sessions grouped by week
      const sessions = queryAll<SessionRow>(
        `SELECT date, duration_min, completed FROM practice_sessions WHERE user_id = '${userId}' ORDER BY date DESC LIMIT 200`
      );

      // Group by ISO week
      const weeklyMap = new Map<string, { sessions: number; minutes: number; drills: number }>();
      for (const s of sessions) {
        // Get Monday of that week
        const d = new Date(s.date);
        const monday = getMonday(d);
        const key = monday;
        const entry = weeklyMap.get(key) || { sessions: 0, minutes: 0, drills: 0 };
        entry.sessions += s.completed ? 1 : 0;
        entry.minutes += s.duration_min ?? 0;
        weeklyMap.set(key, entry);
      }

      const computedStats = Array.from(weeklyMap.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .slice(0, 12)
        .map(([week, data]) => ({
          week_start_date: week,
          sessions_completed: data.sessions,
          total_practice_min: data.minutes,
          drills_completed: data.drills,
        }));

      reply.send({ weekly_stats: computedStats });
      return;
    }

    reply.send({
      weekly_stats: stats.map(s => ({
        week_start_date: s.week_start_date,
        sessions_completed: s.sessions_completed,
        total_practice_min: s.total_practice_min,
        drills_completed: s.drills_completed,
        drills_attempted: s.drills_attempted,
        avg_rating: s.avg_rating,
        category_stats: safeParse(s.category_stats, {}),
      })),
    });
  });

  // GET /api/stats/weekly/:weekStart
  app.get('/api/stats/weekly/:weekStart', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { weekStart } = request.params as { weekStart: string };
    const userId = request.user!.userId;

    let stats = queryOne<StatsRow>(
      `SELECT * FROM user_stats WHERE user_id = '${userId}' AND week_start_date = '${weekStart}'`
    );
    if (!stats) {
      stats = computeWeekStats(userId, weekStart);
    }

    reply.send(parseStats(stats));
  });

  // GET /api/stats/progress
  app.get('/api/stats/progress', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;

    // Compute progress from sessions
    const sessions = queryAll<SessionRow>(
      `SELECT ps.date, ps.duration_min, ps.completed,
        d.category
       FROM practice_sessions ps
       LEFT JOIN plan_days pd ON ps.plan_day_id = pd.id
       LEFT JOIN drills d ON d.plan_day_id = pd.id
       WHERE ps.user_id = '${userId}'
       ORDER BY ps.date ASC LIMIT 500`
    );

    // Get handicap trend from assessments
    const assessments = queryAll<{ created_at: string; handicap: number }>(
      `SELECT created_at, handicap FROM assessments WHERE user_id = '${userId}' ORDER BY created_at ASC`
    );

    // Calculate weekly sessions
    const weeklySessions = new Map<string, { count: number; minutes: number }>();
    for (const s of sessions) {
      const week = getMonday(new Date(s.date));
      const entry = weeklySessions.get(week) || { count: 0, minutes: 0 };
      entry.count += 1;
      entry.minutes += s.duration_min ?? 0;
      weeklySessions.set(week, entry);
    }

    reply.send({
      handicap_trend: assessments.map(a => ({
        date: a.created_at.split('T')[0],
        value: a.handicap,
      })),
      weekly_sessions: Array.from(weeklySessions.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([week, data]) => ({
          week,
          count: data.count,
          minutes: data.minutes,
        })),
      category_trends: {},
    });
  });
}

function computeWeekStats(userId: string, weekStart: string): StatsRow {
  const weekEnd = new Date(new Date(weekStart).getTime() + 7 * 86400000).toISOString().split('T')[0];

  const sessions = queryAll<SessionRow>(
    `SELECT id, duration_min, completed FROM practice_sessions
     WHERE user_id = '${userId}' AND date >= '${weekStart}' AND date < '${weekEnd}'`
  );

  const completed = sessions.filter(s => s.completed);
  const drillResults = queryAll<DrillResultRow>(
    `SELECT dr.rating, d.category FROM drill_results dr
     JOIN practice_sessions ps ON dr.session_id = ps.id
     LEFT JOIN drills d ON dr.drill_id = d.id
     WHERE ps.user_id = '${userId}' AND ps.date >= '${weekStart}' AND ps.date < '${weekEnd}'`
  );

  const avgRating = drillResults.length > 0
    ? drillResults.reduce((sum, r) => sum + (r.rating ?? 0), 0) / drillResults.length
    : null;

  return {
    id: '',
    user_id: userId,
    week_start_date: weekStart,
    sessions_completed: completed.length,
    total_practice_min: sessions.reduce((sum, s) => sum + (s.duration_min ?? 0), 0),
    drills_completed: drillResults.length,
    drills_attempted: drillResults.length,
    avg_rating: avgRating,
    category_stats: null,
    created_at: new Date().toISOString(),
  };
}

function parseStats(s: StatsRow) {
  return {
    week_start_date: s.week_start_date,
    sessions_completed: s.sessions_completed,
    total_practice_min: s.total_practice_min,
    drills_completed: s.drills_completed,
    drills_attempted: s.drills_attempted,
    avg_rating: s.avg_rating,
    category_breakdown: safeParse(s.category_stats, {}),
  };
}

function getMonday(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return d.toISOString().split('T')[0];
}

function safeParse(value: string | null, fallback: unknown) {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}