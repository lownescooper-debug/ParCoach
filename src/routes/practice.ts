// Par Coach Backend — Practice Session Routes

import { FastifyInstance } from 'fastify';
import { v4 as uuid } from 'uuid';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, execute, queryAll } from '../lib/teamDb.js';
import { ValidationError, NotFoundError } from '../lib/errors.js';

interface SessionRow {
  id: string; user_id: string; plan_day_id: string | null;
  date: string; start_time: string | null; end_time: string | null;
  duration_min: number | null; notes: string | null;
  energy_level: number | null; enjoyment_level: number | null;
  completed: number; created_at: string;
}

interface DrillResultRow {
  id: string; session_id: string; drill_id: string;
  metric_actual: number | null; metric_target: number | null;
  rating: number | null; notes: string | null; created_at: string;
}

interface DrillRow {
  id: string; name: string; description: string; category: string;
  duration_min: number; reps: number | null;
  metric_type: string | null; metric_target: number | null;
}

export function registerPracticeRoutes(app: FastifyInstance): void {
  // POST /api/practice/sessions
  app.post('/api/practice/sessions', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const body = request.body as {
      plan_day_id?: string; date?: string;
      start_time?: string; notes?: string;
    };

    if (!body.plan_day_id || !body.date) {
      throw new ValidationError('plan_day_id and date are required');
    }

    const id = uuid();
    execute(`INSERT INTO practice_sessions (id, user_id, plan_day_id, date, start_time, notes)
      VALUES ('${id}', '${userId}', '${body.plan_day_id}', '${body.date}',
        ${body.start_time ? `'${body.start_time}'` : 'NULL'},
        ${body.notes ? `'${body.notes.replace(/'/g, "''")}'` : 'NULL'})`);

    const session = queryOne<SessionRow>(`SELECT * FROM practice_sessions WHERE id = '${id}'`);
    reply.status(201).send(parseSession(session!));
  });

  // GET /api/practice/sessions/:id
  app.get('/api/practice/sessions/:id', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const session = queryOne<SessionRow>(`SELECT * FROM practice_sessions WHERE id = '${id}'`);
    if (!session || session.user_id !== request.user!.userId) {
      throw new NotFoundError('Practice session');
    }
    reply.send(buildSessionWithDrills(session));
  });

  // PUT /api/practice/sessions/:id
  app.put('/api/practice/sessions/:id', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as Record<string, unknown>;
    const session = queryOne<SessionRow>(`SELECT * FROM practice_sessions WHERE id = '${id}'`);
    if (!session || session.user_id !== request.user!.userId) {
      throw new NotFoundError('Practice session');
    }

    const updates: string[] = [];
    if (body.completed !== undefined) updates.push(`completed = ${body.completed ? 1 : 0}`);
    if (body.end_time !== undefined) updates.push(`end_time = '${body.end_time}'`);
    if (body.duration_min !== undefined) updates.push(`duration_min = ${body.duration_min}`);
    if (body.notes !== undefined) updates.push(`notes = '${String(body.notes).replace(/'/g, "''")}'`);
    if (body.energy_level !== undefined) updates.push(`energy_level = ${body.energy_level}`);
    if (body.enjoyment_level !== undefined) updates.push(`enjoyment_level = ${body.enjoyment_level}`);

    if (updates.length > 0) {
      execute(`UPDATE practice_sessions SET ${updates.join(', ')} WHERE id = '${id}'`);
    }

    const updated = queryOne<SessionRow>(`SELECT * FROM practice_sessions WHERE id = '${id}'`);
    reply.send(parseSession(updated!));
  });

  // POST /api/practice/sessions/:id/drills
  app.post('/api/practice/sessions/:id/drills', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as {
      drill_id?: string; metric_actual?: number;
      metric_target?: number; rating?: number; notes?: string;
    };

    const session = queryOne<SessionRow>(`SELECT * FROM practice_sessions WHERE id = '${id}'`);
    if (!session || session.user_id !== request.user!.userId) {
      throw new NotFoundError('Practice session');
    }
    if (!body.drill_id || body.metric_actual === undefined) {
      throw new ValidationError('drill_id and metric_actual are required');
    }

    const resultId = uuid();
    execute(`INSERT INTO drill_results (id, session_id, drill_id, metric_actual, metric_target, rating, notes)
      VALUES ('${resultId}', '${id}', '${body.drill_id}', ${body.metric_actual},
        ${body.metric_target !== undefined ? body.metric_target : 'NULL'},
        ${body.rating ?? 'NULL'},
        ${body.notes ? `'${body.notes.replace(/'/g, "''")}'` : 'NULL'})`);

    // Also mark the session active if it wasn't
    if (!session.completed) {
      execute(`UPDATE practice_sessions SET completed = 1, end_time = datetime('now') WHERE id = '${id}'`);
    }

    const result = queryOne<DrillResultRow>(`SELECT * FROM drill_results WHERE id = '${resultId}'`);

    // Get drill name for denormalized response
    const drill = queryOne<DrillRow>(`SELECT name FROM drills WHERE id = '${body.drill_id}'`);

    reply.status(201).send({
      id: result!.id,
      session_id: result!.session_id,
      drill_id: result!.drill_id,
      drill_name: drill?.name ?? 'Unknown Drill',
      metric_actual: result!.metric_actual,
      metric_target: result!.metric_target,
      rating: result!.rating,
      notes: result!.notes,
      created_at: result!.created_at,
    });
  });
}

function buildSessionWithDrills(session: SessionRow) {
  const results = queryAll<DrillResultRow>(
    `SELECT dr.*, d.name as drill_name FROM drill_results dr
     LEFT JOIN drills d ON dr.drill_id = d.id
     WHERE dr.session_id = '${session.id}'`
  );
  return {
    ...parseSession(session),
    drills: results.map(r => ({
      id: r.id, session_id: r.session_id, drill_id: r.drill_id,
      drill_name: (r as any).drill_name ?? 'Unknown Drill',
      metric_actual: r.metric_actual, metric_target: r.metric_target,
      rating: r.rating, notes: r.notes, created_at: r.created_at,
    })),
  };
}

function parseSession(row: SessionRow) {
  return {
    id: row.id, user_id: row.user_id, plan_day_id: row.plan_day_id,
    date: row.date, start_time: row.start_time, end_time: row.end_time,
    duration_min: row.duration_min, notes: row.notes,
    energy_level: row.energy_level, enjoyment_level: row.enjoyment_level,
    completed: row.completed === 1, created_at: row.created_at,
  };
}