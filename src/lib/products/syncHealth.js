import { getProductsCollection } from "../../models/Product.js";
import { getCatalogStaleThreshold } from "./syncConfig.js";

/**
 * Returns non-sensitive, read-only catalog sync status for /health.
 * Falls back to "Unknown" values if MongoDB is unreachable so /health never breaks.
 *
 * @param {object} [deps] Optional dependency overrides for unit testing
 * @returns {Promise<{
 *   productSource: string,
 *   countsBySource: string,
 *   lastSyncedAt: string,
 *   staleProducts: number | string
 * }>}
 */
export async function getCatalogSyncHealth(deps = {}) {
  const productSource = (process.env.PRODUCT_SOURCE || "mock").trim().toLowerCase();
  const getCollection = deps.getCollection || getProductsCollection;

  try {
    const collection = await getCollection();
    const staleThreshold = getCatalogStaleThreshold();

    const [sourceGroups, latestSyncedDocs, staleCount] = await Promise.all([
      collection.aggregate([
        {
          $group: {
            _id: { $ifNull: ["$source", "seed"] },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]).toArray(),
      collection.find(
        {
          source: { $nin: ["seed", null] },
          lastSyncedAt: { $type: "date" },
        },
        {
          projection: { lastSyncedAt: 1 },
          sort: { lastSyncedAt: -1 },
          limit: 1,
        },
      ).toArray(),
      collection.countDocuments({
        source: { $nin: ["seed", null] },
        lastSyncedAt: { $lt: staleThreshold },
      }),
    ]);

    const countsBySource =
      Array.isArray(sourceGroups) && sourceGroups.length > 0
        ? sourceGroups
            .map((group) => `${group._id || "seed"}: ${group.count}`)
            .join(", ")
        : "None";

    const latestDate = latestSyncedDocs?.[0]?.lastSyncedAt;
    const lastSyncedAt =
      latestDate instanceof Date && !Number.isNaN(latestDate.getTime())
        ? latestDate.toISOString()
        : "Never";

    return {
      productSource,
      countsBySource,
      lastSyncedAt,
      staleProducts: Number.isFinite(staleCount) ? staleCount : 0,
    };
  } catch {
    return {
      productSource,
      countsBySource: "Unknown",
      lastSyncedAt: "Unknown",
      staleProducts: "Unknown",
    };
  }
}
