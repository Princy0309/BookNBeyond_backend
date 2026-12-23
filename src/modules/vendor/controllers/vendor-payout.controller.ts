import { NextFunction, Request, Response } from "express";
import { AppError } from "../../../shared/errors/app-error.js";
import {
    requestPayoutOtp,
    getVendorPayoutAccount,
    setVendorPayout,
} from "../services/vendor-payout.service.js";

export async function requestPayoutOtpHandler(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        if (!req.user) {
            throw AppError.unauthorized();
        }

        await requestPayoutOtp(req.user.userId, req.user.email);

        res.status(200).json({
            success: true,
            message: "OTP sent to your registered email",
        });
    } catch (error) {
        next(error);
    }
}

export async function getPayoutAccountHandler(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        if (!req.user) {
            throw AppError.unauthorized();
        }

        const payout = await getVendorPayoutAccount(req.user.userId);

        res.status(200).json({
            success: true,
            data: payout,
        });
    } catch (error) {
        next(error);
    }
}

export async function setPayoutAccountHandler(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        if (!req.user) {
            throw AppError.unauthorized();
        }

        const payoutAccount = await setVendorPayout(req.user.userId, req.user.email, req.body);

        res.status(200).json({
            success: true,
            message: "Payout account saved",
            data: { payoutAccount },
        });
    } catch (error) {
        next(error);
    }
}