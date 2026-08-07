// Par Coach Backend — Main Server Entry Point

import Fastify from 'fastify';
import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import { config } from './config.js';
import { errorHandler } from './lib/errors.js';
import { runMigrations } from './db/migrate.js';
import { seedData } from './db/seed.js';
import { registerAuthRoutes } from './auth/index.js';
import { registerAssessmentRoutes } from './routes/assessments.js';
import { registerPlanRoutes } from './routes/plans.js';
import { registerPracticeRoutes } from './routes/practice.js';
import { registerChatRoutes } from './routes/chat.js';
import { registerLibraryRoutes } from './routes/library.js';
import { registerTipsRoutes } from './routes/tips.js';
import { registerStatsRoutes } from './routes/stats.js';
import { registerGoalsRoutes } from './routes/goals.js';
import { registerRoundRoutes } from './routes/rounds.js';
import { registerWebhookRoutes } from './routes/webhooks.js';
import { registerStreakRoutes } from './routes/streaks.js';

async function main() {
  console.log('🏌️  Par Coach Backend Server');
  console.log('===========================');

  // Run database migrations
  try {
    await runMigrations();
  } catch (err) {
    console.error('Migration failed:', err);
    process.exit(1);
  }

  // Seed initial data
  try {
    await seedData();
  } catch (err) {
    console.error('Seeding failed (non-fatal):', err);
  }

  // Create Fastify server
  const app = Fastify({
    logger: {
      level: 'info',
    },
  });

  // Register plugins
  await app.register(cors, {
    origin: config.cors.origin,
    credentials: true,
  });

  await app.register(rateLimit, {
    max: config.rateLimiting.max,
    timeWindow: config.rateLimiting.timeWindow,
  });

  // Set error handler
  app.setErrorHandler(errorHandler);

  // Health check
  app.get('/api/health', async () => ({
    status: 'ok',
    timestamp: new Date().toISOString(),
    version: '1.0.0',
  }));

  // Register all route modules
  registerAuthRoutes(app);
  registerAssessmentRoutes(app);
  registerPlanRoutes(app);
  registerPracticeRoutes(app);
  registerChatRoutes(app);
  registerLibraryRoutes(app);
  registerTipsRoutes(app);
  registerStatsRoutes(app);
  registerGoalsRoutes(app);
  registerRoundRoutes(app);
  registerWebhookRoutes(app);
  registerStreakRoutes(app);

  // Root route
  app.get('/', async (_request, reply) => {
    reply.redirect('/api/health');
  });

  // 404 handler
  app.setNotFoundHandler((_request, reply) => {
    reply.status(404).send({
      error: 'NOT_FOUND',
      message: 'Route not found',
    });
  });

  // Start server
  try {
    await app.listen({
      port: config.port,
      host: config.host,
    });
    console.log(`\n✅ Server running on http://${config.host}:${config.port}`);
    console.log(`   Health check: http://localhost:${config.port}/api/health`);
    console.log(`   API root: http://localhost:${config.port}/api/\n`);
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

main();