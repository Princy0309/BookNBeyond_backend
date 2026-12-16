import { AppError } from "../../../shared/errors/app-error.js";
import {
    findAdminRegions,
    findApplicationsForStates,
    findApplicationById,
    ListApplicationsOptions,
} from "../repositories/vendor-review.repository.js";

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
    const states = await findAdminRegions(adminId);

    const application = await findApplicationById(applicationId);

    if (!application || !states.includes(application.state)) {
        throw AppError.notFound("Vendor application not found");
    }

    return application;
}