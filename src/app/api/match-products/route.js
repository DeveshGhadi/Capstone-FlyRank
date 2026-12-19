import { normalizeVisualAttributes, visualAttributesSchema } from "../../../lib/ai/visualAttributesSchema.js";
import { rankProductsHybrid } from "../../../lib/ai/hybridRanking.js";
import { rankProductsByMatch } from "../../../lib/ai/productMatching.js";
import { createProductImageEmbedding } from "../../../lib/ai/productImageEmbedding.js";
import { Product } from "../../../models/Product.js";
import { buildOutboundUrl, isDemoProduct, isPlaceholderUrl } from "../../../lib/products/affiliate.js";
import { buildStalenessQueryClause, isProductStale } from "../../../lib/products/syncConfig.js";

const DEFAULT_RESULT_LIMIT = 6;
const MAX_RESULT_LIMIT = 24;

/**
 * Maximum number of candidate products loaded from MongoDB for in-memory scoring.
 * Prevents memory exhaustion as catalog grows with external multi-store ingestion.
 */
export const MAX_CANDIDATE_LIMIT = Number(process.env.MATCH_PRODUCTS_MAX_CANDIDATES) || 300;

/**
 * Product projection for the catalog query.
 *
 * Includes embedding fields so that hybrid scoring can compare the concept
 * image embedding against each product's precomputed image embedding without
 * generating any new product embeddings at request time.
 *
 * Keeps all embedding vectors strictly server-side (see serializeProduct).
 */
const productProjection = {
  name: 1,
  category: 1,
  brand: 1,
  price: 1,
  currency: 1,
  image: 1,
  colors: 1,
  patterns: 1,
  clothingType: 1,
  styleTags: 1,
  productUrl: 1,
  purchaseUrl: 1,
  source: 1,
  store: 1,
  availability: 1,
  isDemo: 1,
  lastSyncedAt: 1,
  createdAt: 1,
  updatedAt: 1,
  // Embedding fields — required for hybrid cosine similarity comparison.
  // These are NEVER forwarded to the client (see serializeProduct).
  imageEmbedding: 1,
  embeddingModel: 1,
  embeddingVersion: 1,
  embeddingDimensions: 1,
  embeddingSourceUrl: 1,
  embeddingSourceHash: 1,
  embeddingIndexedAt: 1,
};

function getResultLimit(searchParams) {
  const rawLimit = searchParams.get("limit");
  if (rawLimit === null) return DEFAULT_RESULT_LIMIT;

  const limit = Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_RESULT_LIMIT) {
    return null;
  }

  return limit;
}

function hasMatchSignals(attributes) {
  return Object.values(attributes).some((values) => values.length > 0);
}

/**
 * Builds the MongoDB candidate query to push filtering down to the database layer:
 * - Excludes out_of_stock products.
 * - Allows "in_stock" and "unknown" (unknown treated as lower-confidence without score penalty).
 * - Enforces INR currency strictly (or legacy seed products where currency is default/null).
 * - Ensures valid price, image URL, and destination link are present.
 * - Enforces optional catalog staleness threshold if configured.
 *
 * @returns {object} MongoDB query filter object
 */
export function buildCandidateQuery() {
  const query = {
    // 1. Availability: exclude out_of_stock
    availability: { $ne: "out_of_stock" },

    // 2. Currency: INR only
    currency: { $in: ["INR", null] },

    // 3. Price: finite, non-negative number
    price: { $exists: true, $type: "number", $gte: 0 },

    // 4. Image: present and non-empty string
    image: { $exists: true, $type: "string", $ne: "" },

    // 5. Destination URL: at least one valid external link
    $or: [
      { productUrl: { $exists: true, $type: "string", $ne: "" } },
      { purchaseUrl: { $exists: true, $type: "string", $ne: "" } },
    ],
  };

  const andClauses = [buildStalenessQueryClause()];

  // Never serve demo/mock items in production builds
  if (process.env.NODE_ENV === "production") {
    andClauses.push({
      isDemo: { $ne: true },
      source: { $nin: ["mock", "demo-feed"] },
    });
  }

  query.$and = andClauses;

  return query;
}

/**
 * Validates in-memory candidate suitability (guarding against malformed records or unit-test stubs).
 *
 * @param {object} product
 * @returns {boolean}
 */
export function isCandidateEligible(product) {
  if (!product || typeof product !== "object") return false;
  if (process.env.NODE_ENV === "production" && isDemoProduct(product)) return false;
  if (product.availability === "out_of_stock") return false;
  if (isProductStale(product)) return false;
  if (product.currency && product.currency !== "INR") return false;
  if (typeof product.price !== "number" || !Number.isFinite(product.price) || product.price < 0) return false;
  if (!product.image || typeof product.image !== "string" || !product.image.trim()) return false;
  const link = product.purchaseUrl || product.productUrl;
  if (!link || typeof link !== "string" || !link.trim()) return false;
  return true;
}

/**
 * Serializes a product document for the API response.
 *
 * Preserves all existing Phase 4 fields and additively injects Phase 5 fields needed by the UI:
 * source, store, price, currency, imageUrl, purchaseUrl, availability, lastSyncedAt.
 *
 * Embedding vectors and internal metadata are intentionally omitted to avoid
 * exposing large payloads or internal implementation details to the client.
 *
 * @param {object} product
 * @returns {object}
 */
export function serializeProduct(product) {
  const id = product._id?.toString?.() ?? product.id;
  const source = product.source || "seed";
  const rawStore = typeof product.store === "string" && product.store.trim() ? product.store.trim() : null;
  const rawPurchaseUrl = typeof product.purchaseUrl === "string" && product.purchaseUrl.trim()
    ? product.purchaseUrl.trim()
    : null;
  const rawDestination = rawPurchaseUrl || (typeof product.productUrl === "string" ? product.productUrl.trim() : null);

  // Seed products without a store or real purchaseUrl, or any product with a placeholder URL
  // (e.g. example.com), must not expose a buy/outbound link.
  const hasRealBuyLink =
    Boolean(rawStore) &&
    Boolean(rawDestination) &&
    !isPlaceholderUrl(rawDestination) &&
    (source !== "seed" || (Boolean(rawPurchaseUrl) && !isPlaceholderUrl(rawPurchaseUrl)));

  return {
    // ── Existing Phase 4 fields (preserved without changes) ───────────
    id,
    name: product.name,
    category: product.category,
    brand: product.brand,
    price: product.price,
    image: product.image,
    colors: product.colors,
    patterns: product.patterns,
    clothingType: product.clothingType,
    styleTags: product.styleTags,
    productUrl: product.productUrl,
    createdAt: product.createdAt instanceof Date
      ? product.createdAt.toISOString()
      : product.createdAt,
    updatedAt: product.updatedAt instanceof Date
      ? product.updatedAt.toISOString()
      : product.updatedAt,

    // ── Phase 5 additive fields ───────────────────────────────────────
    source,
    store: rawStore,
    currency: product.currency || "INR",
    imageUrl: product.image,
    // Route all valid outbound clicks through /api/out?id=<productId> (server-side redirect).
    // The raw purchaseUrl is never sent to the client — the server looks it up by ID,
    // validates it against the outbound domain allowlist, logs the click, and redirects.
    purchaseUrl: hasRealBuyLink ? buildOutboundUrl(id) : null,
    availability: product.availability || "in_stock",
    isDemo: isDemoProduct(product),
    lastSyncedAt: product.lastSyncedAt instanceof Date
      ? product.lastSyncedAt.toISOString()
      : (product.lastSyncedAt ?? null),
  };
}

/**
 * Source Diversity Filter:
 *
 * Prevents any single store/merchant from occupying every slot in top recommendation results
 * when products from multiple stores are available.
 *
 * Rules:
 * 1. Condition: Only applied if MORE THAN ONE distinct store exists among matching candidates.
 *    If all candidates originate from a single store (e.g. only seed products or single merchant),
 *    diversity capping is skipped to prevent artificially truncating recommendations.
 * 2. Deterministic greedy allocation:
 *    - Iterates candidates in strictly descending rank order (highest finalScore first, then
 *      attributeScore, then deterministic identifier tie-breaker).
 *    - Allocates at most `maxPerStore` slots per store (default: Math.max(2, Math.ceil(limit / 2))).
 *    - For example, with limit=6, at most 3 items from any single store are placed in initial slots.
 * 3. Backfill guarantee:
 *    - If other stores have fewer matching items and cannot fill `limit` slots, deferred items
 *      from the capped store are backfilled in rank order so the user receives up to `limit`
 *      relevant results while ensuring diverse stores received guaranteed top-slot representation.
 *
 * @param {Array<{ product: object, finalScore: number, attributeScore: number, embeddingSimilarity: number|null, breakdown: object }>} rankedItems
 * @param {number} limit
 * @param {number} [maxPerStoreOverride]
 * @returns {Array<object>}
 */
export function applySourceDiversity(rankedItems, limit, maxPerStoreOverride) {
  if (!Array.isArray(rankedItems) || rankedItems.length === 0 || limit <= 0) {
    return [];
  }

  // Filter candidates with positive match signal
  const eligible = rankedItems.filter((item) => item.attributeScore > 0);
  if (eligible.length <= limit) {
    return eligible;
  }

  const getStoreKey = (item) => {
    const raw = item.product?.store || item.product?.brand || item.product?.source || "AuraFit";
    return String(raw).trim().toLowerCase();
  };

  const distinctStores = new Set(eligible.map(getStoreKey));

  // If only one store exists in the entire matched set, diversity cap cannot apply
  if (distinctStores.size <= 1) {
    return eligible.slice(0, limit);
  }

  // Maximum items any single store can occupy before other stores are considered
  const maxPerStore = maxPerStoreOverride || Math.max(2, Math.ceil(limit / 2));

  const selected = [];
  const deferred = [];
  const storeCounts = new Map();

  for (const item of eligible) {
    if (selected.length >= limit) break;

    const storeKey = getStoreKey(item);
    const count = storeCounts.get(storeKey) || 0;

    if (count < maxPerStore) {
      storeCounts.set(storeKey, count + 1);
      selected.push(item);
    } else {
      deferred.push(item);
    }
  }

  // Backfill up to `limit` from deferred items if other stores didn't have enough candidates
  if (selected.length < limit && deferred.length > 0) {
    const needed = limit - selected.length;
    selected.push(...deferred.slice(0, needed));
  }

  return selected;
}

/**
 * Extracts a concept image source string from the request body.
 *
 * Accepts:
 *   - A plain data URL string: body.conceptImage = "data:image/jpeg;base64,..."
 *   - An object with a dataUrl property: body.conceptImage = { dataUrl: "data:image/jpeg;base64,..." }
 *
 * Returns null when conceptImage is absent or falsy.
 * Returns a validation error string when the shape is recognisably wrong.
 */
function extractConceptImageSource(body) {
  const raw = body.conceptImage;

  if (raw === undefined || raw === null || raw === "") {
    return { source: null, error: null };
  }

  if (typeof raw === "string") {
    return { source: raw, error: null };
  }

  if (typeof raw === "object" && !Array.isArray(raw)) {
    const dataUrl = raw.dataUrl;
    if (typeof dataUrl === "string" && dataUrl.length > 0) {
      return { source: dataUrl, error: null };
    }
    return {
      source: null,
      error: "conceptImage.dataUrl must be a non-empty string when conceptImage is an object.",
    };
  }

  return {
    source: null,
    error: "conceptImage must be a data URL string or an object with a dataUrl property.",
  };
}

/**
 * Creates the POST handler for /api/match-products with injectable dependencies.
 *
 * This factory enables unit testing without live MongoDB or embedding provider
 * connections by allowing the caller to supply stub implementations of the two
 * I/O boundaries:
 *   - deps.findProducts(query, options)     — replaces Product.find
 *   - deps.generateEmbedding(imageSource)   — replaces createProductImageEmbedding
 *
 * In production the exported `POST` binding calls this factory with the real
 * implementations. Tests pass lightweight stubs.
 *
 * @param {{
 *   findProducts: (query: object, options: object) => Promise<object[]>,
 *   generateEmbedding: (imageSource: string) => Promise<{ embedding: number[], sourceHash: string }>
 * }} deps
 * @returns {(request: Request) => Promise<Response>}
 */
export function createMatchProductsHandler(deps) {
  const { findProducts, generateEmbedding } = deps;

  return async function handler(request) {
    // ── 1. Parse request body ─────────────────────────────────────────────
    let body;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "The request body must be valid JSON." },
        { status: 400 },
      );
    }

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return Response.json(
        { error: "The request body must be a JSON object." },
        { status: 400 },
      );
    }

    // ── 2. Validate visual attributes ─────────────────────────────────────
    if (body.attributes === undefined || body.attributes === null) {
      return Response.json(
        { error: "Visual attributes are required." },
        { status: 400 },
      );
    }

    if (typeof body.attributes !== "object" || Array.isArray(body.attributes)) {
      return Response.json(
        { error: "Visual attributes must be an object." },
        { status: 400 },
      );
    }

    const parsedAttributes = visualAttributesSchema.safeParse(body.attributes);
    if (!parsedAttributes.success) {
      return Response.json(
        { error: "The provided visual attributes are invalid." },
        { status: 400 },
      );
    }

    // ── 3. Validate optional concept image ───────────────────────────────
    const { source: conceptImageSource, error: conceptImageError } =
      extractConceptImageSource(body);

    if (conceptImageError) {
      return Response.json({ error: conceptImageError }, { status: 400 });
    }

    // ── 4. Validate query-string parameters ──────────────────────────────
    const limit = getResultLimit(new URL(request.url).searchParams);
    if (limit === null) {
      return Response.json(
        { error: `The limit must be an integer between 1 and ${MAX_RESULT_LIMIT}.` },
        { status: 400 },
      );
    }

    // ── 5. Early-exit when there are no structured match signals ─────────
    const attributes = normalizeVisualAttributes(parsedAttributes.data);
    if (!hasMatchSignals(attributes)) {
      return Response.json({
        count: 0,
        products: [],
        matchingMode: "attributes",
      });
    }

    // ── 6. Retrieve product catalog with candidate performance limits ────
    let rawCatalog;
    const candidateQuery = buildCandidateQuery();
    const queryOptions = {
      projection: productProjection,
      sort: { name: 1, _id: 1 },
      limit: MAX_CANDIDATE_LIMIT,
    };

    try {
      rawCatalog = await findProducts(candidateQuery, queryOptions);
    } catch (error) {
      console.error("[/api/match-products] Product catalog query failed", {
        name: error instanceof Error ? error.name : "UnknownError",
      });

      return Response.json(
        { error: "The product catalog is temporarily unavailable." },
        { status: 503 },
      );
    }

    // Filter in-memory to guarantee only valid, in-stock/unknown, INR candidates participate in scoring
    const catalog = Array.isArray(rawCatalog)
      ? rawCatalog.filter(isCandidateEligible)
      : [];

    // ── 7. Structured attribute matching ─────────────────────────────────
    // Pre-score all products via structured matching so that rankProductsHybrid
    // receives ready-made attributeScore + breakdown pairs, avoiding a second
    // pass over the catalog inside the ranking engine.
    const attributeRanked = rankProductsByMatch(attributes, catalog);

    // ── 8. Concept image embedding (optional) ────────────────────────────
    // Only the user's concept image requires a new embedding at request time.
    // Product embeddings must already exist in the catalog — this endpoint
    // never generates or updates product embeddings.
    let conceptEmbedding = null;

    if (conceptImageSource) {
      try {
        const { embedding } = await generateEmbedding(conceptImageSource);
        conceptEmbedding = embedding;
      } catch (error) {
        // Non-fatal: log and fall back to structured-only matching.
        console.error(
          "[/api/match-products] Concept image embedding generation failed, falling back to structured matching",
          { name: error instanceof Error ? error.name : "UnknownError" },
        );
      }
    }

    // ── 9. Hybrid ranking & source diversity ──────────────────────────────
    try {
      const hybridRanked = rankProductsHybrid(attributeRanked, conceptEmbedding);

      const summary = hybridRanked.summary;
      const matchingMode = summary?.overallMode ?? (conceptEmbedding ? "hybrid" : "attributes");

      // Apply source diversity cap (prevents single merchant monopolization when multiple stores exist)
      const diverseRanked = applySourceDiversity(hybridRanked, limit);

      const products = diverseRanked.map((result) => ({
        product: serializeProduct(result.product),
        attributeScore: result.attributeScore,
        embeddingSimilarity: result.embeddingSimilarity,
        finalScore: result.finalScore,
        breakdown: result.breakdown,
      }));

      return Response.json({
        count: products.length,
        products,
        matchingMode,
      });
    } catch (error) {
      console.error("[/api/match-products] Product matching failed", {
        name: error instanceof Error ? error.name : "UnknownError",
      });

      return Response.json(
        { error: "Unable to match products for the provided attributes." },
        { status: 500 },
      );
    }
  };
}

/**
 * Production POST handler — wired to live MongoDB and OpenRouter embedding provider.
 * Supports dual signature (query, options) or single-object options for compatibility.
 */
export const POST = createMatchProductsHandler({
  findProducts: (queryOrOptions, maybeOptions) => {
    if (maybeOptions !== undefined) {
      return Product.find(queryOrOptions, maybeOptions);
    }
    const query = queryOrOptions?.query || {};
    return Product.find(query, queryOrOptions);
  },
  generateEmbedding: createProductImageEmbedding,
});