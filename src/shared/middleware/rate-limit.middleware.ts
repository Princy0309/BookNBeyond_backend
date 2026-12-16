import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { redis } from '../redis/client.js';
import { AppError } from '../errors/app-error.js';
import { logger } from '../../config/logger.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const scriptPath = path.resolve(currentDir, '../redis/scripts/rate-limit.lua');
const luaScript = fs.readFileSync(scriptPath, 'utf8');

redis.defineCommand('slidingRateLimit', {
  numberOfKeys: 2,
  lua: luaScript,
});

declare module 'ioredis' {
  interface Redis {
    slidingRateLimit(
      currentKey: string,
      previousKey: string,
      windowMs: string,
      max: string,
      elapsedInCurrent: string
    ): Promise<[number, number, number]>;
  }
}

export function byIp(req: Request): string {
  return `ip:${req.ip || req.socket.remoteAddress || 'unknown'}`;
}

export function byUserId(req: Request): string {
  return req.user ? `user:${req.user.userId}` : byIp(req);
}

export function byEmail(req: Request): string {
  const raw = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!raw) return byIp(req);
  const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24);
  return `email:${hash}`;
}

export function byIdentifier(req: Request): string {
  const raw = typeof req.body?.identifier === 'string' ? req.body.identifier.trim().toLowerCase() : '';
  if (!raw) return byIp(req);
  const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 24);
  return `identifier:${hash}`;
}

interface RateLimitOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  keyBy?: (req: Request) => string;
  failClosed?: boolean;
}

export function rateLimit(options: RateLimitOptions) {
  const { windowMs, max, keyPrefix, keyBy = byIp, failClosed = false } = options;

  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const base = `ratelimit:${keyPrefix}:${keyBy(req)}`;
    const now = Date.now();
    const currentWindowId = Math.floor(now / windowMs);
    const currentKey = `${base}:${currentWindowId}`;
    const previousKey = `${base}:${currentWindowId - 1}`;
    const elapsedInCurrent = now - currentWindowId * windowMs;

    let result: [number, number, number];
    try {
      result = await redis.slidingRateLimit(
        currentKey,
        previousKey,
        String(windowMs),
        String(max),
        String(elapsedInCurrent)
      );
    } catch (redisErr) {
      logger.error({ err: redisErr }, 'Rate limiter: Redis call failed');
      if (failClosed) {
        return next(AppError.serviceUnavailable('Rate limiting service unavailable'));
      }
      return next();
    }

    const [allowed, remaining, retryAfterMs] = result;

    res.setHeader('X-RateLimit-Limit', String(max));
    res.setHeader('X-RateLimit-Remaining', String(remaining));

    if (allowed === 0) {
      const retryAfterSec = Math.max(1, Math.ceil(retryAfterMs / 1000));
      return next(AppError.tooManyRequests(retryAfterSec));
    }

    next();
  };
}