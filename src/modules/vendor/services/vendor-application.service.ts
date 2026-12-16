import { AppError } from "../../../shared/errors/app-error.js";
import { isValidGstin } from "../utils/gstin.util.js";
import { geocodeAddressToState } from "./geocoding.service.js";
import { uploadVendorDocument } from "./document-upload.service.js";
import {
    findVendorProfileByUserId,
    findApplicationByIdempotencyKey,
    createApplication,
} from "../repositories/vendor-application.repository.js";

export interface SubmitVendorApplicationInput {
    gstin: string;
    addressLine: string;
    city: string;
    postalCode?: string;
    idempotencyKey?: string;
}

export async function submitVendorApplication(
    userId: string,
    input: SubmitVendorApplicationInput,
    documentBuffer: Buffer
) {
    const vendorProfile = await findVendorProfileByUserId(userId);

    if (!vendorProfile) {
        throw AppError.badRequest(
            "Complete vendor onboarding before submitting a GST application",
            "VENDOR_PROFILE_REQUIRED"
        );
    }

    if (input.idempotencyKey) {
        const existing = await findApplicationByIdempotencyKey(
            vendorProfile.id,
            input.idempotencyKey
        );
        if (existing) {
            return existing;
        }
    }
    if (!isValidGstin(input.gstin)) {
        throw AppError.badRequest(
            "Invalid GSTIN format or checksum",
            "INVALID_GSTIN"
        );
    }

    const geocodeResult = await geocodeAddressToState(input.addressLine, input.city);

    if (!geocodeResult) {
        throw AppError.badRequest(
            "Could not determine state from the provided address — please check it and try again",
            "ADDRESS_NOT_RESOLVED"
        );
    }

    const { key, mime, sizeBytes } = await uploadVendorDocument(documentBuffer);

    return createApplication({
        vendorId: vendorProfile.id,
        gstin: input.gstin.trim().toUpperCase(),
        documentKey: key,
        documentMime: mime,
        documentSizeBytes: sizeBytes,
        addressLine: input.addressLine,
        city: input.city,
        state: geocodeResult.state,
        postalCode: input.postalCode,
        latitude: geocodeResult.latitude,
        longitude: geocodeResult.longitude,
        idempotencyKey: input.idempotencyKey,
    });
}