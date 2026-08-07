// Par Coach Backend — Weekly Plan Routes

import { FastifyInstance } from 'fastify';
import { v4 as uuid } from 'uuid';
import { authMiddleware } from '../auth/middleware.js';
import { queryOne, execute, queryAll } from '../lib/teamDb.js';
import { ValidationError, NotFoundError } from '../lib/errors.js';
import { fallbackPlanGenerator } from '../ai/planGenerator.js';
import type { WeeklyPlanTemplate } from '../ai/types.js';

interface AssessmentRow {
  id: string; handicap: number;
  strengths: string | null; weaknesses: string | null;
  goals: string | null; days_available: string | null;
  practice_minutes: number;
}

interface PlanRow {
  id: string; user_id: string; assessment_id: string | null;
  week_start_date: string; status: string;
  coach_notes: string | null; course_mgmt_tip: string | null;
  mental_game_tip: string | null; created_at: string;
}

interface PlanDayRow {
  id: string; plan_id: string; day_number: number;
  focus_area: string; title: string;
  is_rest_day: number; duration_min: number; created_at: string;
}

interface DrillRow {
  id: string; plan_day_id: string; name: string;
  description: string; category: string;
  duration_min: number; reps: number | null;
  metric_type: string | null; metric_target: number | null;
  video_url: string | null; sort_order: number;
}

function getMonday(date: Date): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = d.getDate() - day + (day === 0 ? -6 : 1);
  d.setDate(diff);
  return d.toISOString().split('T')[0];
}

export function registerPlanRoutes(app: FastifyInstance): void {
  // POST /api/plans/generate
  app.post('/api/plans/generate', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const body = request.body as { assessment_id?: string; notes?: string } | undefined;

    // Get latest assessment
    let assessment: AssessmentRow | null = null;
    if (body?.assessment_id) {
      assessment = queryOne<AssessmentRow>(
        `SELECT * FROM assessments WHERE id = '${body.assessment_id}' AND user_id = '${userId}'`
      );
    } else {
      assessment = queryOne<AssessmentRow>(
        `SELECT * FROM assessments WHERE user_id = '${userId}' ORDER BY created_at DESC LIMIT 1`
      );
    }

    if (!assessment) {
      throw new ValidationError('No assessment found. Please complete an assessment first.');
    }

    const weaknessArr: string[] = safeParse(assessment.weaknesses, []);
    const strengthArr: string[] = safeParse(assessment.strengths, []);
    const goalsArr: string[] = safeParse(assessment.goals, []);
    const defaultDays = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
    const daysArr: string[] = safeParse(assessment.days_available, defaultDays);
    // Guard against empty array — must have at least some practice days
    const effectiveDays = daysArr.length > 0 ? daysArr : defaultDays;

    // Generate the plan using the fallback generator
    const planTemplate: WeeklyPlanTemplate = fallbackPlanGenerator.generatePlan(
      assessment.handicap,
      effectiveDays,
      strengthArr,
      weaknessArr,
      goalsArr,
    );

    const weekStart = getMonday(new Date());
    const planId = uuid();

    // Check if a plan already exists for this week
    const existingPlan = queryOne<PlanRow>(
      `SELECT id FROM weekly_plans WHERE user_id = '${userId}' AND week_start_date = '${weekStart}'`
    );
    if (existingPlan) {
      // Delete existing plan and its days/drills
      const existingDays = queryAll<PlanDayRow>(`SELECT id FROM plan_days WHERE plan_id = '${existingPlan.id}'`);
      for (const day of existingDays) {
        execute(`DELETE FROM drills WHERE plan_day_id = '${day.id}'`);
      }
      execute(`DELETE FROM plan_days WHERE plan_id = '${existingPlan.id}'`);
      execute(`DELETE FROM weekly_plans WHERE id = '${existingPlan.id}'`);
    }

    // Insert plan
    execute(`INSERT INTO weekly_plans (id, user_id, assessment_id, week_start_date, status, coach_notes, course_mgmt_tip, mental_game_tip)
      VALUES ('${planId}', '${userId}', '${assessment.id}', '${weekStart}', 'active',
        '${(planTemplate.coach_notes || '').replace(/'/g, "''")}',
        '${(planTemplate.course_mgmt_tip || '').replace(/'/g, "''")}',
        '${(planTemplate.mental_game_tip || '').replace(/'/g, "''")}')`);

    // Insert plan days and drills
    for (const day of planTemplate.days) {
      const dayId = uuid();
      execute(`INSERT INTO plan_days (id, plan_id, day_number, focus_area, title, is_rest_day, duration_min)
        VALUES ('${dayId}', '${planId}', ${day.day_number}, '${day.focus_area}',
          '${day.title.replace(/'/g, "''")}', ${day.is_rest_day ? 1 : 0}, ${day.duration_min})`);

      for (let i = 0; i < day.drills.length; i++) {
        const d = day.drills[i];
        const drillId = uuid();
        execute(`INSERT INTO drills (id, plan_day_id, name, description, category, duration_min, reps, metric_type, metric_target, sort_order)
          VALUES ('${drillId}', '${dayId}', '${d.name.replace(/'/g, "''")}',
            '${d.description.replace(/'/g, "''")}', '${d.category}', ${d.duration_min},
            ${d.reps !== null ? d.reps : 'NULL'},
            ${d.metric_type ? `'${d.metric_type}'` : 'NULL'},
            ${d.metric_target !== null ? d.metric_target : 'NULL'},
            ${i})`);
      }
    }

    // Return the full plan
    const plan = buildFullPlan(planId, userId);
    reply.status(200).send(plan);
  });

  // GET /api/plans/current
  app.get('/api/plans/current', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const weekStart = getMonday(new Date());

    const plan = queryOne<PlanRow>(
      `SELECT * FROM weekly_plans WHERE user_id = '${userId}' AND week_start_date = '${weekStart}'`
    );
    if (!plan) throw new NotFoundError('No plan for current week');

    reply.send(buildFullPlanWithProgress(plan.id, userId));
  });

  // GET /api/plans/:id
  app.get('/api/plans/:id', { preHandler: [authMiddleware] }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const plan = queryOne<PlanRow>(`SELECT * FROM weekly_plans WHERE id = '${id}'`);
    if (!plan || plan.user_id !== request.user!.userId) {
      throw new NotFoundError('Plan');
    }
    reply.send(buildFullPlan(id, request.user!.userId));
  });

  // GET /api/plans/history
  app.get('/api/plans/history', { preHandler: [authMiddleware] }, async (request, reply) => {
    const userId = request.user!.userId;
    const plans = queryAll<PlanRow>(
      `SELECT * FROM weekly_plans WHERE user_id = '${userId}' ORDER BY week_start_date DESC LIMIT 20`
    );
    const result = plans.map((p) => {
      const days = queryAll<PlanDayRow>(`SELECT * FROM plan_days WHERE plan_id = '${p.id}'`);
      const completedDays = queryAll<{ id: string }>(
        `SELECT DISTINCT pd.id FROM plan_days pd JOIN practice_sessions ps ON ps.plan_day_id = pd.id WHERE pd.plan_id = '${p.id}' AND ps.completed = 1`
      );
      return {
        id: p.id,
        week_start_date: p.week_start_date,
        status: p.status,
        days_completed: completedDays.length,
        total_days: days.filter(d => !d.is_rest_day).length,
        created_at: p.created_at,
      };
    });
    reply.send({ plans: result, total: result.length });
  });
}

function buildFullPlan(planId: string, userId: string) {
  const plan = queryOne<PlanRow>(`SELECT * FROM weekly_plans WHERE id = '${planId}' AND user_id = '${userId}'`);
  if (!plan) throw new NotFoundError('Plan');

  const days = queryAll<PlanDayRow>(`SELECT * FROM plan_days WHERE plan_id = '${planId}' ORDER BY day_number`);

  const daysWithDrills = days.map((day) => {
    const drills = queryAll<DrillRow>(`SELECT * FROM drills WHERE plan_day_id = '${day.id}' ORDER BY sort_order`);
    return {
      id: day.id, plan_id: day.plan_id,
      day_number: day.day_number, focus_area: day.focus_area,
      title: day.title, is_rest_day: day.is_rest_day === 1,
      duration_min: day.duration_min,
      drills: drills.map(d => ({
        id: d.id, plan_day_id: d.plan_day_id, name: d.name,
        description: d.description, category: d.category,
        duration_min: d.duration_min, reps: d.reps,
        metric_type: d.metric_type, metric_target: d.metric_target,
        video_url: d.video_url, sort_order: d.sort_order,
      })),
    };
  });

  return {
    id: plan.id, user_id: plan.user_id,
    assessment_id: plan.assessment_id,
    week_start_date: plan.week_start_date,
    status: plan.status,
    coach_notes: plan.coach_notes,
    course_mgmt_tip: plan.course_mgmt_tip,
    mental_game_tip: plan.mental_game_tip,
    days: daysWithDrills,
    created_at: plan.created_at,
  };
}

function buildFullPlanWithProgress(planId: string, userId: string) {
  const plan = buildFullPlan(planId, userId);

  // Count completed items
  const dayIds = plan.days.map(d => d.id).join("','");
  const sessionCount = queryOne<{ count: number }>(
    `SELECT COUNT(*) as count FROM practice_sessions WHERE plan_day_id IN ('${dayIds}') AND user_id = '${userId}'`
  );
  const completedDrills = queryOne<{ count: number }>(
    `SELECT COUNT(*) as count FROM drill_results dr
     JOIN practice_sessions ps ON dr.session_id = ps.id
     WHERE ps.plan_day_id IN ('${dayIds}') AND ps.user_id = '${userId}'`
  );
  const totalDrills = plan.days.reduce((sum, d) => sum + d.drills.length, 0);
  const totalMinutes = queryOne<{ total: number }>(
    `SELECT COALESCE(SUM(duration_min), 0) as total FROM practice_sessions WHERE plan_day_id IN ('${dayIds}') AND user_id = '${userId}'`
  );

  return {
    ...plan,
    progress: {
      sessions_completed: sessionCount?.count ?? 0,
      drills_completed: completedDrills?.count ?? 0,
      total_drills: totalDrills,
      total_practice_min: totalMinutes?.total ?? 0,
    },
  };
}

function safeParse(value: string | null, fallback: unknown) {
  if (!value) return fallback;
  try { return JSON.parse(value); } catch { return fallback; }
}