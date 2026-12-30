import { logger } from './config/logger.js';
import { startEmailWorker, stopEmailWorker } from './infrastructure/email/email.worker.js';
import { startHoldExpiryWorker, stopHoldExpiryWorker } from './modules/itineraries/jobs/hold-expiry.worker.js';
import { closeRedisConnections } from './shared/redis/client.js';
import { prisma } from './shared/database/prisma.js';

startEmailWorker();
startHoldExpiryWorker();

logger.info('Worker process started');

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Worker shutting down gracefully');

  try {
    await Promise.allSettled([
      stopEmailWorker(),
      stopHoldExpiryWorker(),
      prisma.$disconnect(),
      closeRedisConnections(),
    ]);
    logger.info('Worker shut down cleanly');
    process.exit(0);
  } catch (err) {
    logger.error({ err }, 'Error during worker shutdown');
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error({ err: reason }, 'Unhandled promise rejection in worker');
});

process.on('uncaughtException', (err) => {
  logger.fatal({ err }, 'Uncaught exception in worker — exiting');
  process.exit(1);
});
