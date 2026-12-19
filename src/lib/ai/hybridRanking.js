import {
  hasCurrentProductImageEmbedding,
  PRODUCT_IMAGE_EMBEDDING_MODEL,
  PRODUCT_IMAGE_EMBEDDING_VERSION,
  PRODUCT_IMAGE_EMBEDDING_DIMENSIONS,
} from "./productImageEmbedding.js";
import { scoreProductMatch } from "./productMatching.js";

/**
 * Phase 4 — Hybrid Product Ranking Engine
 *
 * Combines structured visual attribute matching with multimodal image embedding similarity.
 *
 * Scoring formula (when embedding is available):
 *   Final Score = 0.60 * Attribute Score + 0.40 * Normalized Embedding Similarity
 *
 * Per-product fallback (when embedding is missing or invalid):
 *   Final Score = Attribute Score
 *
 * Architecture principles:
 * 1. Centralized weights: Stored in HYBRID_RANKING_WEIGHTS and sum to 1.0.
 * 2. Per-product granularity: Never applies an all-or-nothing cutoff; each catalog item
 *    is scored with hybrid precision if valid embeddings exist, or gracefully falls back.
 * 3. Range guarantee: All scores (attribute, embedding, final) are normalized strictly to [0, 1].
 * 4. Zero-magnitude resilience: Zero-norm or non-finite vectors gracefully fall back without producing NaN.
 * 5. Standalone & decoupled: Pure mathematical ranking logic without MongoDB or network calls.
 */

/**
 * Centralized weights for hybrid scoring.
 * Kept in a single frozen config to avoid hardcoded weights across files.
 */
export const HYBRID_RANKING_WEIGHTS = Object.freeze({
  attribute: 0.60,
  embedding: 0.40,
});

export const DEFAULT_HYBRID_RANKING_WEIGHTS = HYBRID_RANKING_WEIGHTS;

export const HYBRID_RANKING_WEIGHT_TOTAL = Object.freeze(
  Number((HYBRID_RANKING_WEIGHTS.attribute + HYBRID_RANKING_WEIGHTS.embedding).toFixed(6)),
);

/**
 * Cosine Similarity Normalization:
 *
 * Raw cosine similarity between two non-zero vectors ranges from -1.0 to +1.0.
 * We normalize raw cosine similarity to [0, 1] using the affine transformation:
 *   normalizedSimilarity = (cosine + 1) / 2
 *
 * Rationale:
 * 1. Monotonic & continuous: Maps the entire theoretical domain [-1, 1] smoothly to [0, 1].
 * 2. Semantic neutrality: Orthogonal vectors (cosine = 0, indicating unrelated visual styles)
 *    map to 0.5. Diametrically opposed features (-1) map to 0.0, and identical vectors (+1) map to 1.0.
 * 3. Preserves gradient: Unlike clamping negatives to 0 (which collapses all negative cosine
 *    values into 0.0 and loses distance differentiation), affine scaling preserves relative
 *    distances across the entire space.
 * 4. Boundary safety: Values are strictly clamped via Math.min(1, Math.max(0, ...)) to prevent
 *    floating-point inaccuracies from exceeding [0, 1].
 * 5. Zero-magnitude handling: Vectors with zero magnitude (norm <= 0) or containing non-finite
 *    numbers produce null rather than NaN, triggering graceful fallback.
 *
 * @param {number} cosine Raw cosine similarity in [-1, 1]
 * @returns {number|null} Normalized similarity in [0, 1], or null if input is non-finite
 */
export function normalizeCosineSimilarity(cosine) {
  if (typeof cosine !== "number" || !Number.isFinite(cosine)) {
    return null;
  }

  const clampedRaw = Math.min(1, Math.max(-1, cosine));
  const normalized = (clampedRaw + 1) / 2;
  return Math.min(1, Math.max(0, normalized));
}

/**
 * Computes raw cosine similarity between two numeric vectors.
 *
 * Cosine = dot(A, B) / (||A|| * ||B||)
 *
 * Returns null if vectors are invalid, mismatched in length, contain non-finite numbers,
 * or have zero magnitude (norm === 0), preventing NaN generation.
 *
 * @param {number[]} vecA
 * @param {number[]} vecB
 * @returns {number|null} Raw cosine in [-1, 1] or null if unavailable
 */
export function computeCosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB)) {
    return null;
  }

  if (vecA.length === 0 || vecA.length !== vecB.length) {
    return null;
  }

  let dotProduct = 0;
  let normASq = 0;
  let normBSq = 0;

  for (let i = 0; i < vecA.length; i++) {
    const a = vecA[i];
    const b = vecB[i];

    if (typeof a !== "number" || !Number.isFinite(a) || typeof b !== "number" || !Number.isFinite(b)) {
      return null;
    }

    dotProduct += a * b;
    normASq += a * a;
    normBSq += b * b;
  }

  if (normASq <= 0 || normBSq <= 0) {
    return null;
  }

  const magnitude = Math.sqrt(normASq) * Math.sqrt(normBSq);
  if (magnitude <= 0 || !Number.isFinite(magnitude)) {
    return null;
  }

  const cosine = dotProduct / magnitude;
  if (!Number.isFinite(cosine)) {
    return null;
  }

  return Math.min(1, Math.max(-1, cosine));
}

/**
 * Computes normalized cosine similarity [0, 1] between two vectors.
 *
 * @param {number[]} vecA
 * @param {number[]} vecB
 * @returns {number|null}
 */
export function computeNormalizedCosineSimilarity(vecA, vecB) {
  const raw = computeCosineSimilarity(vecA, vecB);
  if (raw === null) {
    return null;
  }
  return normalizeCosineSimilarity(raw);
}

/**
 * Combines attributeScore and embeddingSimilarity into a finalScore in [0, 1].
 *
 * Fallback behavior:
 * If embeddingSimilarity is null, undefined, or non-finite, finalScore = attributeScore.
 *
 * @param {{
 *   attributeScore: number,
 *   embeddingSimilarity?: number|null,
 *   weights?: typeof HYBRID_RANKING_WEIGHTS
 * }} input
 * @returns {number} finalScore in [0, 1]
 */
export function computeHybridScore({
  attributeScore,
  embeddingSimilarity,
  weights = HYBRID_RANKING_WEIGHTS,
}) {
  const hasValidAttr = typeof attributeScore === "number" && Number.isFinite(attributeScore);
  const normalizedAttr = hasValidAttr
    ? Math.min(1, Math.max(0, attributeScore))
    : 0;

  const hasValidEmb = typeof embeddingSimilarity === "number" && Number.isFinite(embeddingSimilarity);
  if (!hasValidEmb || embeddingSimilarity === null || embeddingSimilarity === undefined) {
    return normalizedAttr;
  }

  const normalizedEmb = Math.min(1, Math.max(0, embeddingSimilarity));
  const attrWeight = typeof weights?.attribute === "number" ? weights.attribute : HYBRID_RANKING_WEIGHTS.attribute;
  const embWeight = typeof weights?.embedding === "number" ? weights.embedding : HYBRID_RANKING_WEIGHTS.embedding;

  const combined = attrWeight * normalizedAttr + embWeight * normalizedEmb;
  return Math.min(1, Math.max(0, Number.isFinite(combined) ? combined : normalizedAttr));
}

/**
 * Validates a query / concept image embedding vector.
 *
 * Must be a non-empty array of length matching PRODUCT_IMAGE_EMBEDDING_DIMENSIONS,
 * containing only finite numbers, with non-zero magnitude.
 *
 * @param {unknown} conceptEmbedding
 * @param {number} [expectedDimensions=PRODUCT_IMAGE_EMBEDDING_DIMENSIONS]
 * @returns {boolean}
 */
export function isConceptEmbeddingValid(
  conceptEmbedding,
  expectedDimensions = PRODUCT_IMAGE_EMBEDDING_DIMENSIONS,
) {
  if (!Array.isArray(conceptEmbedding)) {
    return false;
  }

  if (conceptEmbedding.length === 0 || conceptEmbedding.length !== expectedDimensions) {
    return false;
  }

  let normSq = 0;
  for (let i = 0; i < conceptEmbedding.length; i++) {
    const val = conceptEmbedding[i];
    if (typeof val !== "number" || !Number.isFinite(val)) {
      return false;
    }
    normSq += val * val;
  }

  return normSq > 0 && Number.isFinite(normSq);
}

/**
 * Validates whether a product possesses a valid, current image embedding.
 *
 * Reuses the existing validity helper `hasCurrentProductImageEmbedding` from
 * the embedding service when available. Also supports decoupled mock objects
 * that satisfy all required embedding criteria (model, version, dimensions,
 * vector shape, finite numbers, and non-zero magnitude).
 *
 * @param {object} product
 * @returns {boolean}
 */
export function hasValidProductEmbedding(product) {
  if (!product || typeof product !== "object") {
    return false;
  }

  // 1. Check if it satisfies the embedding service predicate:
  if (hasCurrentProductImageEmbedding(product)) {
    let normSq = 0;
    for (let i = 0; i < product.imageEmbedding.length; i++) {
      normSq += product.imageEmbedding[i] * product.imageEmbedding[i];
    }
    return normSq > 0;
  }

  // 2. Validate against currently configured constants:
  if (
    product.embeddingModel !== PRODUCT_IMAGE_EMBEDDING_MODEL ||
    product.embeddingVersion !== PRODUCT_IMAGE_EMBEDDING_VERSION ||
    product.embeddingDimensions !== PRODUCT_IMAGE_EMBEDDING_DIMENSIONS ||
    !Array.isArray(product.imageEmbedding) ||
    product.imageEmbedding.length !== PRODUCT_IMAGE_EMBEDDING_DIMENSIONS
  ) {
    return false;
  }

  let normSq = 0;
  for (let i = 0; i < product.imageEmbedding.length; i++) {
    const val = product.imageEmbedding[i];
    if (typeof val !== "number" || !Number.isFinite(val)) {
      return false;
    }
    normSq += val * val;
  }

  return normSq > 0 && Number.isFinite(normSq);
}

/**
 * Determines whether embedding comparison is available between a product and concept vector.
 *
 * @param {object} product
 * @param {number[]} conceptEmbedding
 * @returns {boolean}
 */
export function isEmbeddingComparisonAvailable(product, conceptEmbedding) {
  if (!isConceptEmbeddingValid(conceptEmbedding)) {
    return false;
  }

  if (!hasValidProductEmbedding(product)) {
    return false;
  }

  return product.imageEmbedding.length === conceptEmbedding.length;
}

/**
 * Scores a single product using hybrid ranking or falls back to attribute-only.
 *
 * @param {{
 *   product: object,
 *   attributeScore: number,
 *   breakdown?: object,
 *   conceptEmbedding?: number[]|null,
 *   weights?: typeof HYBRID_RANKING_WEIGHTS
 * }} params
 * @returns {{
 *   product: object,
 *   attributeScore: number,
 *   embeddingSimilarity: number|null,
 *   finalScore: number,
 *   scoringMode: "hybrid" | "attributes",
 *   breakdown: object
 * }}
 */
export function scoreProductHybrid({
  product,
  attributeScore,
  breakdown = {},
  conceptEmbedding = null,
  weights = HYBRID_RANKING_WEIGHTS,
}) {
  const safeProduct = product && typeof product === "object" ? product : {};
  const safeAttrScore = typeof attributeScore === "number" && Number.isFinite(attributeScore)
    ? Math.min(1, Math.max(0, attributeScore))
    : 0;

  const embeddingAvailable = isEmbeddingComparisonAvailable(safeProduct, conceptEmbedding);

  if (embeddingAvailable) {
    const normalizedSimilarity = computeNormalizedCosineSimilarity(
      conceptEmbedding,
      safeProduct.imageEmbedding,
    );

    if (normalizedSimilarity !== null) {
      const finalScore = computeHybridScore({
        attributeScore: safeAttrScore,
        embeddingSimilarity: normalizedSimilarity,
        weights,
      });

      return {
        product: safeProduct,
        attributeScore: safeAttrScore,
        embeddingSimilarity: normalizedSimilarity,
        finalScore,
        scoringMode: "hybrid",
        breakdown,
      };
    }
  }

  // Graceful fallback to attribute-only
  return {
    product: safeProduct,
    attributeScore: safeAttrScore,
    embeddingSimilarity: null,
    finalScore: safeAttrScore,
    scoringMode: "attributes",
    breakdown,
  };
}

/**
 * Computes a summary of scoring modes for a set of ranked results.
 *
 * @param {Array<{ scoringMode: string }>} rankedResults
 * @returns {{
 *   hybridCount: number,
 *   attributeOnlyCount: number,
 *   overallMode: "hybrid" | "attributes"
 * }}
 */
export function getHybridRankingSummary(rankedResults = []) {
  if (!Array.isArray(rankedResults)) {
    return {
      hybridCount: 0,
      attributeOnlyCount: 0,
      overallMode: "attributes",
    };
  }

  let hybridCount = 0;
  let attributeOnlyCount = 0;

  for (const result of rankedResults) {
    if (result?.scoringMode === "hybrid") {
      hybridCount += 1;
    } else {
      attributeOnlyCount += 1;
    }
  }

  return {
    hybridCount,
    attributeOnlyCount,
    overallMode: hybridCount > 0 ? "hybrid" : "attributes",
  };
}

/**
 * Ranking fairness with mixed coverage:
 *
 * In a catalog with partial embedding coverage, unindexed products must remain directly
 * comparable to indexed products in a single unified ranking list.
 *
 * Design decision:
 * For products without valid embeddings, we apply the plain fallback rule:
 *   finalScore = attributeScore
 *
 * Rationale & Fairness:
 * Both attributeScore and normalizedEmbeddingSimilarity are normalized to [0, 1].
 * Because the hybrid weights sum to 1.0 (0.60 + 0.40 = 1.0), the hybrid score is a convex
 * combination of two [0, 1] signals, occupying the exact same scale as attributeScore.
 * Unindexed products are scored purely on their verified structured signals rather than being
 * artificially penalized with zero for unindexed embeddings (which would depress scores by 40%)
 * or artificially boosted.
 *
 * Deterministic sorting:
 * 1. Primary: finalScore descending.
 * 2. Secondary (tie-breaker): attributeScore descending.
 * 3. Tertiary (tie-breaker): stable identifier (product ID or name) ascending.
 *
 * Trade-off:
 * Unindexed products do not undergo visual fine-tuning, so an unindexed product with high
 * attribute overlap retains its raw attribute score, whereas an indexed product's score is
 * refined by visual similarity (which may either lift or temper it). As catalog indexing
 * completes, all products naturally graduate to hybrid scoring.
 *
 * @param {Array<object>} items Candidates or products to rank
 * @param {number[]|null} [conceptEmbedding=null] Query concept vector
 * @param {object} [options={}] Optional configuration (weights, requestedAttributes)
 * @returns {Array<{
 *   product: object,
 *   attributeScore: number,
 *   embeddingSimilarity: number|null,
 *   finalScore: number,
 *   scoringMode: "hybrid" | "attributes",
 *   breakdown: object
 * }>}
 */
export function rankProductsHybrid(items = [], conceptEmbedding = null, options = {}) {
  if (!Array.isArray(items)) {
    const empty = [];
    empty.summary = getHybridRankingSummary([]);
    return empty;
  }

  const weights = options.weights || HYBRID_RANKING_WEIGHTS;
  const requestedAttributes = options.requestedAttributes || options.attributes || null;

  const seenProducts = new Set();
  const scoredList = [];

  for (const item of items) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const product = item.product && typeof item.product === "object" ? item.product : item;
    const identity = product._id?.toString?.() || product.id || `${product.name || "unknown"}-${product.brand || "unknown"}`;
    if (!identity || seenProducts.has(identity)) {
      continue;
    }
    seenProducts.add(identity);

    let attributeScore = item.attributeScore;
    let breakdown = item.breakdown;

    if (attributeScore === undefined && requestedAttributes) {
      const matchResult = scoreProductMatch(requestedAttributes, product);
      attributeScore = matchResult.score;
      breakdown = matchResult.breakdown;
    } else if (attributeScore === undefined) {
      attributeScore = 0;
      breakdown = breakdown || {};
    }

    const scored = scoreProductHybrid({
      product,
      attributeScore,
      breakdown: breakdown || {},
      conceptEmbedding,
      weights,
    });

    scoredList.push(scored);
  }

  // Deterministic sorting:
  // 1. finalScore descending
  // 2. attributeScore descending
  // 3. identifier / name ascending
  scoredList.sort((left, right) => {
    if (right.finalScore !== left.finalScore) {
      return right.finalScore - left.finalScore;
    }
    if (right.attributeScore !== left.attributeScore) {
      return right.attributeScore - left.attributeScore;
    }
    const idLeft = left.product?._id?.toString?.() || left.product?.id || left.product?.name || "";
    const idRight = right.product?._id?.toString?.() || right.product?.id || right.product?.name || "";
    return String(idLeft).localeCompare(String(idRight));
  });

  scoredList.summary = getHybridRankingSummary(scoredList);
  return scoredList;
}

/**
 * Builds a complete hybrid ranking result with metadata and summary.
 *
 * @param {Array<object>} items
 * @param {number[]|null} [conceptEmbedding=null]
 * @param {object} [options={}]
 * @returns {{
 *   count: number,
 *   overallMode: "hybrid" | "attributes",
 *   hybridCount: number,
 *   attributeOnlyCount: number,
 *   results: Array<object>
 * }}
 */
export function buildHybridRankingSummary(items = [], conceptEmbedding = null, options = {}) {
  const results = rankProductsHybrid(items, conceptEmbedding, options);
  const summary = getHybridRankingSummary(results);

  return {
    count: results.length,
    overallMode: summary.overallMode,
    hybridCount: summary.hybridCount,
    attributeOnlyCount: summary.attributeOnlyCount,
    results,
  };
}
