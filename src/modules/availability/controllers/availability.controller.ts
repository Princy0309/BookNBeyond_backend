import type { NextFunction, Request, Response } from "express";
import type { AvailabilityQuery } from "../schemas/availability.schemas.js";
import * as availabilityService from "../services/availability.service.js";

export async function getAvailability(
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> {
    try {
        const listingId = req.params.id as string;
        const query = res.locals.query as AvailabilityQuery;
        const availability = await availabilityService.getListingAvailability(listingId, query);

        res.status(200).json({
            success: true,
            data: { availability },
        });
    } catch (error) {
        next(error);
    }
}