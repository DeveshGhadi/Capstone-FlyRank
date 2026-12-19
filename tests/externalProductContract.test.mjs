import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test, { describe } from "node:test";
import { fileURLToPath } from "node:url";

import {
  parsePrice,
  validateHttpsUrl,
  validateExternalProduct,
  mapExternalToProduct,
  mapGoogleMerchantFeedItem,
  mapShopifyProductNode,
  VALID_SOURCES,
} from "../src/lib/products/externalProductContract.js";
import { ProductSchema, validateProduct } from "../src/models/Product.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const seedPath = path.resolve(__dirname, "../src/data/products.json");
const seedProducts = JSON.parse(fs.readFileSync(seedPath, "utf8"));

describe("Phase 5 — Unified External Product Contract & Schema Extension", () => {
  describe("Price & Currency Validation", () => {
    test("accepts valid numeric INR prices", () => {
      const res = parsePrice(1499);
      assert.equal(res.price, 1499);
      assert.equal(res.currency, "INR");

      const res2 = parsePrice(1499.5);
      assert.equal(res2.price, 1499.5);
      assert.equal(res2.currency, "INR");
    });

    test("accepts valid string prices with INR tags or symbols", () => {
      assert.equal(parsePrice("1499.00 INR").price, 1499);
      assert.equal(parsePrice("₹ 2499.50").price, 2499.5);
      assert.equal(parsePrice("999").price, 999);
    });

    test("rejects non-INR currency strings and foreign currency symbols", () => {
      assert.throws(() => parsePrice("1499.00 USD"), /Currency must be INR/);
      assert.throws(() => parsePrice("50.00 EUR"), /Currency must be INR/);
      assert.throws(() => parsePrice("$49.99"), /Foreign currency symbol/);
      assert.throws(() => parsePrice("£35.00"), /Foreign currency symbol/);
    });

    test("rejects negative, NaN, and non-finite prices", () => {
      assert.throws(() => parsePrice(-50), /cannot be negative/);
      assert.throws(() => parsePrice(NaN), /valid finite number/);
      assert.throws(() => parsePrice(Infinity), /valid finite number/);
      assert.throws(() => parsePrice("invalid"), /valid finite number/);
    });
  });

  describe("HTTPS URL Validation", () => {
    test("accepts valid https URLs", () => {
      assert.equal(validateHttpsUrl("https://assets.myntassets.com/item.jpg"), "https://assets.myntassets.com/item.jpg");
    });

    test("rejects http URLs, non-URLs, and empty strings", () => {
      assert.throws(() => validateHttpsUrl("http://insecure.com/item.jpg"), /must use HTTPS/);
      assert.throws(() => validateHttpsUrl("not-a-url"), /must be a valid URL/);
      assert.throws(() => validateHttpsUrl(""), /is required/);
    });
  });

  describe("Contract Validation (validateExternalProduct)", () => {
    const validCandidate = {
      source: "feed",
      externalId: "ext-101",
      store: "Ajio",
      name: "Classic Linen Button-Down Shirt",
      brand: "Urban Threads",
      imageUrl: "https://assets.ajio.com/images/shirt.jpg",
      price: 1899,
      currency: "INR",
      purchaseUrl: "https://ajio.com/p/shirt-101",
      availability: "in_stock",
      category: "shirts",
      clothingType: "tops",
      colors: ["white"],
      patterns: ["solid"],
      styleTags: ["casual", "summer"],
    };

    test("passes valid external product contract", () => {
      const validated = validateExternalProduct(validCandidate);
      assert.equal(validated.name, "Classic Linen Button-Down Shirt");
      assert.equal(validated.price, 1899);
      assert.equal(validated.currency, "INR");
      assert.equal(validated.source, "feed");
    });

    test("rejects invalid or unknown sources", () => {
      assert.throws(() => validateExternalProduct({ ...validCandidate, source: "untrusted-source" }));
      assert.throws(() => validateExternalProduct({ ...validCandidate, source: "external" })); // generic external forbidden
    });

    test("rejects when required field is missing", () => {
      // Missing name
      assert.throws(() => validateExternalProduct({ ...validCandidate, name: "" }));
      // Missing imageUrl
      assert.throws(() => validateExternalProduct({ ...validCandidate, imageUrl: "" }));
      // Missing price
      assert.throws(() => validateExternalProduct({ ...validCandidate, price: undefined }));
      // Missing purchaseUrl
      assert.throws(() => validateExternalProduct({ ...validCandidate, purchaseUrl: "" }));
      // Missing externalId
      assert.throws(() => validateExternalProduct({ ...validCandidate, externalId: "" }));
      // Missing store
      assert.throws(() => validateExternalProduct({ ...validCandidate, store: "" }));
    });

    test("rejects non-https imageUrl or purchaseUrl", () => {
      assert.throws(() => validateExternalProduct({ ...validCandidate, imageUrl: "http://example.com/pic.jpg" }));
      assert.throws(() => validateExternalProduct({ ...validCandidate, purchaseUrl: "http://example.com/buy" }));
    });
  });

  describe("Contract to Product Model Mapping (mapExternalToProduct)", () => {
    test("maps contract fields into Product model format and derives missing taxonomy", () => {
      const contract = {
        source: "shopify",
        externalId: "shop-99",
        store: "D2C Apparel",
        name: "Oversized Corduroy Trench Jacket",
        imageUrl: "https://cdn.shopify.com/products/jacket.jpg",
        price: "2999.00 INR",
        currency: "INR",
        purchaseUrl: "https://store.myshopify.com/products/jacket",
      };

      const mapped = mapExternalToProduct(contract);

      assert.equal(mapped.name, "Oversized Corduroy Trench Jacket");
      assert.equal(mapped.price, 2999);
      assert.equal(mapped.currency, "INR");
      assert.equal(mapped.image, "https://cdn.shopify.com/products/jacket.jpg");
      assert.equal(mapped.productUrl, "https://store.myshopify.com/products/jacket");
      assert.equal(mapped.purchaseUrl, "https://store.myshopify.com/products/jacket");
      assert.equal(mapped.brand, "D2C Apparel"); // defaulted to store
      assert.equal(mapped.clothingType, "outerwear"); // derived from keyword "jacket"
      assert.equal(mapped.category, "jackets"); // derived from keyword "jacket"
      assert.ok(Array.isArray(mapped.patterns));
      assert.ok(Array.isArray(mapped.colors));

      // Must validate under ProductSchema
      assert.doesNotThrow(() => ProductSchema.parse(mapped));
    });
  });

  describe("Feed & Shopify Specialized Mappers", () => {
    test("maps Google Merchant Center feed item", () => {
      const feedItem = {
        id: "GMC-8821",
        title: "Floral Chiffon Summer Dress",
        brand: "Zara India",
        price: "2490.00 INR",
        image_link: "https://assets.zara.com/dress.jpg",
        link: "https://zara.com/in/dress",
        availability: "in_stock",
        product_type: "dresses",
        color: "yellow",
        pattern: "floral",
        description: "Elegant floral dress for sunny days",
      };

      const mapped = mapGoogleMerchantFeedItem(feedItem, {
        source: "feed",
        store: "Zara India",
      });

      assert.equal(mapped.externalId, "GMC-8821");
      assert.equal(mapped.price, 2490);
      assert.equal(mapped.currency, "INR");
      assert.equal(mapped.store, "Zara India");
      assert.equal(mapped.brand, "Zara India");
      assert.equal(mapped.imageUrl, "https://assets.zara.com/dress.jpg");
      assert.equal(mapped.purchaseUrl, "https://zara.com/in/dress");
      assert.deepEqual(mapped.colors, ["yellow"]);
      assert.deepEqual(mapped.patterns, ["floral"]);
    });

    test("maps Shopify Storefront API GraphQL node", () => {
      const shopifyNode = {
        id: "gid://shopify/Product/78912345",
        title: "Raw Denim Baggy Jeans",
        vendor: "Urban Outfitters",
        availableForSale: true,
        productType: "jeans",
        tags: ["denim", "streetwear", "casual"],
        options: [{ name: "Color", values: ["blue", "black"] }],
        priceRange: {
          minVariantPrice: {
            amount: "3499.00",
            currencyCode: "INR",
          },
        },
        images: {
          edges: [{ node: { url: "https://cdn.shopify.com/jeans.jpg" } }],
        },
        onlineStoreUrl: "https://mybrand.in/products/raw-denim-jeans",
      };

      const mapped = mapShopifyProductNode(shopifyNode, {
        storeName: "Urban Store",
        storefrontUrl: "https://mybrand.in",
        source: "shopify",
      });

      assert.equal(mapped.externalId, "78912345");
      assert.equal(mapped.price, 3499);
      assert.equal(mapped.currency, "INR");
      assert.equal(mapped.store, "Urban Store");
      assert.equal(mapped.brand, "Urban Outfitters");
      assert.equal(mapped.imageUrl, "https://cdn.shopify.com/jeans.jpg");
      assert.equal(mapped.purchaseUrl, "https://mybrand.in/products/raw-denim-jeans");
      assert.deepEqual(mapped.colors, ["blue", "black"]);
    });

    test("Shopify mapper rejects non-INR currency", () => {
      const nonInrNode = {
        id: "gid://shopify/Product/123",
        title: "US Item",
        priceRange: { minVariantPrice: { amount: "49.00", currencyCode: "USD" } },
      };
      assert.throws(() => mapShopifyProductNode(nonInrNode), /Shopify product currency must be INR/);
    });
  });

  describe("Backward Compatibility: Existing Seed Products Verification", () => {
    test("all 34 existing seed products still strictly validate under extended ProductSchema", () => {
      assert.equal(seedProducts.length, 34);

      for (const [index, seedItem] of seedProducts.entries()) {
        const parsed = ProductSchema.safeParse(seedItem);
        assert.ok(
          parsed.success,
          `Seed product [${index + 1}/34] "${seedItem.name}" failed schema validation: ${JSON.stringify(parsed.error?.issues)}`,
        );

        // Verify default fallbacks for seed products
        assert.equal(parsed.data.source, "seed");
        assert.equal(parsed.data.currency, "INR");
        assert.equal(parsed.data.availability, "in_stock");

        // Verify validateProduct function injects timestamps cleanly
        const validated = validateProduct(seedItem);
        assert.ok(validated.createdAt instanceof Date);
        assert.ok(validated.updatedAt instanceof Date);
      }
    });

    test("seed products strictly require brand and clothingType (conditional validation)", () => {
      // Product with source: "seed" missing brand must fail
      const seedMissingBrand = {
        ...seedProducts[0],
        brand: "",
        source: "seed",
      };
      const resBrand = ProductSchema.safeParse(seedMissingBrand);
      assert.equal(resBrand.success, false);
      assert.ok(resBrand.error.issues.some((i) => i.path.includes("brand")));

      // Product with source: "seed" missing clothingType must fail
      const seedMissingClothing = {
        ...seedProducts[0],
        clothingType: "",
        source: "seed",
      };
      const resClothing = ProductSchema.safeParse(seedMissingClothing);
      assert.equal(resClothing.success, false);
      assert.ok(resClothing.error.issues.some((i) => i.path.includes("clothingType")));
    });
  });
});
