import { prisma, type DbClient } from '../../../shared/database/prisma.js';

export interface CreateSessionInput {
  id: string;
  userId: string;
  refreshTokenHash: string;
  deviceInfo?: string;
  ipAddress?: string;
  expiresAt: Date;
}

export interface RotateSessionTokenInput {
  sessionId: string;
  expectedOldHash: string;
  newHash: string;
  newExpiresAt: Date;
  deviceInfo?: string;
  ipAddress?: string;
}

export async function createSession(input: CreateSessionInput, db: DbClient = prisma) {
  return db.session.create({
    data: {
      id: input.id,
      userId: input.userId,
      refreshTokenHash: input.refreshTokenHash,
      deviceInfo: input.deviceInfo ?? null,
      ipAddress: input.ipAddress ?? null,
      expiresAt: input.expiresAt,
    },
  });
}

export async function findSessionById(sessionId: string, db: DbClient = prisma) {
  return db.session.findUnique({
    where: { id: sessionId },
  });
}

export async function findSessionByRefreshHash(refreshTokenHash: string, db: DbClient = prisma) {
  return db.session.findUnique({
    where: { refreshTokenHash },
  });
}

export async function rotateSessionTokenHash(
  input: RotateSessionTokenInput,
  db: DbClient = prisma
): Promise<boolean> {
  const result = await db.session.updateMany({
    where: {
      id: input.sessionId,
      refreshTokenHash: input.expectedOldHash,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    data: {
      refreshTokenHash: input.newHash,
      expiresAt: input.newExpiresAt,
      ...(input.deviceInfo !== undefined ? { deviceInfo: input.deviceInfo } : {}),
      ...(input.ipAddress !== undefined ? { ipAddress: input.ipAddress } : {}),
    },
  });

  return result.count === 1;
}

export async function revokeSessionById(
  sessionId: string,
  userId?: string,
  db: DbClient = prisma
): Promise<boolean> {
  const result = await db.session.updateMany({
    where: {
      id: sessionId,
      revokedAt: null,
      ...(userId !== undefined ? { userId } : {}),
    },
    data: {
      revokedAt: new Date(),
    },
  });

  return result.count === 1;
}

export async function revokeAllUserSessions(userId: string, db: DbClient = prisma): Promise<number> {
  const result = await db.session.updateMany({
    where: {
      userId,
      revokedAt: null,
    },
    data: {
      revokedAt: new Date(),
    },
  });

  return result.count;
}

export async function listActiveUserSessions(userId: string, db: DbClient = prisma) {
  return db.session.findMany({
    where: {
      userId,
      revokedAt: null,
      expiresAt: { gt: new Date() },
    },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      deviceInfo: true,
      ipAddress: true,
      expiresAt: true,
      createdAt: true,
    },
  });
}