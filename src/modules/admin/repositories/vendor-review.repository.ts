import { prisma } from "../../../shared/database/prisma.js";
import type { VendorApplicationStatus } from "@prisma/client";

export async function findAdminRegions(adminId: string): Promise<string[]> {
    const regions = await prisma.adminRegion.findMany({
        where: { adminId },
        select: { state: true },
    });
    return regions.map((r) => r.state);
}

export interface ListApplicationsOptions {
    status?: VendorApplicationStatus;
    cursor?: string;
    limit: number;
}

export async function findApplicationsForStates(
    states: string[],
    options: ListApplicationsOptions
) {
    return prisma.vendorApplication.findMany({
        where: {
            state: { in: states },
            status: options.status ?? "PENDING",
        },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        take: options.limit,
        ...(options.cursor && {
            cursor: { id: options.cursor },
            skip: 1,
        }),
    });
}

export async function findApplicationById(id: string) {
    return prisma.vendorApplication.findUnique({
        where: { id },
        include: { vendor: true },
    });
}

export interface ReviewApplicationInput {
    status: "VERIFIED" | "REJECTED";
    reviewedById: string;
    rejectionReason?: string;
}

export async function updateApplicationStatus(
    applicationId: string,
    input: ReviewApplicationInput
) {
    return prisma.$transaction(async (tx) => {
        const updated = await tx.vendorApplication.update({
            where: { id: applicationId },
            data: {
                status: input.status,
                reviewedById: input.reviewedById,
                reviewedAt: new Date(),
                rejectionReason: input.rejectionReason,
            },
        });

        if (input.status === "VERIFIED") {
            await tx.vendorProfile.update({
                where: { id: updated.vendorId },
                data: { kycVerified: true },
            });
        }

        return updated;
    });
}
