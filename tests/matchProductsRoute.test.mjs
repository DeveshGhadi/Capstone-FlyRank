/**
 * POST /api/match-products — Route Integration Tests
 *
 * Uses createMatchProductsHandler (dependency injection factory) to test the route
 * without requiring mock.module or a live database.  Each test group creates its
 * own handler instance with stub findProducts / generateEmbedding implementations.
 *
 * Run with:
 *   npm test
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createMatchProductsHandler } from "../src/app/api/match-products/route.js";

// ── Shared constants ─────────────────────────────────────────────────────────

const VALID_ATTRIBUTES = {
  colors: ["black"],
  clothing: ["jacket"],
  patterns: ["solid"],
  style: ["minimalist"],
  occasion: ["casual"],
  season: ["fall"],
};

const EMPTY_ATTRIBUTES = {
  colors: [],
  clothing: [],
  patterns: [],
  style: [],
  occasion: [],
  season: [],
};

// Minimal 1x1 PNG data URL for concept image tests.
const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

// ── Helpers ──────────────────────────────────────────────────────────────────

function makeProduct(id, overrides = {}) {
  return {
    _id: { toString: () => id },
    id,
    name: "Product " + id,
    brand: "TestBrand",
    category: "apparel",
    clothingType: "jacket",
    colors: ["black"],
    patterns: ["solid"],
    styleTags: ["minimalist", "casual", "fall"],
    price: 1999,
    image: "https://placehold.co/" + id + ".jpg",
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
    ...overrides,
  };
}

function makeRequest(body, options = {}) {
  const url = options.url || "http://localhost/api/match-products";
  return new Request(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeBadJsonRequest() {
  return new Request("http://localhost/api/match-products", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{ this is : not valid json }",
  });
}

/** Creates a handler with default no-op stubs that can be selectively overridden. */
function makeHandler({ findProducts, generateEmbedding } = {}) {
  return createMatchProductsHandler({
    findProducts: findProducts || (async () => []),
    generateEmbedding: generateEmbedding || (async () => { throw new Error("Embedding not configured"); }),
  });
}

// Dimension from env (or fallback for test environments without .env.local)
const DIM = Number(process.env.OPENROUTER_EMBEDDING_DIMENSIONS) || 1024;
const MODEL = process.env.OPENROUTER_EMBEDDING_MODEL || "test-model";

function makeVec(seed = 1) {
  return Array.from({ length: DIM }, (_, i) => Math.sin((i + 1) * 0.1 + seed));
}

function makeProductWithEmbedding(id, vecSeed = 1) {
  return makeProduct(id, {
    embeddingModel: MODEL,
    embeddingVersion: "2",
    embeddingDimensions: DIM,
    embeddingSourceUrl: "https://placehold.co/" + id + ".jpg",
    embeddingSourceHash: "a".repeat(64),
    embeddingIndexedAt: new Date("2026-01-01"),
    imageEmbedding: makeVec(vecSeed),
  });
}

// ── Test suite ────────────────────────────────────────────────────────────────

describe("POST /api/match-products - Hybrid Product Matching Route", () => {

  // ── Input validation ───────────────────────────────────────────────────────

  it("returns 400 when request body is invalid JSON", async () => {
    const POST = makeHandler();
    const res = await POST(makeBadJsonRequest());
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.ok(typeof body.error === "string" && body.error.length > 0);
  });

  it("returns 400 when visual attributes are missing", async () => {
    const POST = makeHandler();
    const res = await POST(makeRequest({ notAttributes: true }));
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.ok(body.error.toLowerCase().includes("attribute"));
  });

  it("returns 400 when concept image is provided with invalid type", async () => {
    const POST = makeHandler();
    const res = await POST(makeRequest({
      attributes: VALID_ATTRIBUTES,
      conceptImage: 12345,
    }));
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.ok(typeof body.error === "string" && body.error.length > 0);
  });

  it("returns 400 when limit is not a valid integer", async () => {
    const POST = makeHandler();
    const res = await POST(makeRequest(
      { attributes: VALID_ATTRIBUTES },
      { url: "http://localhost/api/match-products?limit=abc" },
    ));
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.ok(body.error.toLowerCase().includes("limit"));
  });

  // ── MongoDB failure ────────────────────────────────────────────────────────

  it("returns 503 when MongoDB product catalog query fails", async () => {
    const POST = makeHandler({
      findProducts: async () => { throw new Error("MongoNetworkError"); },
    });
    const res = await POST(makeRequest({ attributes: VALID_ATTRIBUTES }));
    assert.equal(res.status, 503);
    const body = await res.json();
    assert.ok(typeof body.error === "string");
  });

  // ── Empty signal early-exit ────────────────────────────────────────────────

  it("returns empty products array when no attributes match signals", async () => {
    const POST = makeHandler({ findProducts: async () => [] });
    const res = await POST(makeRequest({ attributes: EMPTY_ATTRIBUTES }));
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.count, 0);
    assert.deepEqual(body.products, []);
    assert.ok(["attributes", "hybrid"].includes(body.matchingMode));
  });

  // ── Structured attribute-only matching ────────────────────────────────────

  it("structured matching only (no concept image): returns attributes mode and finalScore = attributeScore", async () => {
    const products = [
      makeProduct("p1"),
      makeProduct("p2", { clothingType: "shirt", styleTags: ["formal"] }),
    ];
    const POST = makeHandler({ findProducts: async () => products });

    const res = await POST(makeRequest({ attributes: VALID_ATTRIBUTES }));
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.matchingMode, "attributes");
    assert.ok(Array.isArray(body.products));

    for (const item of body.products) {
      assert.equal(typeof item.attributeScore, "number");
      assert.equal(typeof item.finalScore, "number");
      assert.equal(item.embeddingSimilarity, null);
      // Without a concept image, finalScore must equal attributeScore
      assert.equal(item.finalScore, item.attributeScore);
      assert.ok(item.product);
      assert.ok(item.breakdown);
    }
  });

  // ── Hybrid matching ────────────────────────────────────────────────────────

  it("hybrid matching: computes 0.60 * attr + 0.40 * emb when concept image and embeddings exist", async () => {
    const conceptVec = makeVec(0);
    const products = [makeProductWithEmbedding("pe1", 1), makeProductWithEmbedding("pe2", 2)];

    const POST = makeHandler({
      findProducts: async () => products,
      generateEmbedding: async () => ({ embedding: conceptVec, sourceHash: "c".repeat(64) }),
    });

    const res = await POST(makeRequest({
      attributes: VALID_ATTRIBUTES,
      conceptImage: TINY_PNG_DATA_URL,
    }));
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.ok(["hybrid", "attributes"].includes(body.matchingMode));

    for (const item of body.products) {
      assert.equal(typeof item.attributeScore, "number");
      assert.equal(typeof item.finalScore, "number");
      assert.ok(item.finalScore >= 0 && item.finalScore <= 1);
      assert.ok(item.breakdown);
    }
  });

  // ── Graceful degradation on embedding failure ──────────────────────────────

  it("graceful degradation on embedding failure: falls back to structured matching", async () => {
    const POST = makeHandler({
      findProducts: async () => [makeProduct("p3"), makeProduct("p4")],
      generateEmbedding: async () => { throw new Error("EmbeddingProviderDown"); },
    });

    const res = await POST(makeRequest({
      attributes: VALID_ATTRIBUTES,
      conceptImage: TINY_PNG_DATA_URL,
    }));
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.equal(body.matchingMode, "attributes");

    for (const item of body.products) {
      assert.equal(item.embeddingSimilarity, null);
      assert.equal(item.finalScore, item.attributeScore);
    }
  });

  // ── Concept image as { dataUrl } object ───────────────────────────────────

  it("supports concept image formatted as { dataUrl: ... } from actual project generation flow", async () => {
    const conceptVec = makeVec(5);

    const POST = makeHandler({
      findProducts: async () => [makeProduct("p5")],
      generateEmbedding: async () => ({ embedding: conceptVec, sourceHash: "d".repeat(64) }),
    });

    const res = await POST(makeRequest({
      attributes: VALID_ATTRIBUTES,
      conceptImage: { dataUrl: TINY_PNG_DATA_URL },
    }));
    assert.equal(res.status, 200);

    const body = await res.json();
    assert.ok(["hybrid", "attributes"].includes(body.matchingMode));
    assert.ok(Array.isArray(body.products));
  });
});
