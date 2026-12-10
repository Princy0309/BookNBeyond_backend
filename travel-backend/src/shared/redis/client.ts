import { Redis } from 'ioredis';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

declare global {
  var redis: Redis | undefined;
}

export const redis =
  globalThis.redis ??
  new Redis(env.REDIS_URL, {
    maxRetriesPerRequest: 2,
    connectTimeout: 5000,
  });

if (!globalThis.redis) {
  redis.on('ready', () => {
    logger.info('Redis client ready');
  });

  redis.on('error', (err) => {
    logger.error({ err }, 'Redis client error');
  });
}

if (env.NODE_ENV !== 'production') {
  globalThis.redis = redis;
}

// Track all duplicated BullMQ connections
const bullMqConnections = new Set<Redis>();

export function createBullMqRedisConnection(): Redis {
  const conn = redis.duplicate({
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });

  conn.on('error', (err) => logger.error({ err }, 'BullMQ Redis error'));
  conn.once('close', () => bullMqConnections.delete(conn));

  bullMqConnections.add(conn);
  return conn;
}

export async function closeRedisConnections(): Promise<void> {
  const allClients = [redis, ...bullMqConnections];

  const results = await Promise.allSettled(
    allClients.map(async (client) => {
      if (client.status !== 'end') {
        await client.quit();
      }
    })
  );

  for (const result of results) {
    if (result.status === 'rejected') {
      logger.warn({ err: result.reason }, 'Failed to close a Redis connection cleanly');
    }
  }

  bullMqConnections.clear();
  logger.info('All Redis connections closed');
}
