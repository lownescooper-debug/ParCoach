// Par Coach Backend — Course Management Tips Routes

import { FastifyInstance } from 'fastify';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, queryAll } from '../lib/teamDb.js';
import { NotFoundError } from '../lib/errors.js';

interface TipRow {
  id: string; title: string; content: string;
  summary: string | null; category: string;
  difficulty: string | null; tags: string | null;
  sort_order: number; created_at: string;
}

export function registerTipsRoutes(app: FastifyInstance): void {
  // GET /api/tips
  app.get('/api/tips', { preHandler: [authMiddleware] }, async (request, reply) => {
    const query = request.query as {
      category?: string; difficulty?: string;
      limit?: string; offset?: string;
    };

    let sql = 'SELECT id, title, summary, category, difficulty FROM course_management_tips WHERE 1=1';
    if (query.category) {
      sql += ` AND category = '${query.category}'`;
    }
    if (query.difficulty && query.difficulty !== 'all') {
      sql += ` AND difficulty = '${query.difficulty}'`;
    }

    const countResult = queryOne<{ count: number }>(
      sql.replace('SELECT id, title, summary, category, difficulty', 'SELECT COUNT(*) as count')
    );
    const total = countResult?.count ?? 0;

    const limit = Math.min(parseInt(query.limit || '20', 10), 50);
    const offset = parseInt(query.offset || '0', 10);
    sql += ` ORDER BY sort_order, created_at DESC LIMIT ${limit} OFFSET ${offset}`;

    const tips = queryAll<TipRow>(sql);
    reply.send({
      tips: tips.map(t => ({
        id: t.id, title: t.title, summary: t.summary,
        category: t.category, difficulty: t.difficulty,
      })),
      total,
    });
  });

  // GET /api/tips/daily
  app.get('/api/tips/daily', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const tips = queryAll<TipRow>('SELECT * FROM course_management_tips ORDER BY sort_order');

    if (tips.length === 0) throw new NotFoundError('No tips available');

    // Deterministic selection based on user_id + today's date
    const today = new Date().toISOString().split('T')[0];
    const seed = (userId + today).split('').reduce((a, c) => a + c.charCodeAt(0), 0);
    const tip = tips[seed % tips.length];

    reply.send(parseTipDetail(tip));
  });

  // GET /api/tips/:id
  app.get('/api/tips/:id', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const tip = queryOne<TipRow>(`SELECT * FROM course_management_tips WHERE id = '${id}'`);
    if (!tip) throw new NotFoundError('Tip');
    reply.send(parseTipDetail(tip));
  });
}

function parseTipDetail(t: TipRow) {
  return {
    id: t.id, title: t.title, content: t.content,
    summary: t.summary, category: t.category,
    difficulty: t.difficulty,
    tags: safeParse(t.tags, []),
  };
}

function safeParse(value: string | null, fallback: unknown) {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}