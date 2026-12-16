import { NextFunction, Request, Response } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import {
    listVendorApplicationQueue,
    getVendorApplicationDetail,
} from "../services/vendor-review.service.js";

export async function getApplicationQueue(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        if (!req.user) {
            throw AppError.unauthorized();
        }

        const { status, cursor, limit } = req.query as unknown as {
            status?: "PENDING" | "VERIFIED" | "REJECTED";
            cursor?: string;
            limit: number;
        };

        const applications = await listVendorApplicationQueue(req.user.userId, {
            status,
            cursor,
            limit,
        });

        res.status(200).json({
            success: true,
            data: { applications },
        });
    } catch (error) {
        next(error);
    }
}

export async function getApplicationDetail(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        if (!req.user) {
            throw AppError.unauthorized();
        }

        const application = await getVendorApplicationDetail(
            req.user.userId,
            req.params.id as string
        );

        res.status(200).json({
            success: true,
            data: { application },
        });
    } catch (error) {
        next(error);
    }
}