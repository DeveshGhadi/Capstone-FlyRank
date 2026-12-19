import { buildOutboundUrl, isDemoProduct, isPlaceholderUrl } from "./affiliate.js";

export const SESSION_STORAGE_KEY = "aurafit-vibe-session";

const MATCH_BREAKDOWN_KEYS = [
  "clothing",
  "color",
  "style",
  "pattern",
  "occasion",
  "season",
];

const VALID_AVAILABILITIES = new Set(["in_stock", "out_of_stock", "unknown"]);

/**
 * Compacts product recommendation results down to only the fields needed
 * by the UI cards for safe, bounded localStorage persistence.
 *
 * Strips embeddings, raw provider payloads, and secrets while preserving
 * Phase 5 fields (`store`, `currency`, `availability`, `purchaseUrl`,
 * `imageUrl`, `lastSyncedAt`, `isDemo`, `source`) and gracefully handling
 * legacy pre-Phase-5 session objects.
 *
 * @param {Array<object>|null|undefined} results
 * @returns {Array<object>|null}
 */
export function compactProductRecommendations(results) {
  if (!Array.isArray(results)) return null;

  return results.flatMap((result) => {
    const product = result?.product;
    if (!product || (typeof product.id !== "string" && typeof product.id !== "number") || typeof product.name !== "string") {
      return [];
    }

    const id = String(product.id).trim();
    if (!id) return [];

    const breakdown = Object.fromEntries(
      MATCH_BREAKDOWN_KEYS.map((key) => {
        const value = result.breakdown?.[key];
        return [key, Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0];
      }),
    );

    const rawImage =
      typeof product.imageUrl === "string" && product.imageUrl.trim()
        ? product.imageUrl
        : typeof product.image === "string"
          ? product.image
          : "";

    const safeImageUrl =
      rawImage && !rawImage.startsWith("data:")
        ? rawImage.slice(0, 2048)
        : "";

    const store =
      typeof product.store === "string" && product.store.trim()
        ? product.store.trim()
        : null;

    const currency =
      typeof product.currency === "string" && product.currency.trim().length === 3
        ? product.currency.trim().toUpperCase()
        : "INR";

    const availability = VALID_AVAILABILITIES.has(product.availability)
      ? product.availability
      : "in_stock";

    const rawPurchaseUrl =
      typeof product.purchaseUrl === "string" && product.purchaseUrl.trim()
        ? product.purchaseUrl.trim()
        : null;

    const outboundLink =
      store && rawPurchaseUrl && !isPlaceholderUrl(rawPurchaseUrl)
        ? rawPurchaseUrl.startsWith("/api/out")
          ? rawPurchaseUrl
          : buildOutboundUrl(id)
        : null;

    let lastSyncedAt = null;
    if (product.lastSyncedAt instanceof Date && !Number.isNaN(product.lastSyncedAt.getTime())) {
      lastSyncedAt = product.lastSyncedAt.toISOString();
    } else if (typeof product.lastSyncedAt === "string" && product.lastSyncedAt.trim()) {
      const parsedDate = new Date(product.lastSyncedAt);
      if (!Number.isNaN(parsedDate.getTime())) {
        lastSyncedAt = parsedDate.toISOString();
      }
    }

    const source =
      typeof product.source === "string" && product.source.trim()
        ? product.source.trim()
        : "seed";

    return [{
      product: {
        id,
        name: product.name,
        brand: typeof product.brand === "string" ? product.brand : "",
        imageUrl: safeImageUrl,
        price: Number.isFinite(product.price) ? product.price : null,
        currency,
        store,
        availability,
        purchaseUrl: outboundLink,
        source,
        isDemo: isDemoProduct({ isDemo: product.isDemo, source }),
        lastSyncedAt,
      },
      attributeScore: Number.isFinite(result.attributeScore)
        ? Math.min(1, Math.max(0, result.attributeScore))
        : 0,
      embeddingSimilarity: Number.isFinite(result.embeddingSimilarity)
        ? Math.min(1, Math.max(0, result.embeddingSimilarity))
        : null,
      finalScore: Number.isFinite(result.finalScore)
        ? Math.min(1, Math.max(0, result.finalScore))
        : Number.isFinite(result.attributeScore)
          ? Math.min(1, Math.max(0, result.attributeScore))
          : 0,
      breakdown,
    }];
  });
}

/**
 * Reads and normalizes persisted products & selectedConceptId from localStorage.
 * Handles missing storage, corrupt JSON, and legacy pre-Phase-5 sessions safely.
 *
 * @returns {{ products?: Array<object>|null, selectedConceptId?: string|null }}
 */
export function readStoredSession() {
  if (typeof window === "undefined") return {};

  try {
    const savedSession = localStorage.getItem(SESSION_STORAGE_KEY);
    if (!savedSession) return {};

    const parsed = JSON.parse(savedSession);
    if (!parsed || typeof parsed !== "object") return {};

    return {
      products: Array.isArray(parsed.products)
        ? compactProductRecommendations(parsed.products)
        : null,
      selectedConceptId: typeof parsed.selectedConceptId === "string"
        ? parsed.selectedConceptId
        : null,
    };
  } catch {
    return {};
  }
}
