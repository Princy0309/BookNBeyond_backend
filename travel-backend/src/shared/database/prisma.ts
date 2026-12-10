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

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    datasources: {
      db: { url: env.DATABASE_URL }
    },
    log: isDevelopment
      ? [
          { level: 'query', emit: 'event' },
          { level: 'warn', emit: 'stdout' },
          { level: 'error', emit: 'stdout' }
        ]
      : [{ level: 'error', emit: 'stdout' }]
  });

if (isDevelopment && !globalForPrisma.prisma) {
  prisma.$on('query' as never, (e: PrismaQueryEvent) => {
    logger.debug({ query: e.query, durationMs: e.duration }, 'Prisma query');
  });
}

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export type DbClient = PrismaClient | Prisma.TransactionClient;