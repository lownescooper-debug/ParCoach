// Par Coach Backend — Goals Routes

import { FastifyInstance } from 'fastify';
import { v4 as uuid } from 'uuid';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, execute, queryAll } from '../lib/teamDb.js';
import { ValidationError, NotFoundError } from '../lib/errors.js';

interface GoalRow {
  id: string; user_id: string; title: string;
  description: string | null; category: string;
  start_value: number | null; target_value: number;
  current_value: number | null; unit: string | null;
  deadline: string | null; status: string;
  created_at: string; updated_at: string;
}

const VALID_CATEGORIES = ['scoring', 'driving', 'irons', 'short_game', 'putting', 'course_mgmt', 'mental_game', 'general'];

export function registerGoalsRoutes(app: FastifyInstance): void {
  // GET /api/goals
  app.get('/api/goals', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const query = request.query as { status?: string };

    let sql = `SELECT * FROM user_goals WHERE user_id = '${userId}'`;
    if (query.status && ['active', 'completed', 'abandoned'].includes(query.status)) {
      sql += ` AND status = '${query.status}'`;
    }
    sql += ' ORDER BY created_at DESC';

    const goals = queryAll<GoalRow>(sql);
    reply.send({
      goals: goals.map(g => parseGoal(g)),
    });
  });

  // POST /api/goals
  app.post('/api/goals', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const body = request.body as {
      title?: string; description?: string; category?: string;
      start_value?: number; target_value?: number;
      current_value?: number; unit?: string; deadline?: string;
    };

    if (!body.title || !body.target_value) {
      throw new ValidationError('title and target_value are required');
    }
    if (body.category && !VALID_CATEGORIES.includes(body.category)) {
      throw new ValidationError(`Invalid category. Must be one of: ${VALID_CATEGORIES.join(', ')}`);
    }

    const id = uuid();
    const category = body.category || 'general';

    execute(`INSERT INTO user_goals (id, user_id, title, description, category, start_value, target_value, current_value, unit, deadline)
      VALUES ('${id}', '${userId}',
        '${body.title.replace(/'/g, "''")}',
        ${body.description ? `'${body.description.replace(/'/g, "''")}'` : 'NULL'},
        '${category}',
        ${body.start_value ?? 'NULL'},
        ${body.target_value},
        ${body.current_value ?? 'NULL'},
        ${body.unit ? `'${body.unit}'` : 'NULL'},
        ${body.deadline ? `'${body.deadline}'` : 'NULL'})`);

    const goal = queryOne<GoalRow>(`SELECT * FROM user_goals WHERE id = '${id}'`);
    reply.status(201).send(parseGoal(goal!));
  });

  // PUT /api/goals/:id
  app.put('/api/goals/:id', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const body = request.body as {
      current_value?: number; status?: string;
      title?: string; description?: string; target_value?: number;
    };

    const goal = queryOne<GoalRow>(`SELECT * FROM user_goals WHERE id = '${id}'`);
    if (!goal || goal.user_id !== request.user!.userId) {
      throw new NotFoundError('Goal');
    }

    const updates: string[] = [];
    if (body.current_value !== undefined) updates.push(`current_value = ${body.current_value}`);
    if (body.status) {
      if (!['active', 'completed', 'abandoned'].includes(body.status)) {
        throw new ValidationError('Invalid status');
      }
      updates.push(`status = '${body.status}'`);
    }
    if (body.title !== undefined) updates.push(`title = '${body.title.replace(/'/g, "''")}'`);
    if (body.description !== undefined) updates.push(`description = '${body.description.replace(/'/g, "''")}'`);
    if (body.target_value !== undefined) updates.push(`target_value = ${body.target_value}`);
    updates.push(`updated_at = datetime('now')`);

    if (updates.length > 1) {
      execute(`UPDATE user_goals SET ${updates.join(', ')} WHERE id = '${id}'`);
    }

    const updated = queryOne<GoalRow>(`SELECT * FROM user_goals WHERE id = '${id}'`);
    reply.send(parseGoal(updated!));
  });
}

function parseGoal(g: GoalRow) {
  return {
    id: g.id, user_id: g.user_id, title: g.title,
    description: g.description, category: g.category,
    start_value: g.start_value, target_value: g.target_value,
    current_value: g.current_value, unit: g.unit,
    deadline: g.deadline, status: g.status,
    created_at: g.created_at, updated_at: g.updated_at,
  };
}