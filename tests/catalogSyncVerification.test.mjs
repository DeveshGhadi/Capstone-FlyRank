import test, { describe, after } from "node:test";
import assert from "node:assert/strict";
import clientPromise from "../src/lib/db/mongodb.js";
import { getProductsCollection } from "../src/models/Product.js";

describe("Phase 5 — Catalog Sync Verification", () => {
  test("MongoDB contains 34 seed products and 5 synced mock products", async () => {
    const collection = await getProductsCollection();

    // 1. Verify seed products are completely intact
    const seedCount = await collection.countDocuments({
      $or: [{ source: "seed" }, { source: { $exists: false } }, { source: null }],
    });
    assert.strictEqual(seedCount, 34, "Expected exactly 34 seed products in database");

    // 2. Verify mock products
    const mockProducts = await collection.find({ source: "mock" }).toArray();
    assert.strictEqual(mockProducts.length, 5, "Expected exactly 5 mock products in database");

    // 3. Verify fields of synced mock products
    for (const doc of mockProducts) {
      assert.strictEqual(doc.source, "mock");
      assert.strictEqual(doc.isDemo, true);
      assert.strictEqual(doc.currency, "INR");
      assert.strictEqual(typeof doc.price, "number");
      assert.strictEqual(doc.price > 0, true);
      assert.strictEqual(typeof doc.image, "string");
      assert.strictEqual(doc.image.startsWith("https://placehold.co"), true);
      assert.strictEqual(typeof doc.purchaseUrl, "string");
      assert.strictEqual(doc.purchaseUrl.startsWith("https://example.com"), true);
      assert.strictEqual(typeof doc.clothingType, "string");
      assert.strictEqual(typeof doc.category, "string");
      assert.strictEqual(doc.availability, "in_stock");
      assert.strictEqual(doc.lastSyncedAt instanceof Date, true);
      assert.strictEqual(Boolean(doc.externalId), true);
    }

    // 4. Verify compound unique index
    const indexes = await collection.indexes();
    const compoundIndex = indexes.find(
      (idx) => idx.key?.source === 1 && idx.key?.externalId === 1
    );
    assert.notStrictEqual(compoundIndex, undefined, "Compound partial index (source, externalId) must exist");
    assert.strictEqual(compoundIndex.unique, true, "Compound index must be unique");
  });

  after(async () => {
    const client = await clientPromise;
    await client.close();
  });
});
