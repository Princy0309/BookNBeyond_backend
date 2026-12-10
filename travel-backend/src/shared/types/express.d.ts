export type UserRole = 'TRAVELLER' | 'VENDOR';

export interface AuthRequestUser {
  userId: string;
  sessionId: string;
  role: UserRole;
}

declare module 'express-serve-static-core' {
  interface Request {
    requestId: string;
    user?: AuthRequestUser;
  }
}
