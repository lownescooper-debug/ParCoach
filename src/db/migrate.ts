// Par Coach Backend — Database Schema Migration
// Creates all 14 tables as defined in DATABASE_SCHEMA.md

import { query, queryAll, tableExists } from '../lib/teamDb.js';

const MIGRATIONS: { name: string; sql: string }[] = [
  {
    name: '001_users',
    sql: `CREATE TABLE IF NOT EXISTS users (
      id              TEXT PRIMARY KEY,
      email           TEXT NOT NULL UNIQUE,
      password_hash   TEXT NOT NULL,
      name            TEXT NOT NULL,
      handicap        REAL,
      home_course     TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now')),
      is_premium      INTEGER NOT NULL DEFAULT 0,
      onboarding_complete INTEGER NOT NULL DEFAULT 0
    );`,
  },
  {
    name: '002_assessments',
    sql: `CREATE TABLE IF NOT EXISTS assessments (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id),
      handicap        REAL NOT NULL,
      driver_accuracy REAL,
      iron_contact    REAL,
      chipping_prof   REAL,
      putting_prof    REAL,
      course_mgmt     REAL,
      mental_game     REAL,
      strengths       TEXT,
      weaknesses      TEXT,
      goals           TEXT,
      days_available  TEXT,
      practice_minutes INTEGER DEFAULT 60,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '003_weekly_plans',
    sql: `CREATE TABLE IF NOT EXISTS weekly_plans (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id),
      assessment_id   TEXT REFERENCES assessments(id),
      week_start_date TEXT NOT NULL,
      status          TEXT NOT NULL DEFAULT 'active',
      coach_notes     TEXT,
      course_mgmt_tip TEXT,
      mental_game_tip TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, week_start_date)
    );`,
  },
  {
    name: '004_plan_days',
    sql: `CREATE TABLE IF NOT EXISTS plan_days (
      id              TEXT PRIMARY KEY,
      plan_id         TEXT NOT NULL REFERENCES weekly_plans(id),
      day_number      INTEGER NOT NULL CHECK(day_number BETWEEN 1 AND 7),
      focus_area      TEXT NOT NULL CHECK(focus_area IN (
        'drives_and_shaping', 'irons_and_chipping', 'short_game',
        'rest', 'full_round', 'review'
      )),
      title           TEXT NOT NULL,
      is_rest_day     INTEGER NOT NULL DEFAULT 0,
      duration_min    INTEGER DEFAULT 60,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '005_drills',
    sql: `CREATE TABLE IF NOT EXISTS drills (
      id              TEXT PRIMARY KEY,
      plan_day_id     TEXT NOT NULL REFERENCES plan_days(id),
      name            TEXT NOT NULL,
      description     TEXT NOT NULL,
      category        TEXT NOT NULL CHECK(category IN (
        'driving', 'fairway_woods', 'long_irons', 'short_irons',
        'chipping', 'pitching', 'bunker', 'putting_lag',
        'putting_short', 'putting_drill', 'course_mgmt',
        'mental_game', 'flexibility', 'warmup'
      )),
      duration_min    INTEGER DEFAULT 15,
      reps            INTEGER,
      metric_type     TEXT,
      metric_target   REAL,
      video_url       TEXT,
      sort_order      INTEGER DEFAULT 0,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '006_practice_sessions',
    sql: `CREATE TABLE IF NOT EXISTS practice_sessions (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id),
      plan_day_id     TEXT REFERENCES plan_days(id),
      date            TEXT NOT NULL,
      start_time      TEXT,
      end_time        TEXT,
      duration_min    INTEGER,
      notes           TEXT,
      energy_level    INTEGER CHECK(energy_level BETWEEN 1 AND 5),
      enjoyment_level INTEGER CHECK(enjoyment_level BETWEEN 1 AND 5),
      completed       INTEGER NOT NULL DEFAULT 0,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '007_drill_results',
    sql: `CREATE TABLE IF NOT EXISTS drill_results (
      id              TEXT PRIMARY KEY,
      session_id      TEXT NOT NULL REFERENCES practice_sessions(id),
      drill_id        TEXT NOT NULL REFERENCES drills(id),
      metric_actual   REAL,
      metric_target   REAL,
      rating          INTEGER CHECK(rating BETWEEN 1 AND 10),
      notes           TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '008_swing_videos',
    sql: `CREATE TABLE IF NOT EXISTS swing_videos (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id),
      title           TEXT,
      club_used       TEXT,
      angle           TEXT,
      file_path       TEXT NOT NULL,
      file_size_bytes INTEGER,
      duration_sec    REAL,
      status          TEXT NOT NULL DEFAULT 'uploaded',
      analysis_data   TEXT,
      swing_scores    TEXT,
      ai_feedback     TEXT,
      thumbnail_path  TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '009_chat_messages',
    sql: `CREATE TABLE IF NOT EXISTS chat_messages (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id),
      role            TEXT NOT NULL CHECK(role IN ('user', 'assistant', 'system')),
      content         TEXT NOT NULL,
      metadata        TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '010_user_stats',
    sql: `CREATE TABLE IF NOT EXISTS user_stats (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id),
      week_start_date TEXT NOT NULL,
      sessions_completed INTEGER NOT NULL DEFAULT 0,
      total_practice_min INTEGER NOT NULL DEFAULT 0,
      drills_completed   INTEGER NOT NULL DEFAULT 0,
      drills_attempted   INTEGER NOT NULL DEFAULT 0,
      avg_rating         REAL,
      category_stats     TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, week_start_date)
    );`,
  },
  {
    name: '011_user_goals',
    sql: `CREATE TABLE IF NOT EXISTS user_goals (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id),
      title           TEXT NOT NULL,
      description     TEXT,
      category        TEXT NOT NULL CHECK(category IN (
        'scoring', 'driving', 'irons', 'short_game', 'putting',
        'course_mgmt', 'mental_game', 'general'
      )),
      start_value     REAL,
      target_value    REAL NOT NULL,
      current_value   REAL,
      unit            TEXT,
      deadline        TEXT,
      status          TEXT NOT NULL DEFAULT 'active',
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '012_video_library',
    sql: `CREATE TABLE IF NOT EXISTS video_library (
      id              TEXT PRIMARY KEY,
      title           TEXT NOT NULL,
      description     TEXT NOT NULL,
      category        TEXT NOT NULL CHECK(category IN (
        'driving', 'fairway_woods', 'hybrids', 'long_irons', 'short_irons',
        'chipping', 'pitching', 'bunker', 'putting',
        'course_strategy', 'mental_game', 'pre_shot_routine',
        'fitness_flexibility', 'rules_etiquette'
      )),
      subcategory     TEXT,
      url             TEXT NOT NULL,
      thumbnail_url   TEXT,
      duration_sec    INTEGER,
      difficulty      TEXT CHECK(difficulty IN ('beginner', 'intermediate', 'advanced', 'all')),
      is_premium      INTEGER NOT NULL DEFAULT 0,
      tags            TEXT,
      sort_order      INTEGER DEFAULT 0,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '013_course_management_tips',
    sql: `CREATE TABLE IF NOT EXISTS course_management_tips (
      id              TEXT PRIMARY KEY,
      title           TEXT NOT NULL,
      content         TEXT NOT NULL,
      summary         TEXT,
      category        TEXT NOT NULL CHECK(category IN (
        'course_strategy', 'club_selection', 'risk_reward',
        'pre_shot_routine', 'emotional_regulation',
        'course_etiquette', 'practice_strategy'
      )),
      difficulty      TEXT CHECK(difficulty IN ('beginner', 'intermediate', 'advanced', 'all')),
      tags            TEXT,
      sort_order      INTEGER DEFAULT 0,
      created_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '014_subscriptions',
    sql: `CREATE TABLE IF NOT EXISTS subscriptions (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id) UNIQUE,
      plan            TEXT NOT NULL DEFAULT 'monthly' CHECK(plan IN ('monthly', 'yearly')),
      status          TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'canceled', 'expired')),
      current_period_start TEXT NOT NULL,
      current_period_end   TEXT NOT NULL,
      stripe_customer_id   TEXT,
      stripe_subscription_id TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '015_rounds',
    sql: `CREATE TABLE IF NOT EXISTS rounds (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id),
      course_name     TEXT NOT NULL,
      date            TEXT NOT NULL,
      holes           TEXT,
      total_score     INTEGER,
      notes           TEXT,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
    );`,
  },
  {
    name: '016_streaks',
    sql: `CREATE TABLE IF NOT EXISTS streaks (
      id              TEXT PRIMARY KEY,
      user_id         TEXT NOT NULL REFERENCES users(id),
      check_in_date   TEXT NOT NULL,
      created_at      TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, check_in_date)
    );`,
  },
];

export async function runMigrations(): Promise<void> {
  console.log('Running database migrations...');
  
  // Create migration tracking table
  query(`CREATE TABLE IF NOT EXISTS _migrations (
    name TEXT PRIMARY KEY,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  );`);

  const applied = queryAll<{ name: string }>('SELECT name FROM _migrations');

  for (const migration of MIGRATIONS) {
    if (applied.some((a) => a.name === migration.name)) {
      console.log(`  ✓ ${migration.name} (already applied)`);
      continue;
    }
    try {
      query(migration.sql);
      // Use INSERT OR IGNORE in case another sync already recorded this migration
      query(`INSERT OR IGNORE INTO _migrations (name) VALUES ('${migration.name}')`);
      console.log(`  ✓ ${migration.name} (applied)`);
    } catch (err) {
      console.error(`  ✗ ${migration.name} FAILED:`, err);
      throw err;
    }
  }

  console.log('All migrations complete.');
}