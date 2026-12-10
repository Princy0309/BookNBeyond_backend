import { Prisma, PrismaClient } from '@prisma/client';
import { env, isDevelopment } from '../../config/env.js';
import { logger } from '../../config/logger.js';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

interface PrismaQueryEvent {
  timestamp: Date;
  query: string;
  params: string;
  duration: number;
  target: string;
}

interface PrismaLogEvent {
  timestamp: Date;
  message: string;
  target: string;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: { url: env.DATABASE_URL }
    },
    log: isDevelopment
      ? [
          { level: 'query', emit: 'event' },
          { level: 'warn', emit: 'event' },
          { level: 'error', emit: 'event' }
        ]
      : [{ level: 'error', emit: 'event' }]
  });

if (isDevelopment && !globalForPrisma.prisma) {
  prisma.$on('query' as never, (e: PrismaQueryEvent) => {
    logger.debug({ query: e.query, durationMs: e.duration }, 'Prisma query');
  });

  prisma.$on('warn' as never, (e: PrismaLogEvent) => {
    logger.warn({ message: e.message }, 'Prisma warning');
  });
}

prisma.$on('error' as never, (e: PrismaLogEvent) => {
  logger.error({ message: e.message }, 'Prisma error');
});

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export type DbClient = PrismaClient | Prisma.TransactionClient;