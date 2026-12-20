import crypto from "node:crypto";
import { logger } from "../../../config/logger.js";
import { redis } from "../../../shared/redis/client.js";
import * as searchRepository from "../repositories/search.repository.js";
import type { SearchQuery } from "../schemas/search.schemas.js";

const SEARCH_CACHE_TTL_SECONDS = 30;

function buildCacheKey(query: SearchQuery): string {
  const normalized = JSON.stringify({
    ...query,
    date: query.date ? query.date.toISOString().slice(0, 10) : undefined,
  });
  const hash = crypto.createHash("sha256").update(normalized).digest("hex");
  return `search:${hash}`;
}

export async function executeSearch(query: SearchQuery) {
  const cacheKey = buildCacheKey(query);

  try {
    const cached = await redis.get(cacheKey);
    if (cached) {
      return JSON.parse(cached) as unknown;
    }
  } catch (err) {
    logger.warn({ err }, "Failed to read search cache");
  }

  let result: unknown;

  if (query.type === "ALL") {
    const perCategoryLimit = Math.min(query.limit, 10);
    const [accommodations, buses, cabs, packages] = await Promise.all([
      searchRepository.searchListingsByType("ACCOMMODATION", query, {
        page: 1,
        limit: perCategoryLimit,
      }),
      searchRepository.searchListingsByType("BUS", query, {
        page: 1,
        limit: perCategoryLimit,
      }),
      searchRepository.searchListingsByType("CAB", query, {
        page: 1,
        limit: perCategoryLimit,
      }),
      searchRepository.searchListingsByType("PACKAGE", query, {
        page: 1,
        limit: perCategoryLimit,
      }),
    ]);

    result = {
      mode: "GROUPED",
      results: {
        accommodations: accommodations.items,
        buses: buses.items,
        cabs: cabs.items,
        packages: packages.items,
      },
    };
  } else {
    const { items, total } = await searchRepository.searchListingsByType(
      query.type,
      query,
      { page: query.page, limit: query.limit }
    );

    result = {
      mode: "PAGINATED",
      type: query.type,
      items,
      pagination: {
        page: query.page,
        limit: query.limit,
        total,
        totalPages: Math.ceil(total / query.limit),
      },
    };
  }

  try {
    await redis.setex(cacheKey, SEARCH_CACHE_TTL_SECONDS, JSON.stringify(result));
  } catch (err) {
    logger.warn({ err }, "Failed to write search cache");
  }

  return result;
}
