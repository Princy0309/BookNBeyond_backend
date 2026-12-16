import { prisma } from '../../src/shared/database/prisma.js';
import { closeRedisConnections, redis } from '../../src/shared/redis/client.js';

export async function resetDatabase(): Promise<void> {
  await prisma.$transaction([
    prisma.session.deleteMany(),
    prisma.authIdentity.deleteMany(),
    prisma.travellerProfile.deleteMany(),
    prisma.auditLog.deleteMany(),
    prisma.vendorProfile.deleteMany(),
    prisma.user.deleteMany(),
  ]);

  await redis.flushdb();
}

export async function closeTestConnections(): Promise<void> {
  await Promise.allSettled([prisma.$disconnect(), closeRedisConnections()]);
}