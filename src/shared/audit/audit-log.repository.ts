import { prisma } from "../database/prisma.js";
import type { Prisma } from "@prisma/client";

type PrismaClientOrTx = typeof prisma | Prisma.TransactionClient;

export async function createAuditLog(
    input: {
    actorId: string;
    action: string;
    targetType: string;
    targetId: string;
    metadata?: Prisma.InputJsonValue;
   },

   client: PrismaClientOrTx=prisma
 
) {
    return client.auditLog.create({ data: input });
}