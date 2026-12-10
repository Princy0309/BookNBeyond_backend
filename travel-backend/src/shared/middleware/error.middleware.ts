import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { isProduction } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { AppError } from '../errors/app-error.js';

export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction // Unused, prefixed with _ so ESLint allows it
): void {
  const requestId = req.requestId;

  
  if (err instanceof AppError) {
    
    if (
      err.statusCode === 429 &&
      typeof err.details === 'object' &&
      err.details !== null &&
      'retryAfterSeconds' in err.details &&
      typeof err.details.retryAfterSeconds === 'number'
    ) {
      res.setHeader('Retry-After', String(err.details.retryAfterSeconds));
    }

    logger.warn({ err, requestId, path: req.path, statusCode: err.statusCode }, err.message);

    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
        requestId
      }
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request data',
        details: err.flatten().fieldErrors,
        requestId
      }
    });
    return;
  }

  
  logger.error({ err, requestId, path: req.path, method: req.method }, 'Unhandled internal error');

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: isProduction || !(err instanceof Error) ? 'Internal server error' : err.message,
      requestId
    }
  });
}
