// Par Coach Backend — Assessment Routes

import { FastifyInstance } from 'fastify';
import { v4 as uuid } from 'uuid';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, execute, queryAll } from '../lib/teamDb.js';
import { ValidationError, NotFoundError } from '../lib/errors.js';

interface AssessmentRow {
  id: string; user_id: string; handicap: number;
  driver_accuracy: number | null; iron_contact: number | null;
  chipping_prof: number | null; putting_prof: number | null;
  course_mgmt: number | null; mental_game: number | null;
  strengths: string | null; weaknesses: string | null;
  goals: string | null; days_available: string | null;
  practice_minutes: number; created_at: string;
}

export function registerAssessmentRoutes(app: FastifyInstance): void {
  // POST /api/assessments
  app.post('/api/assessments', { preHandler: [authMiddleware] }, async (request, reply) => {
    const body = request.body as Record<string, unknown>;
    const userId = request.user!.userId;

    const required = ['handicap'];
    for (const field of required) {
      if (body[field] === undefined || body[field] === null) {
        throw new ValidationError(`${field} is required`);
      }
    }

    const id = uuid();
    const sql = `INSERT INTO assessments (
      id, user_id, handicap, driver_accuracy, iron_contact,
      chipping_prof, putting_prof, course_mgmt, mental_game,
      strengths, weaknesses, goals, days_available, practice_minutes
    ) VALUES (
      '${id}', '${userId}',
      ${(body.handicap as number)},
      ${body.driver_accuracy ?? 'NULL'},
      ${body.iron_contact ?? 'NULL'},
      ${body.chipping_prof ?? 'NULL'},
      ${body.putting_prof ?? 'NULL'},
      ${body.course_mgmt ?? 'NULL'},
      ${body.mental_game ?? 'NULL'},
      ${body.strengths ? `'${JSON.stringify(body.strengths).replace(/'/g, "''")}'` : 'NULL'},
      ${body.weaknesses ? `'${JSON.stringify(body.weaknesses).replace(/'/g, "''")}'` : 'NULL'},
      ${body.goals ? `'${JSON.stringify(body.goals).replace(/'/g, "''")}'` : 'NULL'},
      ${body.days_available ? `'${JSON.stringify(body.days_available).replace(/'/g, "''")}'` : 'NULL'},
      ${body.practice_minutes ?? 60}
    )`;

    execute(sql);

    // Update user's handicap
    execute(`UPDATE users SET handicap = ${body.handicap as number}, onboarding_complete = 1, updated_at = datetime('now') WHERE id = '${userId}'`);

    const assessment = queryOne<AssessmentRow>(`SELECT * FROM assessments WHERE id = '${id}'`);
    reply.status(201).send(parseAssessment(assessment!));
  });

  // GET /api/assessments/latest
  app.get('/api/assessments/latest', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const assessment = queryOne<AssessmentRow>(
      `SELECT * FROM assessments WHERE user_id = '${userId}' ORDER BY created_at DESC LIMIT 1`
    );
    if (!assessment) throw new NotFoundError('No assessment found');
    reply.send(parseAssessment(assessment));
  });

  // GET /api/assessments/:id
  app.get('/api/assessments/:id', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const assessment = queryOne<AssessmentRow>(`SELECT * FROM assessments WHERE id = '${id}'`);
    if (!assessment || assessment.user_id !== request.user!.userId) {
      throw new NotFoundError('Assessment');
    }
    reply.send(parseAssessment(assessment));
  });

  // GET /api/assessments
  app.get('/api/assessments', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const assessments = queryAll<AssessmentRow>(
      `SELECT * FROM assessments WHERE user_id = '${userId}' ORDER BY created_at DESC LIMIT 10`
    );
    reply.send({ assessments: assessments.map(parseAssessment), total: assessments.length });
  });
}

function parseAssessment(row: AssessmentRow) {
  return {
    id: row.id,
    user_id: row.user_id,
    handicap: row.handicap,
    driver_accuracy: row.driver_accuracy,
    iron_contact: row.iron_contact,
    chipping_prof: row.chipping_prof,
    putting_prof: row.putting_prof,
    course_mgmt: row.course_mgmt,
    mental_game: row.mental_game,
    strengths: safeParseJson(row.strengths, []),
    weaknesses: safeParseJson(row.weaknesses, []),
    goals: safeParseJson(row.goals, []),
    days_available: safeParseJson(row.days_available, []),
    practice_minutes: row.practice_minutes,
    created_at: row.created_at,
  };
}

function safeParseJson(value: string | null, fallback: unknown) {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}