import test, { describe, after } from "node:test";
import assert from "node:assert/strict";
import { execSync } from "node:child_process";
import path from "node:path";
import clientPromise from "../src/lib/db/mongodb.js";
import { getProductsCollection } from "../src/models/Product.js";

describe("Phase 5 — Seed Script External Product Preservation", () => {
  test("seedDatabase does not delete external products", async () => {
    const collection = await getProductsCollection();

    const testExternalId = `test-preserve-${Date.now()}`;
    const testDoc = {
      name: "Temporary External Preservation Test Item",
      source: "mock",
      externalId: testExternalId,
      store: "Test Store",
      image: "https://placehold.co/600x800/fff/000?text=PreserveTest",
      price: 1999,
      currency: "INR",
      purchaseUrl: "https://example.com/test-preserve",
      productUrl: "https://example.com/test-preserve",
      availability: "in_stock",
      clothingType: "tops",
      category: "shirts",
      brand: "PreserveBrand",
      colors: ["black"],
      patterns: ["solid"],
      styleTags: ["test"],
      isDemo: true,
      lastSyncedAt: new Date(),
    };

    // Insert external document
    await collection.insertOne(testDoc);

    try {
      // Run seed script
      const scriptPath = path.resolve(process.cwd(), "scripts", "seedDatabase.mjs");
      execSync(`node "${scriptPath}"`, {
        cwd: process.cwd(),
        stdio: "pipe",
        env: { ...process.env, NODE_ENV: "development" },
      });

      // Verify the external document survived
      const found = await collection.findOne({ externalId: testExternalId });
      assert.notStrictEqual(found, null, "External document must survive seedDatabase execution");
      assert.strictEqual(found.externalId, testExternalId);

      // Verify seed products are intact (34 seed documents)
      const seedCount = await collection.countDocuments({
        $or: [{ source: "seed" }, { source: { $exists: false } }, { source: null }],
      });
      assert.strictEqual(seedCount, 34, "Expected exactly 34 seed products");
    } finally {
      // Clean up test document
      await collection.deleteOne({ externalId: testExternalId });
    }
  });

  after(async () => {
    const client = await clientPromise;
    await client.close();
  });
});
