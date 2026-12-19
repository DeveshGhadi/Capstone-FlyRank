import test, { describe, before, after } from "node:test";
import assert from "node:assert/strict";
import clientPromise from "../src/lib/db/mongodb.js";
import { getProductsCollection, Product } from "../src/models/Product.js";
import {
  isAllowedImageHost,
  getAllowedImageHosts,
  inspectCatalogImageHosts,
  isSourceAllowedForEmbedding,
  isAllowedOutboundUrl,
} from "../src/lib/products/imageAllowlist.js";
import {
  hasCurrentProductImageEmbedding,
  PRODUCT_IMAGE_EMBEDDING_MODEL,
  PRODUCT_IMAGE_EMBEDDING_DIMENSIONS,
} from "../src/lib/ai/productImageEmbedding.js";

describe("Phase 5 — Prompt 6: External Product Images & Hosting Security", () => {
  let collection;
  const tempIds = [];

  before(async () => {
    collection = await getProductsCollection();
  });

  after(async () => {
    if (tempIds.length > 0) {
      await collection.deleteMany({ _id: { $in: tempIds } });
    }
  });

  describe("1. Image Allowlist & Outbound Security (No Wildcards)", () => {
    test("allowlist strictly requires exact host match and rejects wildcard subdomains", () => {
      const allowed = ["cdn.shopify.com", "placehold.co"];
      assert.strictEqual(isAllowedImageHost("https://cdn.shopify.com/files/img.jpg", allowed), true);
      assert.strictEqual(isAllowedImageHost("https://placehold.co/600x800", allowed), true);

      // No wildcards
      assert.strictEqual(isAllowedImageHost("https://sub.cdn.shopify.com/img.jpg", allowed), false);
      assert.strictEqual(isAllowedImageHost("https://attacker-cdn.shopify.com/img.jpg", allowed), false);
      assert.strictEqual(isAllowedImageHost("https://placehold.co.evil.com/img.jpg", allowed), false);
    });

    test("unauthorized retailer CDNs are strictly rejected", () => {
      assert.strictEqual(isAllowedImageHost("https://m.media-amazon.com/images/I/71.jpg"), false);
      assert.strictEqual(isAllowedImageHost("https://assets.myntassets.com/h_1440/img.jpg"), false);
      assert.strictEqual(isAllowedImageHost("https://assets.ajio.com/medias/img.jpg"), false);
    });

    test("outbound link validator ensures public HTTPS URLs without credentials", () => {
      assert.strictEqual(isAllowedOutboundUrl("https://example.com/products/item", ["example.com"]), true);
      assert.strictEqual(isAllowedOutboundUrl("https://unlisted.example.org/products/item", ["example.com"]), false);
      assert.strictEqual(isAllowedOutboundUrl("http://example.com/products/item", ["example.com"]), false);
      assert.strictEqual(isAllowedOutboundUrl("https://user:pass@example.com/products/item", ["example.com"]), false);
      assert.strictEqual(isAllowedOutboundUrl("https://localhost:8080/products/item", ["localhost"]), false);
      assert.strictEqual(isAllowedOutboundUrl("https://192.168.1.1/products/item", ["192.168.1.1"]), false);
    });
  });

  describe("2. Provider Terms & Embedding Safety", () => {
    test("verifies embedding source whitelist (protects from logging unverified images)", () => {
      assert.strictEqual(isSourceAllowedForEmbedding("mock"), true);
      assert.strictEqual(isSourceAllowedForEmbedding("shopify"), true);
      assert.strictEqual(isSourceAllowedForEmbedding("feed"), true);
      assert.strictEqual(isSourceAllowedForEmbedding("amazon-in"), false, "Third-party terms forbid embedding");
      assert.strictEqual(isSourceAllowedForEmbedding("unverified-scraper"), false);
    });
  });

  describe("3. Catalog Host Audit Check", () => {
    test("inspectCatalogImageHosts flags unauthorized hosts correctly", () => {
      const sample = [
        { name: "Valid Mock", image: "https://placehold.co/600x800/222/fff", source: "mock" },
        { name: "Unauthorized Retailer", image: "https://m.media-amazon.com/item.jpg", source: "external" },
      ];
      const audit = inspectCatalogImageHosts(sample, ["placehold.co"]);
      assert.strictEqual(audit.distinctHosts.includes("m.media-amazon.com"), true);
      assert.strictEqual(audit.unauthorizedHosts.includes("m.media-amazon.com"), true);
      assert.strictEqual(audit.flaggedCount, 1);
    });
  });

  describe("4. Graceful Degradation for Non-Allowlisted / Broken / Missing Images", () => {
    test("product with non-allowlisted host is preserved in catalog and marked unsupported_host", async () => {
      const testDoc = {
        name: "Test Product With Unauthorized CDN",
        source: "mock",
        externalId: `test-unauth-${Date.now()}`,
        image: "https://unauthorized-cdn.com/product.jpg",
        price: 1299,
        currency: "INR",
        productUrl: "https://example.com/products/test-unauth",
        purchaseUrl: "https://example.com/products/test-unauth",
        clothingType: "tops",
        category: "shirts",
        brand: "TestBrand",
        colors: ["blue"],
        patterns: ["solid"],
        styleTags: ["casual"],
        availability: "in_stock",
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const insertResult = await collection.insertOne(testDoc);
      tempIds.push(insertResult.insertedId);

      // Verify product is in catalog without embedding
      const inserted = await collection.findOne({ _id: insertResult.insertedId });
      assert.notStrictEqual(inserted, null);
      assert.strictEqual(inserted.imageEmbedding, undefined);

      // Check allowlist validation skips it gracefully
      const isAllowed = isAllowedImageHost(inserted.image);
      assert.strictEqual(isAllowed, false);

      // Mark image status as unsupported_host
      await Product.saveImageStatus(insertResult.insertedId, {
        imageStatus: "unsupported_host",
        imageFailureReason: "Image host 'unauthorized-cdn.com' is not on the allowed CDN host list.",
      });

      // Product still exists, has imageStatus, and has no embedding
      const updated = await collection.findOne({ _id: insertResult.insertedId });
      assert.strictEqual(updated.imageStatus, "unsupported_host");
      assert.strictEqual(typeof updated.imageFailureReason, "string");
      assert.strictEqual(updated.imageEmbedding, undefined);
    });

    test("product with missing image is preserved and marked missing_image", async () => {
      const testDoc = {
        name: "Test Product With Missing Image",
        source: "mock",
        externalId: `test-missing-${Date.now()}`,
        image: "https://placehold.co/default.jpg", // placeholder
        price: 999,
        currency: "INR",
        productUrl: "https://example.com/products/test-missing",
        clothingType: "bottoms",
        category: "pants",
        brand: "TestBrand",
        colors: ["black"],
        patterns: ["solid"],
        styleTags: ["minimalist"],
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const insertResult = await collection.insertOne(testDoc);
      tempIds.push(insertResult.insertedId);

      await Product.saveImageStatus(insertResult.insertedId, {
        imageStatus: "missing_image",
        imageFailureReason: "Product has no image URL.",
      });

      const updated = await collection.findOne({ _id: insertResult.insertedId });
      assert.strictEqual(updated.imageStatus, "missing_image");
      assert.strictEqual(updated.imageEmbedding, undefined);
    });
  });

  describe("5. Seed Products Invariance Verification", () => {
    test("seeded products embeddings remain untouched", async () => {
      const seedProductsInDb = await collection.find({
        $or: [{ source: "seed" }, { source: { $exists: false } }, { source: null }],
      }).toArray();

      assert.strictEqual(seedProductsInDb.length, 34, "Expected exactly 34 seed products");
      for (const p of seedProductsInDb) {
        assert.strictEqual(p.imageEmbedding, undefined, "Seed product embeddings must be untouched");
      }
    });
  });
});
