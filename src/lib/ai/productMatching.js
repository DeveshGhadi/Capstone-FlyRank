import {
  normalizeAttributeList,
  normalizeVisualAttributeSet,
  normalizeProductAttributeSet,
} from "./attributeNormalization.js";

/**
 * Centralized product-match configuration for Phase 4.
 *
 * This module intentionally stays server-safe and framework-independent.
 * It defines the score contract and the attribute-to-product-field mapping
 * used by future product-recommendation logic without querying MongoDB or
 * coupling the logic to React or route handlers.
 */

export const PRODUCT_MATCHING_WEIGHTS = Object.freeze({
  clothing: 0.25,
  color: 0.2,
  style: 0.2,
  pattern: 0.15,
  occasion: 0.1,
  season: 0.1,
});

export const PRODUCT_MATCHING_WEIGHT_TOTAL = Object.values(
  PRODUCT_MATCHING_WEIGHTS,
).reduce((sum, value) => sum + value, 0);

export const PRODUCT_MATCHING_ATTRIBUTE_ORDER = Object.freeze([
  "clothing",
  "color",
  "style",
  "pattern",
  "occasion",
  "season",
]);

/**
 * Explicit field mapping between Phase 3 visual attributes and Phase 2 product fields.
 *
 * This keeps Product.js unchanged while making the downstream mapping clear and reusable.
 */
export const PRODUCT_FIELD_MAPPING = Object.freeze({
  colors: {
    requested: "colors",
    product: "colors",
    description: "Palette color overlap between requested vibe colors and product.colors.",
  },
  clothing: {
    requested: "clothing",
    product: ["clothingType", "category"],
    description: "Garment overlap between requested clothing descriptors and product clothingType/category values.",
  },
  patterns: {
    requested: "patterns",
    product: "patterns",
    description: "Pattern overlap between requested pattern descriptors and product.patterns.",
  },
  style: {
    requested: "style",
    product: "styleTags",
    description: "Aesthetic overlap between requested style tags and product.styleTags.",
  },
  occasion: {
    requested: "occasion",
    product: "styleTags",
    description: "Occasion overlap between requested occasion descriptors and product.styleTags.",
  },
  season: {
    requested: "season",
    product: "styleTags",
    description: "Season overlap between requested season descriptors and product.styleTags.",
  },
});

/**
 * Match score contract:
 *   0.0 = no match
 *   1.0 = perfect structured attribute match
 */
export const MATCH_SCORE_CONTRACT = Object.freeze({
  min: 0,
  max: 1,
  description: "Normalized product-match score based on weighted overlap between request and candidate attributes.",
});

function normalizeStringArray(value) {
  return normalizeAttributeList(value);
}

/**
 * Returns a normalized list without duplicates while preserving order.
 * @param {string[] | string | undefined | null} values
 * @returns {string[]}
 */
export function normalizeMatchValues(values) {
  const seen = new Set();
  const result = [];

  for (const item of normalizeStringArray(values)) {
    if (!seen.has(item)) {
      seen.add(item);
      result.push(item);
    }
  }

  return result;
}

/**
 * Computes overlap ratio for a requested attribute list and a candidate product attribute list.
 *
 * Example contract:
 *   matched requested values / requested values
 *
 * If the requested attribute list is empty, the ratio is treated as 0.0 because there is
 * no meaningful structured signal to match.
 *
 * @param {string[] | string | undefined | null} requestedValues
 * @param {string[] | string | undefined | null} candidateValues
 * @returns {number}
 */
export function computeAttributeMatchRatio(requestedValues, candidateValues) {
  const requested = normalizeMatchValues(requestedValues);
  const candidate = normalizeMatchValues(candidateValues);

  if (requested.length === 0) {
    return 0;
  }

  const matchedCount = requested.filter((value) => candidate.includes(value)).length;
  return matchedCount / requested.length;
}

/**
 * Maps a product record into a reusable product-candidate shape for the future match API.
 *
 * This uses the current schema terms without altering the database shape.
 * For style/occasion/season matching, product.styleTags is treated as the shared source field.
 *
 * @param {object} product
 * @returns {{ colors: string[], clothing: string[], patterns: string[], style: string[], occasion: string[], season: string[] }}
 */
export function buildProductMatchCandidate(product = {}) {
  return normalizeProductAttributeSet(product);
}

/**
 * Returns a single weighted product score from 0.0 to 1.0.
 *
 * Each attribute contribution is computed separately and then aggregated using the
 * configured weights. This is intentionally deterministic and does not query any database.
 *
 * @param {import("../../../types/visualAttributes").VisualAttributes} requestedAttributes
 * @param {object} product
 * @returns {{
 *   score: number,
 *   weights: typeof PRODUCT_MATCHING_WEIGHTS,
 *   breakdown: { clothing: number, color: number, style: number, pattern: number, occasion: number, season: number },
 * }}
 */
export function scoreProductMatch(requestedAttributes, product) {
  const safeRequested = requestedAttributes && typeof requestedAttributes === "object"
    ? requestedAttributes
    : {};

  const normalizedRequested = normalizeVisualAttributeSet(safeRequested);
  const productCandidate = buildProductMatchCandidate(product);

  const breakdown = {
    clothing: computeAttributeMatchRatio(normalizedRequested.clothing, productCandidate.clothing),
    color: computeAttributeMatchRatio(normalizedRequested.colors, productCandidate.colors),
    style: computeAttributeMatchRatio(normalizedRequested.style, productCandidate.style),
    pattern: computeAttributeMatchRatio(normalizedRequested.patterns, productCandidate.patterns),
    occasion: computeAttributeMatchRatio(normalizedRequested.occasion, productCandidate.occasion),
    season: computeAttributeMatchRatio(normalizedRequested.season, productCandidate.season),
  };

  const score = (
    breakdown.clothing * PRODUCT_MATCHING_WEIGHTS.clothing +
    breakdown.color * PRODUCT_MATCHING_WEIGHTS.color +
    breakdown.style * PRODUCT_MATCHING_WEIGHTS.style +
    breakdown.pattern * PRODUCT_MATCHING_WEIGHTS.pattern +
    breakdown.occasion * PRODUCT_MATCHING_WEIGHTS.occasion +
    breakdown.season * PRODUCT_MATCHING_WEIGHTS.season
  );

  const normalizedScore = Math.min(1, Math.max(0, Number.isFinite(score) ? score : 0));

  return {
    score: normalizedScore,
    weightTotal: PRODUCT_MATCHING_WEIGHT_TOTAL,
    weights: PRODUCT_MATCHING_WEIGHTS,
    breakdown,
  };
}

/**
 * Rank a product list by the weighted structured attribute match.
 *
 * Returns a list of objects shaped for future API/UI consumption:
 *   { product, attributeScore, breakdown }
 *
 * @param {import("../../../types/visualAttributes").VisualAttributes | object | null} requestedAttributes
 * @param {Array<object>} products
 * @returns {Array<{ product: object, attributeScore: number, breakdown: Record<string, number> }>} 
 */
export function rankProductsByMatch(requestedAttributes, products = []) {
  if (!Array.isArray(products)) {
    return [];
  }

  const seenProducts = new Set();
  const ranked = [];

  for (const product of products) {
    if (!product || typeof product !== "object") {
      continue;
    }

    const identity = product._id?.toString?.() || product.id || `${product.name || "unknown"}-${product.brand || "unknown"}`;
    if (!identity || seenProducts.has(identity)) {
      continue;
    }

    seenProducts.add(identity);

    const safeProduct = { ...product };
    const result = scoreProductMatch(requestedAttributes, safeProduct);

    ranked.push({
      product: safeProduct,
      attributeScore: Number.isFinite(result.score) ? Math.min(1, Math.max(0, result.score)) : 0,
      breakdown: result.breakdown,
    });
  }

  return ranked.sort((left, right) => right.attributeScore - left.attributeScore);
}

export function buildProductMatchSummary(requestedAttributes, products = []) {
  const ranked = rankProductsByMatch(requestedAttributes, products);

  return {
    requestedAttributes: normalizeVisualAttributeSet(requestedAttributes || {}),
    count: ranked.length,
    results: ranked,
  };
}
