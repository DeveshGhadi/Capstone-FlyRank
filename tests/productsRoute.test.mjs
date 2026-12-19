import test, { describe } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_PRODUCTS_LIMIT,
  MAX_PRODUCTS_LIMIT,
  buildCatalogQuery,
  createProductsHandler,
  parsePagination,
} from "../src/app/api/products/route.js";

function makeDoc(id, overrides = {}) {
  return {
    _id: { toString: () => id },
    name: `Product ${id}`,
    category: "shirts",
    brand: "Aura",
    price: 1499,
    currency: "INR",
    image: `https://cdn.shopify.com/${id}.jpg`,
    productUrl: `https://store.myshopify.com/products/${id}`,
    purchaseUrl: `https://store.myshopify.com/products/${id}`,
    source: "shopify",
    store: "Aura Store",
    availability: "in_stock",
    isDemo: false,
    createdAt: new Date("2026-01-01T00:00:00Z"),
    updatedAt: new Date("2026-01-02T00:00:00Z"),
    ...overrides,
  };
}

describe("Phase 5 — Prompt 10: /api/products Catalog Route", () => {
  test("buildCatalogQuery excludes out_of_stock, enforces INR, and supports store + category filters", () => {
    const query = buildCatalogQuery(new URLSearchParams({
      store: "Aura Store",
      category: "shirts",
    }));

    assert.deepStrictEqual(query.availability, { $ne: "out_of_stock" });
    assert.deepStrictEqual(query.currency, { $in: ["INR", null] });
    assert.ok(query.store instanceof RegExp);
    assert.ok(query.category instanceof RegExp);
    assert.strictEqual(query.store.test("aura store"), true);
    assert.strictEqual(query.category.test("SHIRTS"), true);
  });

  test("parsePagination defaults to page 1 and limit 24 and rejects invalid values", () => {
    assert.deepStrictEqual(parsePagination(new URLSearchParams()), {
      page: 1,
      limit: DEFAULT_PRODUCTS_LIMIT,
      skip: 0,
    });

    assert.deepStrictEqual(parsePagination(new URLSearchParams({ page: "2", limit: "10" })), {
      page: 2,
      limit: 10,
      skip: 10,
    });

    assert.throws(() => parsePagination(new URLSearchParams({ page: "0" })), /Invalid page/);
    assert.throws(
      () => parsePagination(new URLSearchParams({ limit: String(MAX_PRODUCTS_LIMIT + 1) })),
      /Invalid limit/,
    );
  });

  test("unfiltered list returns serialized products, facets, and pagination metadata", async () => {
    const docs = [
      makeDoc("p1", { store: "Aura Store", category: "shirts" }),
      makeDoc("p2", {
        source: "seed",
        store: undefined,
        purchaseUrl: undefined,
        productUrl: "https://example.com/products/seed-2",
      }),
    ];

    const handler = createProductsHandler({
      findProducts: async () => docs,
      countProducts: async () => 2,
      findFacets: async () => ({ stores: ["Aura Store"], categories: ["shirts"] }),
    });

    const res = await handler(new Request("http://localhost/api/products"));
    assert.strictEqual(res.status, 200);

    const body = await res.json();
    assert.strictEqual(body.count, 2);
    assert.strictEqual(body.total, 2);
    assert.strictEqual(body.page, 1);
    assert.strictEqual(body.limit, 24);
    assert.strictEqual(body.hasMore, false);
    assert.deepStrictEqual(body.facets, { stores: ["Aura Store"], categories: ["shirts"] });

    // External item routes via /api/out, seed placeholder item has no purchaseUrl
    assert.strictEqual(body.products[0].purchaseUrl, "/api/out?id=p1");
    assert.strictEqual(body.products[1].purchaseUrl, null);
    assert.strictEqual(body.products[1].store, null);
  });

  test("combined store and category filters are passed to query and handle empty results", async () => {
    let capturedQuery = null;
    const handler = createProductsHandler({
      findProducts: async (query) => {
        capturedQuery = query;
        return [];
      },
      countProducts: async () => 0,
      findFacets: async () => ({ stores: ["Myntra"], categories: ["kurtas"] }),
    });

    const res = await handler(new Request("http://localhost/api/products?store=Myntra&category=kurtas&page=1&limit=12"));
    assert.strictEqual(res.status, 200);
    assert.ok(capturedQuery.store.test("Myntra"));
    assert.ok(capturedQuery.category.test("kurtas"));

    const body = await res.json();
    assert.strictEqual(body.count, 0);
    assert.strictEqual(body.products.length, 0);
    assert.strictEqual(body.hasMore, false);
  });

  test("returns 503 when database query fails", async () => {
    const handler = createProductsHandler({
      findProducts: async () => {
        throw new Error("DB down");
      },
      countProducts: async () => 0,
      findFacets: async () => ({ stores: [], categories: [] }),
    });

    const res = await handler(new Request("http://localhost/api/products"));
    assert.strictEqual(res.status, 503);
    const body = await res.json();
    assert.strictEqual(body.error, "The product catalog is temporarily unavailable.");
  });

  test("excludes demo items in production builds", async () => {
    const prevEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";

    try {
      const handler = createProductsHandler({
        findProducts: async () => [
          makeDoc("real-1", { source: "shopify", isDemo: false }),
          makeDoc("demo-1", { source: "mock", isDemo: true }),
          makeDoc("demo-2", { source: "demo-feed", isDemo: false }),
        ],
        countProducts: async () => 1,
        findFacets: async () => ({ stores: ["Aura Store"], categories: ["shirts"] }),
      });

      const res = await handler(new Request("http://localhost/api/products"));
      assert.strictEqual(res.status, 200);
      const body = await res.json();
      assert.strictEqual(body.products.length, 1);
      assert.strictEqual(body.products[0].id, "real-1");
    } finally {
      process.env.NODE_ENV = prevEnv;
    }
  });
});
