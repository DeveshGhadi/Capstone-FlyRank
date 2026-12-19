import test, { describe } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_CATALOG_STALE_DAYS,
  getCatalogStaleDays,
  isProductStale,
} from "../src/lib/products/syncConfig.js";
import { isCandidateEligible } from "../src/app/api/match-products/route.js";
import { createProductsHandler } from "../src/app/api/products/route.js";
import { createOutHandler } from "../src/app/api/out/route.js";
import { getCatalogSyncHealth } from "../src/lib/products/syncHealth.js";

describe("Phase 5 — Prompt 12: Data Freshness, Dead Links, and /health Sync Status", () => {
  test("staleness policy uses conservative default and detects stale external products", () => {
    const prev = process.env.CATALOG_STALE_DAYS;
    delete process.env.CATALOG_STALE_DAYS;

    try {
      assert.strictEqual(getCatalogStaleDays(), DEFAULT_CATALOG_STALE_DAYS);

      const now = Date.now();
      const staleDate = new Date(now - (DEFAULT_CATALOG_STALE_DAYS + 2) * 24 * 60 * 60 * 1000);
      const freshDate = new Date(now - 1 * 24 * 60 * 60 * 1000);

      assert.strictEqual(isProductStale({ source: "shopify", lastSyncedAt: staleDate }, now), true);
      assert.strictEqual(isProductStale({ source: "shopify", lastSyncedAt: freshDate }, now), false);
      // Seed products are not expired by external sync staleness
      assert.strictEqual(isProductStale({ source: "seed", lastSyncedAt: staleDate }, now), false);
    } finally {
      if (prev === undefined) delete process.env.CATALOG_STALE_DAYS;
      else process.env.CATALOG_STALE_DAYS = prev;
    }
  });

  test("stale and out-of-stock products are excluded from matching and /api/products", async () => {
    const staleDate = new Date(Date.now() - (DEFAULT_CATALOG_STALE_DAYS + 5) * 24 * 60 * 60 * 1000);
    const freshDate = new Date(Date.now() - 1 * 24 * 60 * 60 * 1000);

    const staleExternal = {
      _id: { toString: () => "stale-1" },
      name: "Stale Shirt",
      source: "shopify",
      store: "Aura Store",
      price: 1499,
      currency: "INR",
      image: "https://cdn.shopify.com/stale.jpg",
      productUrl: "https://aurafit-quuo6ara.myshopify.com/products/stale",
      purchaseUrl: "https://aurafit-quuo6ara.myshopify.com/products/stale",
      availability: "in_stock",
      lastSyncedAt: staleDate,
    };

    const freshExternal = {
      ...staleExternal,
      _id: { toString: () => "fresh-1" },
      name: "Fresh Shirt",
      lastSyncedAt: freshDate,
    };

    const oosExternal = {
      ...freshExternal,
      _id: { toString: () => "oos-1" },
      name: "OOS Shirt",
      availability: "out_of_stock",
    };

    assert.strictEqual(isCandidateEligible(staleExternal), false);
    assert.strictEqual(isCandidateEligible(oosExternal), false);
    assert.strictEqual(isCandidateEligible(freshExternal), true);

    const handler = createProductsHandler({
      findProducts: async () => [staleExternal, oosExternal, freshExternal],
      countProducts: async () => 1,
      findFacets: async () => ({ stores: ["Aura Store"], categories: ["shirts"] }),
    });

    const res = await handler(new Request("http://localhost/api/products"));
    const body = await res.json();
    assert.strictEqual(body.products.length, 1);
    assert.strictEqual(body.products[0].id, "fresh-1");
  });

  test("/api/out handles out_of_stock and dead store links by updating availability and returning friendly errors", async () => {
    const prevAllowed = process.env.OUTBOUND_ALLOWED_DOMAINS;
    process.env.OUTBOUND_ALLOWED_DOMAINS = "aurafit-quuo6ara.myshopify.com";

    try {
      const updatedCalls = [];

      // 1. Already out_of_stock
      const oosHandler = createOutHandler({
        findProductById: async () => ({
          _id: "p-oos",
          source: "shopify",
          availability: "out_of_stock",
          purchaseUrl: "https://aurafit-quuo6ara.myshopify.com/products/oos",
        }),
        updateAvailability: async (id, status) => updatedCalls.push([id, status]),
        checkDestinationAlive: async () => ({ alive: true }),
        logClick: async () => {},
      });

      const oosRes = await oosHandler(new Request("http://localhost/api/out?id=p-oos"));
      assert.strictEqual(oosRes.status, 410);
      const oosBody = await oosRes.json();
      assert.match(oosBody.error, /out of stock/i);

      // 2. Store returns 404 -> marks out_of_stock and returns friendly 410
      const deadHandler = createOutHandler({
        findProductById: async () => ({
          _id: "p-dead",
          source: "shopify",
          availability: "in_stock",
          purchaseUrl: "https://aurafit-quuo6ara.myshopify.com/products/gone",
        }),
        updateAvailability: async (id, status) => updatedCalls.push([id, status]),
        checkDestinationAlive: async () => ({ alive: false, status: 404 }),
        logClick: async () => {},
      });

      const deadRes = await deadHandler(new Request("http://localhost/api/out?id=p-dead"));
      assert.strictEqual(deadRes.status, 410);
      const deadBody = await deadRes.json();
      assert.match(deadBody.error, /no longer available/i);
      assert.deepStrictEqual(updatedCalls, [["p-dead", "out_of_stock"]]);

      // 3. Alive link redirects with 302
      const aliveHandler = createOutHandler({
        findProductById: async () => ({
          _id: "p-ok",
          source: "shopify",
          availability: "in_stock",
          purchaseUrl: "https://aurafit-quuo6ara.myshopify.com/products/ok",
        }),
        updateAvailability: async () => {},
        checkDestinationAlive: async () => ({ alive: true, status: 200 }),
        logClick: async () => {},
      });

      const okRes = await aliveHandler(new Request("http://localhost/api/out?id=p-ok"));
      assert.strictEqual(okRes.status, 302);
      assert.strictEqual(okRes.headers.get("location"), "https://aurafit-quuo6ara.myshopify.com/products/ok");
    } finally {
      if (prevAllowed === undefined) delete process.env.OUTBOUND_ALLOWED_DOMAINS;
      else process.env.OUTBOUND_ALLOWED_DOMAINS = prevAllowed;
    }
  });

  test("getCatalogSyncHealth returns counts, lastSyncedAt, and staleProducts, and falls back to Unknown when DB fails", async () => {
    const syncTime = new Date("2026-12-18T12:00:00.000Z");

    const okHealth = await getCatalogSyncHealth({
      getCollection: async () => ({
        aggregate: () => ({
          toArray: async () => [
            { _id: "seed", count: 34 },
            { _id: "shopify", count: 8 },
          ],
        }),
        find: () => ({
          toArray: async () => [{ lastSyncedAt: syncTime }],
        }),
        countDocuments: async () => 2,
      }),
    });

    assert.strictEqual(okHealth.countsBySource, "seed: 34, shopify: 8");
    assert.strictEqual(okHealth.lastSyncedAt, "2026-12-18T12:00:00.000Z");
    assert.strictEqual(okHealth.staleProducts, 2);

    const dbFailHealth = await getCatalogSyncHealth({
      getCollection: async () => {
        throw new Error("DB unreachable");
      },
    });

    assert.strictEqual(dbFailHealth.countsBySource, "Unknown");
    assert.strictEqual(dbFailHealth.lastSyncedAt, "Unknown");
    assert.strictEqual(dbFailHealth.staleProducts, "Unknown");
  });
});
