import env from './config/env.js';
import { connectDatabase, disconnectDatabase } from './database/connection.js';
import { createApp } from './app.js';
import logger from './utils/logger.js';
import { runExpiryReminderSweep } from './jobs/expiryReminderJob.js';
import { runJobWithRetry } from './jobs/jobRunner.js';

async function bootstrap() {
  await connectDatabase(env.MONGODB_URI, {
    requireTransactions: env.REQUIRE_MONGODB_TRANSACTIONS,
  });
  const app = createApp();

  if (env.NODE_ENV === 'production' && env.STORAGE_PROVIDER === 'local') {
    logger.warn(
      'STORAGE_PROVIDER=local in production: ensure persistent disk mount or configure S3-compatible storage'
    );
  }

  let reminderTimer = null;
  if (env.NODE_ENV !== 'test') {
    const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
    reminderTimer = setInterval(() => {
      runJobWithRetry('expiryReminderSweep', runExpiryReminderSweep).catch((err) => {
        logger.error({ err }, 'Scheduled expiryReminderSweep failed');
      });
    }, SIX_HOURS_MS);
    reminderTimer.unref();
  }

  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, 'FleetSphere API listening');
  });

  const shutdown = async (signal) => {
    logger.info({ signal }, 'Graceful shutdown initiated');
    if (reminderTimer) clearInterval(reminderTimer);
    const forceTimer = setTimeout(() => {
      logger.error('Graceful shutdown timed out; forcing exit');
      process.exit(1);
    }, 10_000);
    forceTimer.unref();

    server.close(async () => {
      await disconnectDatabase();
      clearTimeout(forceTimer);
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  logger.fatal({ err }, 'Failed to start FleetSphere API');
  process.exit(1);
});
