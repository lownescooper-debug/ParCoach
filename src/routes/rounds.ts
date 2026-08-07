// Par Coach Backend — Round/Score Entry Routes

import { FastifyInstance } from 'fastify';
import { v4 as uuid } from 'uuid';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, execute, queryAll } from '../lib/teamDb.js';
import { ValidationError, NotFoundError } from '../lib/errors.js';

interface RoundRow {
  id: string;
  user_id: string;
  course_name: string;
  date: string;
  holes: string | null;
  total_score: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface HoleData {
  hole: number;
  par: number;
  score: number;
  putts?: number;
  fairway_hit?: boolean;
  gir?: boolean;
}

function parseRound(row: RoundRow) {
  const holes: HoleData[] = safeParseJson(row.holes, []);
  const totalScore =
    row.total_score ??
    (holes.length > 0 ? holes.reduce((sum, h) => sum + (h.score || 0), 0) : null);

  return {
    id: row.id,
    user_id: row.user_id,
    course_name: row.course_name,
    date: row.date,
    holes,
    total_score: totalScore,
    notes: row.notes,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

function computeTotalScore(holes: HoleData[]): number {
  return holes.reduce((sum, h) => sum + (h.score || 0), 0);
}

function safeParseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function registerRoundRoutes(app: FastifyInstance): void {
  // POST /api/rounds — create a new round
  app.post(
    '/api/rounds',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const userId = request.user!.userId;
      const body = request.body as {
        course_name?: string;
        date?: string;
        holes?: HoleData[];
        notes?: string;
      };

      if (!body.course_name) {
        throw new ValidationError('course_name is required');
      }
      if (!body.date) {
        throw new ValidationError('date is required');
      }

      const id = uuid();
      const holesJson = body.holes?.length
        ? JSON.stringify(body.holes)
        : null;
      const totalScore = body.holes?.length
        ? computeTotalScore(body.holes)
        : body.holes !== undefined ? 0 : null;

      execute(
        `INSERT INTO rounds (id, user_id, course_name, date, holes, total_score, notes)
         VALUES ('${id}', '${userId}',
           '${(body.course_name || '').replace(/'/g, "''")}',
           '${body.date}',
           ${holesJson ? `'${holesJson.replace(/'/g, "''")}'` : 'NULL'},
           ${totalScore !== null ? totalScore : 'NULL'},
           ${body.notes ? `'${body.notes.replace(/'/g, "''")}'` : 'NULL'})`
      );

      const round = queryOne<RoundRow>(`SELECT * FROM rounds WHERE id = '${id}'`);
      reply.status(201).send(parseRound(round!));
    }
  );

  // GET /api/rounds — list user's rounds with pagination
  app.get(
    '/api/rounds',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const userId = request.user!.userId;
      const query = request.query as { limit?: string; offset?: string };
      const limit = Math.min(parseInt(query.limit || '20', 10), 100);
      const offset = parseInt(query.offset || '0', 10);

      const rounds = queryAll<RoundRow>(
        `SELECT * FROM rounds WHERE user_id = '${userId}'
         ORDER BY date DESC, created_at DESC
         LIMIT ${limit} OFFSET ${offset}`
      );

      const total = queryOne<{ count: number }>(
        `SELECT COUNT(*) as count FROM rounds WHERE user_id = '${userId}'`
      );

      reply.send({
        rounds: rounds.map(parseRound),
        total: total?.count ?? 0,
        limit,
        offset,
      });
    }
  );

  // GET /api/rounds/:id — single round detail
  app.get(
    '/api/rounds/:id',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const round = queryOne<RoundRow>(
        `SELECT * FROM rounds WHERE id = '${id}'`
      );
      if (!round || round.user_id !== request.user!.userId) {
        throw new NotFoundError('Round');
      }
      reply.send(parseRound(round));
    }
  );

  // PUT /api/rounds/:id — edit a round
  app.put(
    '/api/rounds/:id',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const userId = request.user!.userId;
      const body = request.body as {
        course_name?: string;
        date?: string;
        holes?: HoleData[];
        notes?: string;
      };

      const existing = queryOne<RoundRow>(
        `SELECT * FROM rounds WHERE id = '${id}'`
      );
      if (!existing || existing.user_id !== userId) {
        throw new NotFoundError('Round');
      }

      const updates: string[] = [];

      if (body.course_name !== undefined) {
        updates.push(
          `course_name = '${body.course_name.replace(/'/g, "''")}'`
        );
      }
      if (body.date !== undefined) {
        updates.push(`date = '${body.date}'`);
      }
      if (body.holes !== undefined) {
        const holesJson = body.holes.length
          ? JSON.stringify(body.holes)
          : null;
        updates.push(
          holesJson
            ? `holes = '${holesJson.replace(/'/g, "''")}'`
            : 'holes = NULL'
        );
        updates.push(
          `total_score = ${body.holes.length ? computeTotalScore(body.holes) : 'NULL'}`
        );
      }
      if (body.notes !== undefined) {
        updates.push(
          body.notes
            ? `notes = '${body.notes.replace(/'/g, "''")}'`
            : 'notes = NULL'
        );
      }

      updates.push(`updated_at = datetime('now')`);

      if (updates.length > 1) {
        execute(
          `UPDATE rounds SET ${updates.join(', ')} WHERE id = '${id}'`
        );
      }

      const updated = queryOne<RoundRow>(
        `SELECT * FROM rounds WHERE id = '${id}'`
      );
      reply.send(parseRound(updated!));
    }
  );

  // DELETE /api/rounds/:id — delete a round
  app.delete(
    '/api/rounds/:id',
    { preHandler: [authMiddleware] },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      const userId = request.user!.userId;

      const existing = queryOne<RoundRow>(
        `SELECT * FROM rounds WHERE id = '${id}'`
      );
      if (!existing || existing.user_id !== userId) {
        throw new NotFoundError('Round');
      }

      execute(`DELETE FROM rounds WHERE id = '${id}'`);
      reply.status(204).send();
    }
  );
}
