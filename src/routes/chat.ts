// Par Coach Backend — AI Chat Route

import { FastifyInstance } from 'fastify';
import { v4 as uuid } from 'uuid';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, execute, queryAll } from '../lib/teamDb.js';
import { ValidationError } from '../lib/errors.js';
import { chatCoach } from '../ai/chatCoach.js';

interface UserRow {
  id: string; name: string; handicap: number | null;
}
interface AssessmentRow {
  strengths: string | null; weaknesses: string | null;
  goals: string | null;
}
interface ChatRow {
  id: string; user_id: string; role: string; content: string; created_at: string;
}

export function registerChatRoutes(app: FastifyInstance): void {
  // POST /api/ai/chat
  app.post('/api/ai/chat', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const { message } = request.body as { message?: string };

    if (!message || message.trim().length === 0) {
      throw new ValidationError('message is required');
    }
    if (message.length > 2000) {
      throw new ValidationError('Message too long (max 2000 characters)');
    }

    // Store user message
    const userMsgId = uuid();
    execute(`INSERT INTO chat_messages (id, user_id, role, content)
      VALUES ('${userMsgId}', '${userId}', 'user', '${message.replace(/'/g, "''")}')`);

    // Gather context about the user
    const user = queryOne<UserRow>(`SELECT id, name, handicap FROM users WHERE id = '${userId}'`);
    const assessment = queryOne<AssessmentRow>(
      `SELECT strengths, weaknesses, goals FROM assessments WHERE user_id = '${userId}' ORDER BY created_at DESC LIMIT 1`
    );

    const strengths = (assessment?.strengths ? safeParse(assessment.strengths, []) : []) as string[];
    const weaknesses = (assessment?.weaknesses ? safeParse(assessment.weaknesses, []) : []) as string[];
    const goals = (assessment?.goals ? safeParse(assessment.goals, []) : []) as string[];

    // Get AI response
    const aiResponse = await chatCoach.getResponse(message, {
      name: user?.name ?? 'Golfer',
      handicap: user?.handicap ?? 15,
      strengths,
      weaknesses,
      goals,
    });

    // Store AI response
    const aiMsgId = uuid();
    execute(`INSERT INTO chat_messages (id, user_id, role, content)
      VALUES ('${aiMsgId}', '${userId}', 'assistant', '${aiResponse.replace(/'/g, "''")}')`);

    reply.send({
      message: {
        id: aiMsgId, user_id: userId, role: 'assistant',
        content: aiResponse, created_at: new Date().toISOString(),
      },
      metadata: {
        referenced_assessment: !!assessment,
        plan_context: false,
      },
    });
  });

  // GET /api/ai/chat
  app.get('/api/ai/chat', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const query = request.query as { limit?: string; before?: string };
    const limit = Math.min(parseInt(query.limit || '50', 10), 100);
    const before = query.before || new Date().toISOString();

    const messages = queryAll<ChatRow>(
      `SELECT * FROM chat_messages WHERE user_id = '${userId}' AND created_at < '${before}'
       ORDER BY created_at DESC LIMIT ${limit}`
    );

    reply.send({
      messages: messages.reverse().map(m => ({
        id: m.id, user_id: m.user_id, role: m.role,
        content: m.content, created_at: m.created_at,
      })),
      has_more: messages.length === limit,
    });
  });

  // POST /api/ai/chat/clear
  app.post('/api/ai/chat/clear', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    execute(`DELETE FROM chat_messages WHERE user_id = '${userId}'`);
    reply.send({ success: true });
  });
}

function safeParse(value: string | null, fallback: unknown) {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}