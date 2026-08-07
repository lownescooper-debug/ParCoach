// Par Coach Backend — Video Library Routes

import { FastifyInstance } from 'fastify';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, queryAll } from '../lib/teamDb.js';
import { NotFoundError } from '../lib/errors.js';

interface VideoRow {
  id: string; title: string; description: string;
  category: string; subcategory: string | null;
  url: string; thumbnail_url: string | null;
  duration_sec: number | null; difficulty: string | null;
  is_premium: number; tags: string | null;
  sort_order: number; created_at: string;
}

const CATEGORIES = [
  { category: 'driving', label: 'Driving', count: 0, icon: '🏌️' },
  { category: 'fairway_woods', label: 'Fairway Woods', count: 0, icon: '🏌️' },
  { category: 'hybrids', label: 'Hybrids', count: 0, icon: '🏌️' },
  { category: 'long_irons', label: 'Long Irons', count: 0, icon: '🏌️' },
  { category: 'short_irons', label: 'Short Irons', count: 0, icon: '🎯' },
  { category: 'chipping', label: 'Chipping', count: 0, icon: '⛳' },
  { category: 'pitching', label: 'Pitching', count: 0, icon: '⛳' },
  { category: 'bunker', label: 'Bunker', count: 0, icon: '🏖️' },
  { category: 'putting', label: 'Putting', count: 0, icon: '🕳️' },
  { category: 'course_strategy', label: 'Course Strategy', count: 0, icon: '🧠' },
  { category: 'mental_game', label: 'Mental Game', count: 0, icon: '🧘' },
  { category: 'pre_shot_routine', label: 'Pre-Shot Routine', count: 0, icon: '🔄' },
  { category: 'fitness_flexibility', label: 'Fitness & Flexibility', count: 0, icon: '💪' },
  { category: 'rules_etiquette', label: 'Rules & Etiquette', count: 0, icon: '📋' },
];

export function registerLibraryRoutes(app: FastifyInstance): void {
  // GET /api/library/videos
  app.get('/api/library/videos', { preHandler: [authMiddleware] }, async (request, reply) => {
    const query = request.query as {
      category?: string; difficulty?: string; search?: string;
      limit?: string; offset?: string;
    };

    let sql = 'SELECT * FROM video_library WHERE 1=1';
    const params: string[] = [];

    if (query.category) {
      sql += ` AND category = '${query.category}'`;
    }
    if (query.difficulty && query.difficulty !== 'all') {
      sql += ` AND difficulty = '${query.difficulty}'`;
    }
    if (query.search) {
      sql += ` AND (title LIKE '%${query.search}%' OR description LIKE '%${query.search}%')`;
    }

    // Count total
    const countResult = queryOne<{ count: number }>(sql.replace('SELECT *', 'SELECT COUNT(*) as count'));
    const total = countResult?.count ?? 0;

    const limit = Math.min(parseInt(query.limit || '20', 10), 50);
    const offset = parseInt(query.offset || '0', 10);
    sql += ` ORDER BY sort_order, created_at DESC LIMIT ${limit} OFFSET ${offset}`;

    const videos = queryAll<VideoRow>(sql);
    const user = request.user!;

    reply.send({
      videos: videos.map(v => parseVideo(v, user.userId)),
      total,
    });
  });

  // GET /api/library/videos/:id
  app.get('/api/library/videos/:id', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const video = queryOne<VideoRow>(`SELECT * FROM video_library WHERE id = '${id}'`);
    if (!video) throw new NotFoundError('Video');
    reply.send(parseVideo(video, request.user!.userId));
  });

  // GET /api/library/categories
  app.get('/api/library/categories', { preHandler: [authMiddleware] }, async (request, reply) => {
    const categories = CATEGORIES.map(c => {
      const result = queryOne<{ count: number }>(
        `SELECT COUNT(*) as count FROM video_library WHERE category = '${c.category}'`
      );
      return { ...c, count: result?.count ?? 0 };
    });
    reply.send(categories);
  });
}

function parseVideo(v: VideoRow, userId: string) {
  // Check if user is premium for premium content
  const user = queryOne<{ is_premium: number }>(`SELECT is_premium FROM users WHERE id = '${userId}'`);
  const isPremiumUser = user?.is_premium === 1;

  return {
    id: v.id, title: v.title, description: v.description,
    category: v.category, subcategory: v.subcategory,
    url: (v.is_premium && !isPremiumUser) ? '' : v.url,
    thumbnail_url: v.thumbnail_url,
    duration_sec: v.duration_sec,
    difficulty: v.difficulty,
    is_premium: v.is_premium === 1,
    tags: safeParse(v.tags, []),
  };
}

function safeParse(value: string | null, fallback: unknown) {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}