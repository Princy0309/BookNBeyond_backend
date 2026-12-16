import { prisma } from "../../../shared/database/prisma.js";

export async function findVendorProfileByUserId(userId: string) {
    return prisma.vendorProfile.findUnique({
        where: { userId },
    });
}

export async function findApplicationByIdempotencyKey(
    vendorId: string,
    idempotencyKey: string
) {
    return prisma.vendorApplication.findUnique({
        where: {
            vendorId_idempotencyKey: { vendorId, idempotencyKey },
        },
    });
}

export interface CreateVendorApplicationInput {
    vendorId: string;
    gstin: string;
    documentKey: string;
    documentMime: string;
    documentSizeBytes: number;
    addressLine: string;
    city: string;
    state: string;
    postalCode?: string;
    latitude?: number;
    longitude?: number;
    idempotencyKey?: string;
}

export async function createApplication(input: CreateVendorApplicationInput) {
    return prisma.vendorApplication.create({
        data: input,
    });
}