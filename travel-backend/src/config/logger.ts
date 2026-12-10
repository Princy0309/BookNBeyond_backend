import pino from 'pino';
import { env, isDevelopment } from './env.js';

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : isDevelopment ? 'debug' : 'info',
  redact: {
    paths: [
      'password',
      'newPassword',
      'oldPassword',
      'token',
      'refreshToken',
      'accessToken',
      'idToken',
      'otp',
      '*.password',
      '*.newPassword',
      '*.oldPassword',
      '*.token',
      '*.refreshToken',
      '*.accessToken',
      '*.idToken',
      '*.otp',
      'req.headers.authorization',
      'req.headers.cookie'
    ],
    censor: '[Redacted]'
  },
  ...(isDevelopment
    ? {
        transport: {
          target: 'pino-pretty',
          options: { colorize: true }
        }
      }
    : {})
});