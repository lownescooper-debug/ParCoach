// Par Coach Backend — AI Types
// Interfaces for AI modules, designed so LLM can be swapped in

export interface DrillTemplate {
  name: string;
  description: string;
  category: string;
  duration_min: number;
  reps: number | null;
  metric_type: string | null;
  metric_target: number | null;
}

export interface PlanDayTemplate {
  day_number: number;
  focus_area: string;
  title: string;
  is_rest_day: boolean;
  duration_min: number;
  drills: DrillTemplate[];
}

export interface WeeklyPlanTemplate {
  coach_notes: string;
  course_mgmt_tip: string;
  mental_game_tip: string;
  days: PlanDayTemplate[];
}

export interface AIPlanGenerator {
  generatePlan(
    handicap: number,
    daysAvailable: string[],
    strengths: string[],
    weaknesses: string[],
    goals: string[],
    previousStats?: Record<string, unknown>
  ): WeeklyPlanTemplate;
}

export interface AIChatCoach {
  getResponse(
    message: string,
    context: {
      name: string;
      handicap: number;
      strengths: string[];
      weaknesses: string[];
      goals: string[];
      recentStats?: string;
      currentPlan?: string;
    }
  ): Promise<string>;
}

export type AIProvider = 'fallback' | 'openai';