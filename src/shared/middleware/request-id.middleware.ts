import crypto from 'node:crypto';
import { NextFunction, Request, Response } from 'express';

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
    const incoming = req.header('X-Request-Id');

    const requestId = incoming && incoming.length <= 64 && /^[a-zA-Z0-9_-]+$/.test(incoming)
        ? incoming
        :crypto.randomUUID();

    
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);
  next();
}