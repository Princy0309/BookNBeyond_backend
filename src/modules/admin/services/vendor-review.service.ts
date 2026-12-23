import { AppError } from "../../../shared/errors/app-error.js";
import { createAuditLog } from "../../../shared/audit/audit-log.repository.js";
import {
    findAdminRegions,
    findApplicationsForStates,
    findApplicationById,
    updateApplicationStatus,
    ListApplicationsOptions,
} from "../repositories/vendor-review.repository.js";

async function assertApplicationInAdminRegion(adminId: string, applicationId: string) {
    const states = await findAdminRegions(adminId);
    const application = await findApplicationById(applicationId);

    if (!application || !states.includes(application.state)) {
        throw AppError.notFound("Vendor application not found");
    }

    return application;
}

export async function listVendorApplicationQueue(
    adminId: string,
    options: ListApplicationsOptions
) {
    const states = await findAdminRegions(adminId);

    if (states.length === 0) {
        return [];
    }

    return findApplicationsForStates(states, options);
}

export async function getVendorApplicationDetail(adminId: string, applicationId: string) {
    return assertApplicationInAdminRegion(adminId, applicationId);
}

export async function approveVendorApplication(adminId: string, applicationId: string) {
    const application = await assertApplicationInAdminRegion(adminId, applicationId);

    if (application.status !== "PENDING") {
        throw AppError.conflict("This application has already been reviewed");
    }

    const updated = await updateApplicationStatus(applicationId, {
        status: "VERIFIED",
        reviewedById: adminId,
    });

    await createAuditLog({
        actorId: adminId,
        action: "VENDOR_APPLICATION_APPROVED",
        targetType: "VendorApplication",
        targetId: applicationId,
    });

    return updated;
}

export async function rejectVendorApplication(
    adminId: string,
    applicationId: string,
    rejectionReason: string
) {
    const application = await assertApplicationInAdminRegion(adminId, applicationId);

    if (application.status !== "PENDING") {
        throw AppError.conflict("This application has already been reviewed");
    }

    const updated = await updateApplicationStatus(applicationId, {
        status: "REJECTED",
        reviewedById: adminId,
        rejectionReason,
    });

    await createAuditLog({
        actorId: adminId,
        action: "VENDOR_APPLICATION_REJECTED",
        targetType: "VendorApplication",
        targetId: applicationId,
        metadata: { rejectionReason },
    });

    return updated;
}