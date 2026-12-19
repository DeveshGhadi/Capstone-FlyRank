import test, { describe } from "node:test";
import assert from "node:assert/strict";
import {
  SESSION_STORAGE_KEY,
  compactProductRecommendations,
  readStoredSession,
} from "../src/lib/products/sessionPersistence.js";
import { getPriceAsOfLabel } from "../src/lib/products/affiliate.js";

describe("Phase 5 — Prompt 11: Session Persistence for External Recommendations", () => {
  test("uses the existing aurafit-vibe-session localStorage key", () => {
    assert.strictEqual(SESSION_STORAGE_KEY, "aurafit-vibe-session");
  });

  test("persists only UI-needed Phase 5 fields and strips embeddings/raw payloads", () => {
    const input = [{
      product: {
        id: "ext-1",
        name: "Relaxed Linen Shirt",
        brand: "Aura Studio",
        imageUrl: "https://cdn.shopify.com/linen.jpg",
        image: "https://cdn.shopify.com/linen.jpg",
        price: 1899,
        currency: "INR",
        store: "Aura Store",
        availability: "unknown",
        purchaseUrl: "/api/out?id=ext-1",
        source: "shopify",
        isDemo: false,
        lastSyncedAt: "2026-01-10T10:00:00.000Z",
        // Internal / large fields that must not be persisted
        imageEmbedding: [0.1, 0.2, 0.3],
        rawPayload: { secret: "token" },
        externalId: "gid://shopify/Product/123",
      },
      attributeScore: 0.85,
      embeddingSimilarity: 0.72,
      finalScore: 0.8,
      breakdown: { clothing: 1, color: 0.8, style: 0.5 },
    }];

    const compacted = compactProductRecommendations(input);
    assert.strictEqual(compacted.length, 1);

    const saved = compacted[0].product;
    assert.strictEqual(saved.id, "ext-1");
    assert.strictEqual(saved.name, "Relaxed Linen Shirt");
    assert.strictEqual(saved.brand, "Aura Studio");
    assert.strictEqual(saved.imageUrl, "https://cdn.shopify.com/linen.jpg");
    assert.strictEqual(saved.price, 1899);
    assert.strictEqual(saved.currency, "INR");
    assert.strictEqual(saved.store, "Aura Store");
    assert.strictEqual(saved.availability, "unknown");
    assert.strictEqual(saved.purchaseUrl, "/api/out?id=ext-1");
    assert.strictEqual(saved.lastSyncedAt, "2026-01-10T10:00:00.000Z");
    assert.strictEqual(saved.isDemo, false);

    // Must not persist internal fields
    assert.strictEqual(saved.imageEmbedding, undefined);
    assert.strictEqual(saved.rawPayload, undefined);
    assert.strictEqual(saved.externalId, undefined);
  });

  test("restores legacy pre-Phase-5 sessions without errors", () => {
    const legacyProducts = [{
      product: {
        id: "seed-legacy-1",
        name: "Chunky Knit Sweater",
        brand: "Aura Basics",
        price: 1299,
        image: "https://placehold.co/600x800",
        productUrl: "https://example.com/products/sweater",
      },
      attributeScore: 0.75,
      embeddingSimilarity: null,
      finalScore: 0.75,
      breakdown: { clothing: 1, color: 0.5 },
    }];

    const restored = compactProductRecommendations(legacyProducts);
    assert.strictEqual(restored.length, 1);
    assert.strictEqual(restored[0].product.id, "seed-legacy-1");
    assert.strictEqual(restored[0].product.imageUrl, "https://placehold.co/600x800");
    assert.strictEqual(restored[0].product.currency, "INR");
    assert.strictEqual(restored[0].product.store, null);
    assert.strictEqual(restored[0].product.purchaseUrl, null);
    assert.strictEqual(restored[0].product.availability, "in_stock");
    assert.strictEqual(restored[0].product.lastSyncedAt, null);
  });

  test("restored stale lastSyncedAt triggers Price as of date label", () => {
    const staleIso = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
    const restored = compactProductRecommendations([{
      product: {
        id: "ext-stale",
        name: "Stale Product",
        price: 999,
        store: "Partner Store",
        purchaseUrl: "/api/out?id=ext-stale",
        lastSyncedAt: staleIso,
      },
      attributeScore: 0.6,
    }]);

    const label = getPriceAsOfLabel(restored[0].product.lastSyncedAt, 7);
    assert.ok(typeof label === "string" && label.startsWith("Price as of "));
  });

  test("readStoredSession restores products and selectedConceptId from localStorage", () => {
    const prevWindow = globalThis.window;
    const prevLocalStorage = globalThis.localStorage;

    const payload = {
      messages: [{ id: "m1", role: "user", parts: [] }],
      vibe: { summary: "Minimalist" },
      attributes: { colors: ["black"] },
      concepts: [],
      products: [{
        product: {
          id: "ext-2",
          name: "Tailored Trousers",
          brand: "Aura",
          imageUrl: "https://cdn.shopify.com/trousers.jpg",
          price: 2499,
          currency: "INR",
          store: "Aura Store",
          availability: "in_stock",
          purchaseUrl: "/api/out?id=ext-2",
          lastSyncedAt: "2026-12-19T00:00:00.000Z",
        },
        attributeScore: 0.9,
        finalScore: 0.9,
        breakdown: { clothing: 1 },
      }],
      selectedConceptId: "concept-1",
    };

    globalThis.window = {};
    globalThis.localStorage = {
      getItem: (key) => (key === SESSION_STORAGE_KEY ? JSON.stringify(payload) : null),
    };

    try {
      const restored = readStoredSession();
      assert.strictEqual(restored.selectedConceptId, "concept-1");
      assert.strictEqual(restored.products.length, 1);
      assert.strictEqual(restored.products[0].product.store, "Aura Store");
      assert.strictEqual(restored.products[0].product.price, 2499);
    } finally {
      globalThis.window = prevWindow;
      globalThis.localStorage = prevLocalStorage;
    }
  });
});
