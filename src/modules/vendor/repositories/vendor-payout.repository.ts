import { prisma } from "../../../shared/database/prisma.js";
import { createAuditLog } from "../../../shared/audit/audit-log.repository.js";
import type { PayoutMethodType } from "@prisma/client";

const SAFE_PAYOUT_SELECT = {
    id: true,
    vendorId: true,
    method: true,
    accountHolderName: true,
    ifscCode: true,
    bankName: true,
    accountLast4: true,
    destinationMask: true,
    verifiedAt: true,
    createdAt: true,
    updatedAt: true,
} as const;

export async function findPayoutAccountSafe(vendorId: string) {
    return prisma.vendorPayoutAccount.findUnique({
        where: { vendorId },
        select: SAFE_PAYOUT_SELECT,
    });
}

export async function findVendorIdByDestinationHash(hash: string): Promise<string | null> {
    const existing = await prisma.vendorPayoutAccount.findFirst({
        where: { destinationHash: hash },
        select: { vendorId: true },
    });
    return existing?.vendorId ?? null;
}

export interface UpsertPayoutAccountInput {
    vendorId: string;
    actorUserId: string;
    method: PayoutMethodType;
    accountHolderName: string;
    ifscCode: string | null;
    bankName: string | null;
    accountLast4: string | null;
    destinationMask: string;
    destinationEncrypted: string;
    destinationHash: string;
}

export async function upsertPayoutAccount(input: UpsertPayoutAccountInput) {
    return prisma.$transaction(async (tx) => {
        const payoutAccount = await tx.vendorPayoutAccount.upsert({
            where: { vendorId: input.vendorId },
            create: {
                vendorId: input.vendorId,
                method: input.method,
                accountHolderName: input.accountHolderName,
                ifscCode: input.ifscCode,
                bankName: input.bankName,
                accountLast4: input.accountLast4,
                destinationMask: input.destinationMask,
                destinationEncrypted: input.destinationEncrypted,
                destinationHash: input.destinationHash,
                verifiedAt: new Date(),
            },
            update: {
                method: input.method,
                accountHolderName: input.accountHolderName,
                ifscCode: input.ifscCode,
                bankName: input.bankName,
                accountLast4: input.accountLast4,
                destinationMask: input.destinationMask,
                destinationEncrypted: input.destinationEncrypted,
                destinationHash: input.destinationHash,
                verifiedAt: new Date(),
            },
            select: SAFE_PAYOUT_SELECT,
        });

        await tx.vendorProfile.update({
            where: { id: input.vendorId },
            data: { payoutStatus: "VERIFIED" },
        });

        await createAuditLog({
            actorId: input.actorUserId,
            action: "VENDOR_PAYOUT_SET_UP",
            targetType: "VendorPayoutAccount",
            targetId: payoutAccount.id,
            metadata: { method: input.method },
        }, tx);

        return payoutAccount;
    });
}