import test, { describe } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import { ProviderError } from "../src/lib/products/errors.js";
import {
  isAllowedImageHost,
  inspectCatalogImageHosts,
  isSourceAllowedForEmbedding,
  isAllowedOutboundUrl,
} from "../src/lib/products/imageAllowlist.js";
import { fetchWithRetry, RateLimiter } from "../src/lib/products/httpClient.js";
import { MockProductAdapter } from "../src/lib/products/adapters/mockAdapter.js";
import { FeedProductAdapter } from "../src/lib/products/adapters/feedAdapter.js";
import { ShopifyProductAdapter } from "../src/lib/products/adapters/shopifyAdapter.js";
import { getProviderAdapter, getActiveProvider, listAvailableProviders } from "../src/lib/products/adapters/registry.js";
import { validateExternalProduct } from "../src/lib/products/externalProductContract.js";

describe("Phase 5 — Prompt 4: Provider Adapter Layer", () => {
  describe("ProviderError & Secret Sanitization", () => {
    test("redacts bearer tokens, query parameters, and custom headers", () => {
      const sensitiveMsg = "Failed request to https://store.myshopify.com/api?token=shpat_secret123 with Bearer secret_abc_456 and X-Shopify-Storefront-Access-Token: topsecret";
      const err = new ProviderError(sensitiveMsg, { provider: "shopify", code: "TEST_ERROR" });

      assert.strictEqual(err.message.includes("shpat_secret123"), false);
      assert.strictEqual(err.message.includes("secret_abc_456"), false);
      assert.strictEqual(err.message.includes("topsecret"), false);
      assert.strictEqual(err.message.includes("[REDACTED]"), true);
      assert.strictEqual(err.provider, "shopify");
      assert.strictEqual(err.code, "TEST_ERROR");
    });
  });

  describe("Image Allowlist Enforcement", () => {
    test("permits default allowed HTTPS hosts", () => {
      assert.strictEqual(isAllowedImageHost("https://placehold.co/600x800/fff/000", ["placehold.co", "cdn.shopify.com"]), true);
      assert.strictEqual(isAllowedImageHost("https://cdn.shopify.com/s/files/1/001/img.jpg", ["placehold.co", "cdn.shopify.com"]), true);
    });

    test("strictly rejects wildcard subdomains (No wildcards permitted)", () => {
      assert.strictEqual(isAllowedImageHost("https://subdomain.cdn.shopify.com/image.png", ["cdn.shopify.com"]), false, "Reject subdomains without wildcard");
      assert.strictEqual(isAllowedImageHost("https://evil-placehold.co/image.jpg", ["placehold.co"]), false, "Reject spoofed domain prefix");
    });

    test("rejects untrusted domains, HTTP URLs, private IPs, and localhost", () => {
      assert.strictEqual(isAllowedImageHost("http://placehold.co/image.jpg"), false, "Reject HTTP");
      assert.strictEqual(isAllowedImageHost("https://untrusted-retailer.com/img.jpg"), false, "Reject untrusted");
      assert.strictEqual(isAllowedImageHost("https://m.media-amazon.com/img.jpg"), false, "Reject Amazon CDN without explicit permission");
      assert.strictEqual(isAllowedImageHost("https://localhost/img.jpg"), false, "Reject localhost");
      assert.strictEqual(isAllowedImageHost("https://127.0.0.1/img.jpg"), false, "Reject IP");
      assert.strictEqual(isAllowedImageHost("https://user:pass@cdn.shopify.com/img.jpg"), false, "Reject credentials");
    });

    test("inspectCatalogImageHosts audits distinct hosts and flags unauthorized hosts", () => {
      const sampleProducts = [
        { name: "P1", image: "https://placehold.co/img1.jpg", source: "mock" },
        { name: "P2", image: "https://cdn.shopify.com/img2.jpg", source: "shopify" },
        { name: "P3", image: "https://untrusted.cdn.com/img3.jpg", source: "external" },
      ];
      const audit = inspectCatalogImageHosts(sampleProducts, ["placehold.co", "cdn.shopify.com"]);
      assert.strictEqual(audit.distinctHosts.length, 3);
      assert.deepStrictEqual(audit.unauthorizedHosts, ["untrusted.cdn.com"]);
      assert.strictEqual(audit.flaggedCount, 1);
      assert.strictEqual(audit.flaggedProducts[0].name, "P3");
    });

    test("isSourceAllowedForEmbedding enforces terms rules for third-party embedding", () => {
      assert.strictEqual(isSourceAllowedForEmbedding("mock"), true);
      assert.strictEqual(isSourceAllowedForEmbedding("shopify"), true);
      assert.strictEqual(isSourceAllowedForEmbedding("feed"), true);
      assert.strictEqual(isSourceAllowedForEmbedding("amazon-in"), false, "Reject unverified retailer terms");
      assert.strictEqual(isSourceAllowedForEmbedding("unknown"), false);
      assert.strictEqual(isSourceAllowedForEmbedding(null), false);
    });

    test("isAllowedOutboundUrl validates outbound links safely", () => {
      assert.strictEqual(isAllowedOutboundUrl("https://aurafit.example.com/products/item-1", ["aurafit.example.com"]), true);
      assert.strictEqual(isAllowedOutboundUrl("https://other.example.com/products/item-1", ["aurafit.example.com"]), false);
      assert.strictEqual(isAllowedOutboundUrl("http://aurafit.example.com/products/item-1", ["aurafit.example.com"]), false);
      assert.strictEqual(isAllowedOutboundUrl("https://localhost:3000/test", ["localhost"]), false);
    });
  });

  describe("Mock Provider Adapter & Registry Integration", () => {
    test("mock adapter returns valid fashion contracts with source 'mock' and isDemo true", async () => {
      const adapter = new MockProductAdapter();
      assert.strictEqual(adapter.isEnabled(), true);

      const result = await adapter.searchProducts({ limit: 10 });
      assert.strictEqual(result.items.length > 0, true);
      assert.strictEqual(result.droppedCount, 0);

      for (const item of result.items) {
        assert.doesNotThrow(() => validateExternalProduct(item));
        assert.strictEqual(item.source, "mock");
        assert.strictEqual(item.isDemo, true);
        assert.strictEqual(item.currency, "INR");
        assert.strictEqual(item.imageUrl.startsWith("https://placehold.co"), true);
      }
    });

    test("mock adapter search filters by query and category", async () => {
      const adapter = new MockProductAdapter();

      const searchResult = await adapter.searchProducts({ query: "linen" });
      assert.strictEqual(searchResult.items.length >= 1, true);
      assert.strictEqual(searchResult.items.every((i) => i.name.toLowerCase().includes("linen")), true);

      const categoryResult = await adapter.searchProducts({ category: "trousers" });
      assert.strictEqual(categoryResult.items.length >= 1, true);
      assert.strictEqual(categoryResult.items.every((i) => i.category.toLowerCase().includes("trousers") || i.clothingType === "bottoms"), true);
    });

    test("mock adapter fetchProduct returns matching item or null", async () => {
      const adapter = new MockProductAdapter();

      const existing = await adapter.fetchProduct("mock-prod-001");
      assert.notStrictEqual(existing.item, null);
      assert.strictEqual(existing.item.externalId, "mock-prod-001");

      const missing = await adapter.fetchProduct("nonexistent-id");
      assert.strictEqual(missing.item, null);
    });

    test("registry resolves mock adapter and lists available providers", () => {
      const active = getActiveProvider();
      assert.strictEqual(typeof active.searchProducts, "function");

      const mockAdapter = getProviderAdapter("mock");
      assert.strictEqual(mockAdapter.name, "mock");

      const providers = listAvailableProviders();
      assert.strictEqual(providers.some((p) => p.key === "mock" && p.isEnabled === true), true);
      assert.strictEqual(providers.some((p) => p.key === "feed"), true);
      assert.strictEqual(providers.some((p) => p.key === "shopify"), true);
    });
  });

  describe("Feed Adapter & Ingestion Rules", () => {
    test("feed adapter reads and validates external feed items", async () => {
      const adapter = new FeedProductAdapter();
      assert.strictEqual(adapter.isEnabled(), true);

      const result = await adapter.searchProducts();
      assert.strictEqual(result.items.length >= 2, true);
      assert.strictEqual(result.droppedCount, 0);

      const first = result.items[0];
      assert.strictEqual(first.source, "feed");
      assert.strictEqual(first.currency, "INR");
      assert.doesNotThrow(() => validateExternalProduct(first));
    });

    test("feed adapter drops items with untrusted image host and invalid schema instead of throwing", async () => {
      const tempFeedPath = path.join(process.cwd(), "tests", "temp-test-feed.json");
      const testItems = [
        // 1. Valid item
        {
          id: "temp-001",
          title: "Valid Cotton Shirt",
          price: "999.00 INR",
          image_link: "https://placehold.co/600x800/fff/000?text=Shirt",
          link: "https://example.com/products/shirt",
          availability: "in_stock",
        },
        // 2. Untrusted image host -> MUST BE DROPPED
        {
          id: "temp-002",
          title: "Untrusted Image Host Item",
          price: "1299.00 INR",
          image_link: "https://untrusted-cdn-evil.com/img.jpg",
          link: "https://example.com/products/untrusted",
          availability: "in_stock",
        },
        // 3. Non-INR currency -> MUST BE DROPPED
        {
          id: "temp-003",
          title: "USD Item",
          price: "49.99 USD",
          image_link: "https://placehold.co/600x800/fff/000?text=USD",
          link: "https://example.com/products/usd",
          availability: "in_stock",
        },
        // 4. Missing required link -> MUST BE DROPPED
        {
          id: "temp-004",
          title: "Missing Link Item",
          price: "500.00 INR",
          image_link: "https://placehold.co/600x800/fff/000?text=NoLink",
          availability: "in_stock",
        },
      ];

      fs.writeFileSync(tempFeedPath, JSON.stringify(testItems, null, 2));

      try {
        const adapter = new FeedProductAdapter({ filePath: tempFeedPath });
        const result = await adapter.searchProducts();

        assert.strictEqual(result.items.length, 1, "Only 1 valid item retained");
        assert.strictEqual(result.droppedCount, 3, "3 invalid items counted and dropped");
        assert.strictEqual(result.items[0].externalId, "temp-001");
      } finally {
        if (fs.existsSync(tempFeedPath)) {
          fs.unlinkSync(tempFeedPath);
        }
      }
    });
  });

  describe("Shared HTTP Client & Mocked Shopify Storefront Adapter", () => {
    test("Shopify adapter is disabled when credentials are not configured", () => {
      const prevDomain = process.env.SHOPIFY_STORE_DOMAIN;
      const prevToken = process.env.SHOPIFY_STOREFRONT_TOKEN;
      delete process.env.SHOPIFY_STORE_DOMAIN;
      delete process.env.SHOPIFY_STOREFRONT_TOKEN;

      try {
        const adapter = new ShopifyProductAdapter({ storeDomain: "", storefrontToken: "" });
        assert.strictEqual(adapter.isEnabled(), false);
      } finally {
        if (prevDomain === undefined) delete process.env.SHOPIFY_STORE_DOMAIN;
        else process.env.SHOPIFY_STORE_DOMAIN = prevDomain;
        if (prevToken === undefined) delete process.env.SHOPIFY_STOREFRONT_TOKEN;
        else process.env.SHOPIFY_STOREFRONT_TOKEN = prevToken;
      }
    });

    test("Shopify adapter executeGraphQL throws DISABLED when credentials missing", async () => {
      const prevDomain = process.env.SHOPIFY_STORE_DOMAIN;
      const prevToken = process.env.SHOPIFY_STOREFRONT_TOKEN;
      delete process.env.SHOPIFY_STORE_DOMAIN;
      delete process.env.SHOPIFY_STOREFRONT_TOKEN;

      try {
        const adapter = new ShopifyProductAdapter({ storeDomain: "", storefrontToken: "" });
        await assert.rejects(
          () => adapter.searchProducts({ query: "dress" }),
          (err) => err instanceof ProviderError && err.code === "DISABLED"
        );
      } finally {
        if (prevDomain === undefined) delete process.env.SHOPIFY_STORE_DOMAIN;
        else process.env.SHOPIFY_STORE_DOMAIN = prevDomain;
        if (prevToken === undefined) delete process.env.SHOPIFY_STOREFRONT_TOKEN;
        else process.env.SHOPIFY_STOREFRONT_TOKEN = prevToken;
      }
    });

    test("Shopify adapter successfully maps GraphQL response with mock fetch", async () => {
      const mockGraphQLResponse = {
        data: {
          products: {
            edges: [
              {
                node: {
                  id: "gid://shopify/Product/98765",
                  title: "Festive Embroidered Silk Kurta",
                  vendor: "FabIndia Store",
                  productType: "ethnic wear",
                  availableForSale: true,
                  priceRange: {
                    minVariantPrice: {
                      amount: "3499.00",
                      currencyCode: "INR",
                    },
                  },
                  images: {
                    edges: [
                      {
                        node: {
                          url: "https://cdn.shopify.com/s/files/1/001/silk-kurta.jpg",
                          altText: "Silk Kurta",
                        },
                      },
                    ],
                  },
                  onlineStoreUrl: "https://store.example.com/products/silk-kurta",
                  handle: "silk-kurta",
                  tags: ["festive", "traditional", "silk"],
                  options: [{ name: "Color", values: ["Maroon"] }],
                },
              },
            ],
          },
        },
      };

      const customFetch = async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => mockGraphQLResponse,
      });

      const adapter = new ShopifyProductAdapter({
        storeDomain: "test-fashion.myshopify.com",
        storefrontToken: "shpat_mock_token_123",
        customFetch,
      });

      assert.strictEqual(adapter.isEnabled(), true);
      const result = await adapter.searchProducts({ query: "kurta" });

      assert.strictEqual(result.items.length, 1);
      assert.strictEqual(result.droppedCount, 0);

      const product = result.items[0];
      assert.strictEqual(product.externalId, "98765");
      assert.strictEqual(product.name, "Festive Embroidered Silk Kurta");
      assert.strictEqual(product.price, 3499.00);
      assert.strictEqual(product.currency, "INR");
      assert.strictEqual(product.store, "FabIndia Store");
      assert.strictEqual(product.source, "shopify");
      assert.doesNotThrow(() => validateExternalProduct(product));
    });

    test("Shopify adapter drops non-INR products (partial invalid items)", async () => {
      const mockGraphQLResponse = {
        data: {
          products: {
            edges: [
              {
                node: {
                  id: "gid://shopify/Product/1",
                  title: "Valid INR Product",
                  vendor: "Test Vendor",
                  priceRange: { minVariantPrice: { amount: "1500.00", currencyCode: "INR" } },
                  images: { edges: [{ node: { url: "https://cdn.shopify.com/valid.jpg" } }] },
                  onlineStoreUrl: "https://example.com/inr-item",
                },
              },
              {
                node: {
                  id: "gid://shopify/Product/2",
                  title: "Invalid USD Product",
                  vendor: "Test Vendor",
                  priceRange: { minVariantPrice: { amount: "25.00", currencyCode: "USD" } },
                  images: { edges: [{ node: { url: "https://cdn.shopify.com/usd.jpg" } }] },
                  onlineStoreUrl: "https://example.com/usd-item",
                },
              },
            ],
          },
        },
      };

      const customFetch = async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => mockGraphQLResponse,
      });

      const adapter = new ShopifyProductAdapter({
        storeDomain: "test-fashion.myshopify.com",
        storefrontToken: "shpat_mock_token_123",
        customFetch,
      });

      const result = await adapter.searchProducts();
      assert.strictEqual(result.items.length, 1);
      assert.strictEqual(result.droppedCount, 1);
      assert.strictEqual(result.items[0].externalId, "1");
    });

    test("Shopify adapter handles empty result gracefully", async () => {
      const mockEmptyResponse = { data: { products: { edges: [] } } };
      const customFetch = async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "application/json" }),
        json: async () => mockEmptyResponse,
      });

      const adapter = new ShopifyProductAdapter({
        storeDomain: "test.myshopify.com",
        storefrontToken: "token",
        customFetch,
      });

      const result = await adapter.searchProducts({ query: "nomatch" });
      assert.strictEqual(result.items.length, 0);
      assert.strictEqual(result.totalFound, 0);
      assert.strictEqual(result.droppedCount, 0);
    });

    test("HTTP Client throws MALFORMED_PAYLOAD on non-JSON response", async () => {
      const customFetch = async () => ({
        ok: true,
        status: 200,
        headers: new Headers({ "content-type": "text/html" }),
        json: async () => {
          throw new Error("Unexpected token < in JSON");
        },
      });

      const adapter = new ShopifyProductAdapter({
        storeDomain: "test.myshopify.com",
        storefrontToken: "token",
        customFetch,
      });

      await assert.rejects(
        () => adapter.searchProducts(),
        (err) => err instanceof ProviderError && err.code === "MALFORMED_PAYLOAD"
      );
    });

    test("HTTP Client retries on 500 and fails after max retries", async () => {
      let attempts = 0;
      const fakeFetch = async () => {
        attempts++;
        return {
          ok: false,
          status: 502,
          headers: new Headers(),
        };
      };

      // Pass fakeFetch as global or test fetchWithRetry
      const originalFetch = globalThis.fetch;
      globalThis.fetch = fakeFetch;

      try {
        await assert.rejects(
          () => fetchWithRetry("https://example.com/test", { maxRetries: 2, timeoutMs: 1000 }),
          (err) => err instanceof ProviderError && err.code === "UPSTREAM_ERROR"
        );
        assert.strictEqual(attempts, 3, "Attempted initial request + 2 retries");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    test("HTTP Client does not retry non-429 4xx errors", async () => {
      let attempts = 0;
      const fakeFetch = async () => {
        attempts++;
        return {
          ok: false,
          status: 401,
          headers: new Headers(),
        };
      };

      const originalFetch = globalThis.fetch;
      globalThis.fetch = fakeFetch;

      try {
        await assert.rejects(
          () => fetchWithRetry("https://example.com/test", { maxRetries: 2 }),
          (err) => err instanceof ProviderError && err.code === "AUTHENTICATION_FAILED"
        );
        assert.strictEqual(attempts, 1, "Must never retry 401");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    test("HTTP Client enforces hard stop on repeated 429", async () => {
      let attempts = 0;
      const fakeFetch = async () => {
        attempts++;
        return {
          ok: false,
          status: 429,
          headers: new Headers({ "retry-after": "1" }),
        };
      };

      const originalFetch = globalThis.fetch;
      globalThis.fetch = fakeFetch;

      try {
        await assert.rejects(
          () => fetchWithRetry("https://example.com/test", { maxRetries: 2 }),
          (err) => err instanceof ProviderError && err.code === "RATE_LIMITED"
        );
        assert.strictEqual(attempts, 2, "Hard stop after 1 retry of 429");
      } finally {
        globalThis.fetch = originalFetch;
      }
    });

    test("HTTP Client aborts on timeout", async () => {
      const fakeFetch = async (_url, { signal }) => {
        return new Promise((resolve, reject) => {
          signal?.addEventListener("abort", () => {
            const err = new Error("The operation was aborted");
            err.name = "AbortError";
            reject(err);
          });
        });
      };

      const originalFetch = globalThis.fetch;
      globalThis.fetch = fakeFetch;

      try {
        await assert.rejects(
          () => fetchWithRetry("https://example.com/test", { timeoutMs: 50, maxRetries: 0 }),
          (err) => err instanceof ProviderError && err.code === "TIMEOUT"
        );
      } finally {
        globalThis.fetch = originalFetch;
      }
    });
  });
});
