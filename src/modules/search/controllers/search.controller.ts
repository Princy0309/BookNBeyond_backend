import type { NextFunction, Request, Response } from "express";
import * as searchService from "../services/search.service.js";
import type { SearchQuery } from "../schemas/search.schemas.js";

export async function search(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await searchService.executeSearch(
      res.locals.query as SearchQuery
    );

    res.status(200).json({
      success: true,
      data,
    });
  } catch (error) {
    next(error);
  }
}
