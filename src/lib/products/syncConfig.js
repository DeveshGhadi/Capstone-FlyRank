/**
 * Configuration and query presets for catalog synchronization.
 * Sources queries derived from AuraFit's core aesthetic vibes.
 */

export const DEFAULT_SYNC_QUERIES = [
  "linen shirt",
  "pleated trousers",
  "knit sweater",
  "trench coat",
  "denim jacket",
  "chinos",
  "kurta",
  "blazer",
];

export const SYNC_CAPS = {
  // Hard safety limit on newly ingested/updated products per run
  MAX_PRODUCTS_PER_RUN: Number(process.env.CATALOG_SYNC_MAX_PER_RUN) || 40,
  // Limit on products fetched per individual query term
  MAX_PRODUCTS_PER_QUERY: Number(process.env.CATALOG_SYNC_MAX_PER_QUERY) || 10,
  // Free-tier embedding daily quota notice
  DAILY_EMBEDDING_QUOTA_ESTIMATE: 50,
};

/**
 * Central staleness policy for external catalog items.
 * Conservative default: 7 days (configurable via CATALOG_STALE_DAYS).
 */
export const DEFAULT_CATALOG_STALE_DAYS = 7;

export function getCatalogStaleDays() {
  const raw = process.env.CATALOG_STALE_DAYS;
  if (raw === undefined || raw === null || String(raw).trim() === "") {
    return DEFAULT_CATALOG_STALE_DAYS;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_CATALOG_STALE_DAYS;
}

export function getCatalogStaleThreshold(now = Date.now()) {
  const staleDays = getCatalogStaleDays();
  return new Date(now - staleDays * 24 * 60 * 60 * 1000);
}

/**
 * MongoDB query clause excluding external products whose lastSyncedAt
 * is older than the centralized staleness threshold.
 * Seed products and items without lastSyncedAt are retained.
 *
 * @param {number} [now]
 * @returns {object}
 */
export function buildStalenessQueryClause(now = Date.now()) {
  const staleThreshold = getCatalogStaleThreshold(now);
  return {
    $or: [
      { source: { $in: ["seed", null] } },
      { lastSyncedAt: { $exists: false } },
      { lastSyncedAt: null },
      { lastSyncedAt: { $gte: staleThreshold } },
    ],
  };
}

/**
 * Returns true if an external product's lastSyncedAt is older than
 * the centralized staleness threshold.
 *
 * @param {object} product
 * @param {number} [now]
 * @returns {boolean}
 */
export function isProductStale(product, now = Date.now()) {
  if (!product || typeof product !== "object") return false;
  if (!product.source || product.source === "seed") return false;
  if (!product.lastSyncedAt) return false;

  const syncedDate = product.lastSyncedAt instanceof Date
    ? product.lastSyncedAt
    : new Date(product.lastSyncedAt);

  if (Number.isNaN(syncedDate.getTime())) return false;
  return syncedDate.getTime() < getCatalogStaleThreshold(now).getTime();
}

/**
 * Returns the list of search queries to execute during catalog sync.
 * Can be overridden via SYNC_SEARCH_QUERIES env variable (comma-separated).
 *
 * @returns {string[]}
 */
export function getSyncQueries() {
  const envQueries = process.env.SYNC_SEARCH_QUERIES;
  if (envQueries && typeof envQueries === "string") {
    const parsed = envQueries
      .split(",")
      .map((q) => q.trim())
      .filter(Boolean);
    if (parsed.length > 0) {
      return parsed;
    }
  }
  return DEFAULT_SYNC_QUERIES;
}
