import test, { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  HYBRID_RANKING_WEIGHTS,
  HYBRID_RANKING_WEIGHT_TOTAL,
  computeCosineSimilarity,
  normalizeCosineSimilarity,
  computeNormalizedCosineSimilarity,
  computeHybridScore,
  isConceptEmbeddingValid,
  hasValidProductEmbedding,
  isEmbeddingComparisonAvailable,
  scoreProductHybrid,
  getHybridRankingSummary,
  rankProductsHybrid,
  buildHybridRankingSummary,
} from "../src/lib/ai/hybridRanking.js";

import {
  PRODUCT_IMAGE_EMBEDDING_MODEL,
  PRODUCT_IMAGE_EMBEDDING_VERSION,
  PRODUCT_IMAGE_EMBEDDING_DIMENSIONS,
} from "../src/lib/ai/productImageEmbedding.js";

/**
 * Creates a deterministic mock vector of the specified dimension.
 * Generates non-zero normalized components.
 */
function createMockVector(dimensions = PRODUCT_IMAGE_EMBEDDING_DIMENSIONS, offset = 0) {
  const vector = new Array(dimensions);
  for (let i = 0; i < dimensions; i++) {
    // Generate deterministic values between -1 and 1
    vector[i] = Math.sin((i + 1) * 0.1 + offset);
  }
  return vector;
}

/**
 * Creates a valid mock product with embedding attributes matching current config.
 */
function createValidProduct(id, name, overrides = {}) {
  const vector = createMockVector(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS, id.charCodeAt(0) || 1);
  return {
    _id: id,
    id,
    name,
    brand: "AuraFit Brand",
    category: "apparel",
    clothingType: "jacket",
    colors: ["black"],
    patterns: ["solid"],
    styleTags: ["minimalist"],
    price: 4999,
    image: `https://placehold.co/product-${id}.jpg`,
    embeddingModel: PRODUCT_IMAGE_EMBEDDING_MODEL,
    embeddingVersion: PRODUCT_IMAGE_EMBEDDING_VERSION,
    embeddingDimensions: PRODUCT_IMAGE_EMBEDDING_DIMENSIONS,
    embeddingSourceUrl: `https://placehold.co/product-${id}.jpg`,
    embeddingSourceHash: "a".repeat(64),
    embeddingIndexedAt: new Date("2026-01-01T00:00:00Z"),
    imageEmbedding: vector,
    ...overrides,
  };
}

describe("Hybrid Product Ranking Engine", () => {
  // Requirement: Weights are read from one central config and sum to 1.0
  describe("Centralized Weights Configuration", () => {
    it("weights are read from one central config and sum to 1.0", () => {
      assert.equal(typeof HYBRID_RANKING_WEIGHTS, "object");
      assert.equal(HYBRID_RANKING_WEIGHTS.attribute, 0.60);
      assert.equal(HYBRID_RANKING_WEIGHTS.embedding, 0.40);
      assert.equal(HYBRID_RANKING_WEIGHT_TOTAL, 1.0);
      assert.equal(
        HYBRID_RANKING_WEIGHTS.attribute + HYBRID_RANKING_WEIGHTS.embedding,
        1.0,
      );
      assert.ok(Object.isFrozen(HYBRID_RANKING_WEIGHTS));
    });
  });

  // Core scoring and boundary tests
  describe("Score Computation & Boundaries", () => {
    it("1. both scores available combines correctly (0.60 * attr + 0.40 * emb)", () => {
      const result = computeHybridScore({
        attributeScore: 0.80,
        embeddingSimilarity: 0.90,
      });
      // 0.60 * 0.80 + 0.40 * 0.90 = 0.48 + 0.36 = 0.84
      assert.equal(Number(result.toFixed(4)), 0.84);
    });

    it("2. only attribute score falls back cleanly when embeddingSimilarity is null or undefined", () => {
      const withNull = computeHybridScore({
        attributeScore: 0.75,
        embeddingSimilarity: null,
      });
      assert.equal(withNull, 0.75);

      const withUndefined = computeHybridScore({
        attributeScore: 0.85,
        embeddingSimilarity: undefined,
      });
      assert.equal(withUndefined, 0.85);

      const withNaN = computeHybridScore({
        attributeScore: 0.65,
        embeddingSimilarity: NaN,
      });
      assert.equal(withNaN, 0.65);
    });

    it("3. only embedding score with zero attribute score computes embedding contribution", () => {
      const withZeroAttr = computeHybridScore({
        attributeScore: 0,
        embeddingSimilarity: 0.80,
      });
      // 0.60 * 0 + 0.40 * 0.80 = 0.32
      assert.equal(Number(withZeroAttr.toFixed(4)), 0.32);

      const withMissingAttr = computeHybridScore({
        embeddingSimilarity: 0.90,
      });
      // defaults attributeScore to 0 -> 0.40 * 0.90 = 0.36
      assert.equal(Number(withMissingAttr.toFixed(4)), 0.36);
    });

    it("4. both zero yields exactly 0", () => {
      const result = computeHybridScore({
        attributeScore: 0,
        embeddingSimilarity: 0,
      });
      assert.equal(result, 0);
    });

    it("7. score boundaries stay strictly within [0, 1] even with out-of-range inputs", () => {
      // Inputs > 1
      const clampedHigh = computeHybridScore({
        attributeScore: 1.5,
        embeddingSimilarity: 2.0,
      });
      assert.equal(clampedHigh, 1.0);

      // Inputs < 0
      const clampedLow = computeHybridScore({
        attributeScore: -0.5,
        embeddingSimilarity: -1.0,
      });
      assert.equal(clampedLow, 0);

      // Cosine normalization boundaries
      assert.equal(normalizeCosineSimilarity(1.0), 1.0);
      assert.equal(normalizeCosineSimilarity(-1.0), 0.0);
      assert.equal(normalizeCosineSimilarity(0.0), 0.5);
      assert.equal(normalizeCosineSimilarity(1.5), 1.0);
      assert.equal(normalizeCosineSimilarity(-1.5), 0.0);
      assert.equal(normalizeCosineSimilarity(NaN), null);
      assert.equal(normalizeCosineSimilarity(null), null);
    });
  });

  // Vector Cosine Similarity & Normalization
  describe("Cosine Similarity & Zero-Magnitude Resilience", () => {
    it("computes cosine similarity accurately for identical and orthogonal vectors", () => {
      const vecA = [1, 0, 0];
      const vecB = [1, 0, 0];
      const identicalCosine = computeCosineSimilarity(vecA, vecB);
      assert.equal(Number(identicalCosine.toFixed(4)), 1.0);
      assert.equal(normalizeCosineSimilarity(identicalCosine), 1.0);

      const vecOrthogonal = [0, 1, 0];
      const orthogonalCosine = computeCosineSimilarity(vecA, vecOrthogonal);
      assert.equal(Number(orthogonalCosine.toFixed(4)), 0.0);
      assert.equal(normalizeCosineSimilarity(orthogonalCosine), 0.5);

      const vecOpposite = [-1, 0, 0];
      const oppositeCosine = computeCosineSimilarity(vecA, vecOpposite);
      assert.equal(Number(oppositeCosine.toFixed(4)), -1.0);
      assert.equal(normalizeCosineSimilarity(oppositeCosine), 0.0);
    });

    it("8. zero-magnitude vector falls back with null and no NaN", () => {
      const zeroVec = [0, 0, 0];
      const normalVec = [1, 2, 3];

      assert.equal(computeCosineSimilarity(zeroVec, normalVec), null);
      assert.equal(computeCosineSimilarity(normalVec, zeroVec), null);
      assert.equal(computeCosineSimilarity(zeroVec, zeroVec), null);
      assert.equal(computeNormalizedCosineSimilarity(zeroVec, normalVec), null);

      // Verify zero-magnitude in scoreProductHybrid produces scoringMode = 'attributes' and no NaN
      const productZero = createValidProduct("p0", "Zero Product", {
        imageEmbedding: new Array(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS).fill(0),
      });
      const conceptVec = createMockVector(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS);
      const scored = scoreProductHybrid({
        product: productZero,
        attributeScore: 0.70,
        conceptEmbedding: conceptVec,
      });

      assert.equal(scored.scoringMode, "attributes");
      assert.equal(scored.embeddingSimilarity, null);
      assert.equal(scored.finalScore, 0.70);
      assert.ok(!Number.isNaN(scored.finalScore));
    });
  });

  // Per-Product Fallback & Coverage Scenarios
  describe("Per-Product Embedding Validation & Fallback Rules", () => {
    const conceptVec = createMockVector(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS);

    it("5. missing product embedding falls back to attribute-only", () => {
      const productNoEmb = {
        _id: "p-no-emb",
        name: "No Embedding Product",
        clothingType: "coat",
        price: 3500,
      };

      const scored = scoreProductHybrid({
        product: productNoEmb,
        attributeScore: 0.65,
        conceptEmbedding: conceptVec,
      });

      assert.equal(scored.scoringMode, "attributes");
      assert.equal(scored.embeddingSimilarity, null);
      assert.equal(scored.finalScore, 0.65);
    });

    it("6. embedding provider failure (concept embedding missing/null) falls back to attribute score", () => {
      const product = createValidProduct("p-prov-fail", "Provider Failure Product");

      const scoredNull = scoreProductHybrid({
        product,
        attributeScore: 0.82,
        conceptEmbedding: null,
      });
      assert.equal(scoredNull.scoringMode, "attributes");
      assert.equal(scoredNull.embeddingSimilarity, null);
      assert.equal(scoredNull.finalScore, 0.82);

      const scoredUndefined = scoreProductHybrid({
        product,
        attributeScore: 0.82,
        conceptEmbedding: undefined,
      });
      assert.equal(scoredUndefined.scoringMode, "attributes");
      assert.equal(scoredUndefined.embeddingSimilarity, null);
      assert.equal(scoredUndefined.finalScore, 0.82);
    });

    it("4. stored model differs from the configured model falls back to attribute-only", () => {
      const productDiffModel = createValidProduct("p-model-mismatch", "Model Mismatch", {
        embeddingModel: "different-model/clip-vit-base",
      });

      assert.equal(hasValidProductEmbedding(productDiffModel), false);
      assert.equal(isEmbeddingComparisonAvailable(productDiffModel, conceptVec), false);

      const scored = scoreProductHybrid({
        product: productDiffModel,
        attributeScore: 0.75,
        conceptEmbedding: conceptVec,
      });
      assert.equal(scored.scoringMode, "attributes");
      assert.equal(scored.embeddingSimilarity, null);
      assert.equal(scored.finalScore, 0.75);
    });

    it("5. stored dimension differs from the configured dimension falls back to attribute-only", () => {
      const diffDim = PRODUCT_IMAGE_EMBEDDING_DIMENSIONS + 10;
      const productDiffDim = createValidProduct("p-dim-mismatch", "Dim Mismatch", {
        embeddingDimensions: diffDim,
        imageEmbedding: createMockVector(diffDim),
      });

      assert.equal(hasValidProductEmbedding(productDiffDim), false);
      assert.equal(isEmbeddingComparisonAvailable(productDiffDim, conceptVec), false);

      const scored = scoreProductHybrid({
        product: productDiffDim,
        attributeScore: 0.68,
        conceptEmbedding: conceptVec,
      });
      assert.equal(scored.scoringMode, "attributes");
      assert.equal(scored.embeddingSimilarity, null);
      assert.equal(scored.finalScore, 0.68);
    });

    it("6. stored vector contains NaN, Infinity, or wrong length falls back to attribute-only", () => {
      // Vector with NaN
      const nanVec = createMockVector(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS);
      nanVec[10] = NaN;
      const productNaN = createValidProduct("p-nan", "NaN Product", {
        imageEmbedding: nanVec,
      });
      assert.equal(hasValidProductEmbedding(productNaN), false);
      const scoredNaN = scoreProductHybrid({
        product: productNaN,
        attributeScore: 0.72,
        conceptEmbedding: conceptVec,
      });
      assert.equal(scoredNaN.scoringMode, "attributes");
      assert.equal(scoredNaN.embeddingSimilarity, null);

      // Vector with Infinity
      const infVec = createMockVector(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS);
      infVec[5] = Infinity;
      const productInf = createValidProduct("p-inf", "Infinity Product", {
        imageEmbedding: infVec,
      });
      assert.equal(hasValidProductEmbedding(productInf), false);
      const scoredInf = scoreProductHybrid({
        product: productInf,
        attributeScore: 0.72,
        conceptEmbedding: conceptVec,
      });
      assert.equal(scoredInf.scoringMode, "attributes");
      assert.equal(scoredInf.embeddingSimilarity, null);

      // Wrong length vector
      const shortVec = createMockVector(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS - 5);
      const productShort = createValidProduct("p-short", "Short Product", {
        imageEmbedding: shortVec,
      });
      assert.equal(hasValidProductEmbedding(productShort), false);
      const scoredShort = scoreProductHybrid({
        product: productShort,
        attributeScore: 0.72,
        conceptEmbedding: conceptVec,
      });
      assert.equal(scoredShort.scoringMode, "attributes");
      assert.equal(scoredShort.embeddingSimilarity, null);
    });

    it("7. query/concept vector missing, invalid, or wrong length falls back for ALL products without crashing", () => {
      const products = [
        { product: createValidProduct("p1", "P1"), attributeScore: 0.90 },
        { product: createValidProduct("p2", "P2"), attributeScore: 0.70 },
      ];

      // Test with null
      const rankedNull = rankProductsHybrid(products, null);
      assert.equal(rankedNull.length, 2);
      assert.equal(rankedNull[0].scoringMode, "attributes");
      assert.equal(rankedNull[1].scoringMode, "attributes");
      assert.equal(rankedNull.summary.overallMode, "attributes");
      assert.equal(rankedNull.summary.hybridCount, 0);
      assert.equal(rankedNull.summary.attributeOnlyCount, 2);

      // Test with wrong length
      const rankedWrongLen = rankProductsHybrid(products, [0.1, 0.2, 0.3]);
      assert.equal(rankedWrongLen.length, 2);
      assert.equal(rankedWrongLen[0].scoringMode, "attributes");
      assert.equal(rankedWrongLen.summary.overallMode, "attributes");

      // Test with non-array invalid object
      const rankedInvalid = rankProductsHybrid(products, { notAnArray: true });
      assert.equal(rankedInvalid.length, 2);
      assert.equal(rankedInvalid[0].scoringMode, "attributes");
      assert.equal(rankedInvalid.summary.overallMode, "attributes");
    });
  });

  // Ranking & Mixed Coverage Scenarios
  describe("List Ranking & Mixed Coverage Determinism", () => {
    const conceptVec = createMockVector(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS);

    it("1. all products have valid embeddings -> every product scored hybrid", () => {
      const items = [
        { product: createValidProduct("p1", "Linen Shirt"), attributeScore: 0.80 },
        { product: createValidProduct("p2", "Cotton Trousers"), attributeScore: 0.70 },
        { product: createValidProduct("p3", "Wool Coat"), attributeScore: 0.90 },
      ];

      const ranked = rankProductsHybrid(items, conceptVec);

      assert.equal(ranked.length, 3);
      assert.ok(ranked.every((r) => r.scoringMode === "hybrid"));
      assert.ok(ranked.every((r) => typeof r.embeddingSimilarity === "number"));
      assert.equal(ranked.summary.hybridCount, 3);
      assert.equal(ranked.summary.attributeOnlyCount, 0);
      assert.equal(ranked.summary.overallMode, "hybrid");
    });

    it("2. no product has an embedding -> every product scored attributes, overallMode = attributes", () => {
      const items = [
        { product: { id: "p1", name: "Unindexed 1" }, attributeScore: 0.85 },
        { product: { id: "p2", name: "Unindexed 2" }, attributeScore: 0.60 },
        { product: { id: "p3", name: "Unindexed 3" }, attributeScore: 0.40 },
      ];

      const ranked = rankProductsHybrid(items, conceptVec);

      assert.equal(ranked.length, 3);
      assert.ok(ranked.every((r) => r.scoringMode === "attributes"));
      assert.ok(ranked.every((r) => r.embeddingSimilarity === null));
      assert.equal(ranked.summary.hybridCount, 0);
      assert.equal(ranked.summary.attributeOnlyCount, 3);
      assert.equal(ranked.summary.overallMode, "attributes");
    });

    it("3. mixed coverage (3 with valid embeddings, others without) -> per-product scoringMode is correct and sorted correctly", () => {
      // Create 3 indexed products and 3 unindexed products
      const items = [
        { product: createValidProduct("idx-1", "Indexed High Attr"), attributeScore: 0.90 },
        { product: { id: "unidx-1", name: "Unindexed High Attr" }, attributeScore: 0.85 },
        { product: createValidProduct("idx-2", "Indexed Med Attr"), attributeScore: 0.60 },
        { product: { id: "unidx-2", name: "Unindexed Med Attr" }, attributeScore: 0.55 },
        { product: createValidProduct("idx-3", "Indexed Low Attr"), attributeScore: 0.40 },
        { product: { id: "unidx-3", name: "Unindexed Low Attr" }, attributeScore: 0.30 },
      ];

      const ranked = rankProductsHybrid(items, conceptVec);

      assert.equal(ranked.length, 6);
      assert.equal(ranked.summary.hybridCount, 3);
      assert.equal(ranked.summary.attributeOnlyCount, 3);
      assert.equal(ranked.summary.overallMode, "hybrid");

      // Check per-product scoring mode
      const indexedResults = ranked.filter((r) => r.product.id.startsWith("idx-"));
      const unindexedResults = ranked.filter((r) => r.product.id.startsWith("unidx-"));

      assert.equal(indexedResults.length, 3);
      assert.ok(indexedResults.every((r) => r.scoringMode === "hybrid"));
      assert.ok(indexedResults.every((r) => typeof r.embeddingSimilarity === "number"));

      assert.equal(unindexedResults.length, 3);
      assert.ok(unindexedResults.every((r) => r.scoringMode === "attributes"));
      assert.ok(unindexedResults.every((r) => r.embeddingSimilarity === null));
      assert.ok(unindexedResults.every((r) => r.finalScore === r.attributeScore));

      // Verify overall list is sorted strictly in descending order of finalScore
      for (let i = 0; i < ranked.length - 1; i++) {
        assert.ok(
          ranked[i].finalScore >= ranked[i + 1].finalScore,
          `Sort order violated: index ${i} (${ranked[i].finalScore}) < index ${i + 1} (${ranked[i + 1].finalScore})`,
        );
      }
    });

    it("8. correct ranking order with tie-breaking is fully deterministic", () => {
      const items = [
        { product: { id: "p-low", name: "Low Score" }, attributeScore: 0.20 },
        { product: { id: "p-high", name: "High Score" }, attributeScore: 0.95 },
        { product: { id: "p-mid-b", name: "Mid Score B" }, attributeScore: 0.60 },
        { product: { id: "p-mid-a", name: "Mid Score A" }, attributeScore: 0.60 },
      ];

      const ranked = rankProductsHybrid(items, null); // Attribute-only fallback

      assert.equal(ranked[0].product.id, "p-high");
      assert.equal(ranked[1].finalScore, 0.60);
      assert.equal(ranked[2].finalScore, 0.60);
      // Secondary/tertiary tie-breaker orders by identifier
      assert.equal(ranked[1].product.id, "p-mid-a");
      assert.equal(ranked[2].product.id, "p-mid-b");
      assert.equal(ranked[3].product.id, "p-low");
    });

    it("preserves breakdown metadata correctly across hybrid and fallback items", () => {
      const breakdown = { clothing: 1.0, color: 0.5, style: 0.8, pattern: 0, occasion: 0, season: 0 };
      const product = createValidProduct("p-meta", "Metadata Product");
      const items = [{ product, attributeScore: 0.80, breakdown }];

      const ranked = rankProductsHybrid(items, conceptVec);
      assert.equal(ranked.length, 1);
      assert.deepEqual(ranked[0].breakdown, breakdown);
      assert.equal(ranked[0].product.name, "Metadata Product");
    });

    it("buildHybridRankingSummary provides complete summary structure", () => {
      const items = [
        { product: createValidProduct("p1", "P1"), attributeScore: 0.80 },
        { product: { id: "p2", name: "P2" }, attributeScore: 0.70 },
      ];

      const summaryObj = buildHybridRankingSummary(items, conceptVec);
      assert.equal(summaryObj.count, 2);
      assert.equal(summaryObj.overallMode, "hybrid");
      assert.equal(summaryObj.hybridCount, 1);
      assert.equal(summaryObj.attributeOnlyCount, 1);
      assert.equal(summaryObj.results.length, 2);
    });
  });
});
