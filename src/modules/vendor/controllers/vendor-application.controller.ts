import { NextFunction, Request, Response } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import { submitVendorApplication } from "../services/vendor-application.service.js";

export async function applyVendorApplication(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        if (!req.user) {
            throw AppError.unauthorized();
        }
        if (!req.file) {
            throw AppError.badRequest("A document file is required", "DOCUMENT_REQUIRED");
        }

        const application = await submitVendorApplication(
            req.user.userId,
            req.body,
            req.file.buffer
        );

        res.status(201).json({
            success: true,
            message: "Vendor application submitted",
            data: { application },
        });
    } catch (error) {
        next(error);
    }
}