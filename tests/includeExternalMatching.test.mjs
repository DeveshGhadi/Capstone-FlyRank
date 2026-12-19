import test, { describe } from "node:test";
import assert from "node:assert/strict";
import {
  createMatchProductsHandler,
  buildCandidateQuery,
  isCandidateEligible,
  serializeProduct,
  applySourceDiversity,
  MAX_CANDIDATE_LIMIT,
} from "../src/app/api/match-products/route.js";

// Minimal valid visual attributes
const SAMPLE_ATTRIBUTES = {
  colors: ["black"],
  clothing: ["jacket", "shirt"],
  patterns: ["solid"],
  style: ["minimalist"],
  occasion: ["casual"],
  season: ["fall"],
};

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
    currency: "INR",
    image: "https://placehold.co/" + id + ".jpg",
    productUrl: "https://example.com/products/" + id,
    purchaseUrl: "https://example.com/purchase/" + id,
    source: "seed",
    store: "AuraFit Seed",
    availability: "in_stock",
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

describe("Phase 5 — Prompt 7: Include External Products in Matching", () => {
  describe("1. Candidate Query & Filtering Rules", () => {
    test("buildCandidateQuery excludes out_of_stock and enforces INR currency", () => {
      const query = buildCandidateQuery();
      assert.deepStrictEqual(query.availability, { $ne: "out_of_stock" });
      assert.deepStrictEqual(query.currency, { $in: ["INR", null] });
      assert.strictEqual(query.price.$gte, 0);
      assert.strictEqual(query.image.$ne, "");
      assert.strictEqual(MAX_CANDIDATE_LIMIT, 300);
    });

    test("isCandidateEligible correctly allows and rejects edge cases", () => {
      const valid = makeProduct("p1");
      assert.strictEqual(isCandidateEligible(valid), true);

      // Rejects out_of_stock
      assert.strictEqual(isCandidateEligible(makeProduct("p2", { availability: "out_of_stock" })), false);

      // Allows unknown availability
      assert.strictEqual(isCandidateEligible(makeProduct("p3", { availability: "unknown" })), true);

      // Rejects non-INR currency
      assert.strictEqual(isCandidateEligible(makeProduct("p4", { currency: "USD" })), false);
      assert.strictEqual(isCandidateEligible(makeProduct("p5", { currency: "EUR" })), false);

      // Rejects missing/invalid price
      assert.strictEqual(isCandidateEligible(makeProduct("p6", { price: -10 })), false);
      assert.strictEqual(isCandidateEligible(makeProduct("p7", { price: null })), false);
      assert.strictEqual(isCandidateEligible(makeProduct("p8", { price: "invalid" })), false);

      // Rejects missing image
      assert.strictEqual(isCandidateEligible(makeProduct("p9", { image: "" })), false);
      assert.strictEqual(isCandidateEligible(makeProduct("p10", { image: null })), false);

      // Rejects missing destination URLs
      assert.strictEqual(isCandidateEligible(makeProduct("p11", { productUrl: "", purchaseUrl: "" })), false);
    });
  });

  describe("2. Mixed Catalog Matching (Seed + Mock External)", () => {
    test("returns both seed and external products together in recommendations", async () => {
      const seedItem = makeProduct("seed-1", {
        name: "Classic Seed Jacket",
        source: "seed",
        store: "AuraFit Seed",
      });
      const externalItem = makeProduct("mock-1", {
        name: "External Mock Linen Shirt",
        clothingType: "shirt",
        source: "mock",
        store: "Partner Boutique",
      });

      const handler = createMatchProductsHandler({
        findProducts: async () => [seedItem, externalItem],
        generateEmbedding: async () => ({ embedding: [], sourceHash: "" }),
      });

      const response = await handler(makeRequest({ attributes: SAMPLE_ATTRIBUTES }));
      assert.strictEqual(response.status, 200);

      const data = await response.json();
      assert.strictEqual(data.count, 2);

      const sources = data.products.map((p) => p.product.source);
      assert.strictEqual(sources.includes("seed"), true);
      assert.strictEqual(sources.includes("mock"), true);
    });

    test("products without embeddings are still returned via attribute-only scoring", async () => {
      const noEmbeddingItem = makeProduct("mock-no-emb", {
        name: "Item Without Embedding",
        source: "mock",
        imageEmbedding: undefined,
      });

      const handler = createMatchProductsHandler({
        findProducts: async () => [noEmbeddingItem],
        generateEmbedding: async () => ({ embedding: [], sourceHash: "" }),
      });

      const response = await handler(makeRequest({ attributes: SAMPLE_ATTRIBUTES }));
      assert.strictEqual(response.status, 200);

      const data = await response.json();
      assert.strictEqual(data.count, 1);
      assert.strictEqual(data.products[0].product.name, "Item Without Embedding");
      assert.strictEqual(data.products[0].embeddingSimilarity, null);
      assert.strictEqual(data.products[0].finalScore, data.products[0].attributeScore);
    });

    test("excludes out_of_stock and non-INR products even if matched by attributes", async () => {
      const inStock = makeProduct("valid-item", { name: "Valid Item", availability: "in_stock" });
      const outOfStock = makeProduct("oos-item", { name: "OOS Item", availability: "out_of_stock" });
      const nonInr = makeProduct("usd-item", { name: "USD Item", currency: "USD" });

      const handler = createMatchProductsHandler({
        findProducts: async () => [inStock, outOfStock, nonInr],
        generateEmbedding: async () => ({ embedding: [], sourceHash: "" }),
      });

      const response = await handler(makeRequest({ attributes: SAMPLE_ATTRIBUTES }));
      const data = await response.json();

      assert.strictEqual(data.count, 1);
      assert.strictEqual(data.products[0].product.id, "valid-item");
    });
  });

  describe("3. Additive Serialization & Field Security", () => {
    test("serialized response includes all required UI fields and omits server-only embeddings", () => {
      const fullDoc = makeProduct("full-item", {
        source: "shopify",
        store: "Style Hub",
        currency: "INR",
        productUrl: "https://stylehub.myshopify.com/products/full-item",
        purchaseUrl: "https://stylehub.myshopify.com/products/full-item",
        availability: "unknown",
        lastSyncedAt: new Date("2026-03-01T12:00:00Z"),
        imageEmbedding: [0.1, 0.2, 0.3],
        embeddingModel: "nvidia/llama-nemotron-embed-vl-1b-v2:free",
        embeddingDimensions: 2048,
        embeddingSourceHash: "abc",
      });

      const serialized = serializeProduct(fullDoc);

      // Required UI fields
      assert.strictEqual(serialized.source, "shopify");
      assert.strictEqual(serialized.store, "Style Hub");
      assert.strictEqual(serialized.price, 1999);
      assert.strictEqual(serialized.currency, "INR");
      assert.strictEqual(serialized.imageUrl, "https://placehold.co/full-item.jpg");
      assert.strictEqual(serialized.purchaseUrl, "/api/out?id=full-item");
      assert.strictEqual(serialized.availability, "unknown");
      assert.strictEqual(serialized.lastSyncedAt, "2026-03-01T12:00:00.000Z");

      // Backward compatibility fields
      assert.strictEqual(serialized.name, "Product full-item");
      assert.strictEqual(serialized.category, "apparel");
      assert.strictEqual(serialized.brand, "TestBrand");
      assert.strictEqual(serialized.image, "https://placehold.co/full-item.jpg");
      assert.strictEqual(serialized.productUrl, "https://stylehub.myshopify.com/products/full-item");

      // Security: internal/provider fields NEVER exposed
      assert.strictEqual(serialized.imageEmbedding, undefined);
      assert.strictEqual(serialized.embeddingModel, undefined);
      assert.strictEqual(serialized.embeddingDimensions, undefined);
      assert.strictEqual(serialized.embeddingSourceHash, undefined);
      assert.strictEqual(serialized.externalId, undefined);
    });
  });

  describe("4. Source Diversity", () => {
    test("does NOT apply diversity cap when all products are from a single store", () => {
      const items = [
        { product: makeProduct("1", { store: "Store A" }), attributeScore: 0.9, finalScore: 0.9 },
        { product: makeProduct("2", { store: "Store A" }), attributeScore: 0.8, finalScore: 0.8 },
        { product: makeProduct("3", { store: "Store A" }), attributeScore: 0.7, finalScore: 0.7 },
        { product: makeProduct("4", { store: "Store A" }), attributeScore: 0.6, finalScore: 0.6 },
      ];

      const diverse = applySourceDiversity(items, 4);
      assert.strictEqual(diverse.length, 4);
      assert.deepStrictEqual(diverse.map((d) => d.product.id), ["1", "2", "3", "4"]);
    });

    test("caps results per store when multiple stores exist so one store cannot occupy all slots", () => {
      const items = [
        { product: makeProduct("a1", { store: "Store A" }), attributeScore: 0.95, finalScore: 0.95 },
        { product: makeProduct("a2", { store: "Store A" }), attributeScore: 0.94, finalScore: 0.94 },
        { product: makeProduct("a3", { store: "Store A" }), attributeScore: 0.93, finalScore: 0.93 },
        { product: makeProduct("a4", { store: "Store A" }), attributeScore: 0.92, finalScore: 0.92 },
        { product: makeProduct("b1", { store: "Store B" }), attributeScore: 0.85, finalScore: 0.85 },
        { product: makeProduct("b2", { store: "Store B" }), attributeScore: 0.84, finalScore: 0.84 },
      ];

      // Limit 4, maxPerStore = 2
      const diverse = applySourceDiversity(items, 4, 2);
      assert.strictEqual(diverse.length, 4);

      const storeCounts = diverse.reduce((acc, item) => {
        acc[item.product.store] = (acc[item.product.store] || 0) + 1;
        return acc;
      }, {});

      assert.strictEqual(storeCounts["Store A"], 2);
      assert.strictEqual(storeCounts["Store B"], 2);
      // Top 2 items are from Store A, followed by Store B representation
      assert.strictEqual(diverse[0].product.id, "a1");
      assert.strictEqual(diverse[1].product.id, "a2");
      assert.strictEqual(diverse[2].product.id, "b1");
      assert.strictEqual(diverse[3].product.id, "b2");
    });

    test("backfills from deferred pool if diverse items cannot fill the limit", () => {
      const items = [
        { product: makeProduct("a1", { store: "Store A" }), attributeScore: 0.95, finalScore: 0.95 },
        { product: makeProduct("a2", { store: "Store A" }), attributeScore: 0.94, finalScore: 0.94 },
        { product: makeProduct("a3", { store: "Store A" }), attributeScore: 0.93, finalScore: 0.93 },
        { product: makeProduct("a4", { store: "Store A" }), attributeScore: 0.92, finalScore: 0.92 },
        { product: makeProduct("b1", { store: "Store B" }), attributeScore: 0.85, finalScore: 0.85 },
      ];

      // Limit 4, maxPerStore = 2. Store B has only 1 item.
      const diverse = applySourceDiversity(items, 4, 2);
      assert.strictEqual(diverse.length, 4);

      // Backfilled 3rd item from Store A so user receives full 4 recommendations
      assert.deepStrictEqual(diverse.map((d) => d.product.id), ["a1", "a2", "b1", "a3"]);
    });
  });
});
