import test, { describe } from "node:test";
import assert from "node:assert/strict";
import {
  AFFILIATE_DISCLOSURE_TEXT,
  NEUTRAL_DISCLOSURE_TEXT,
  buildOutboundUrl,
  formatPrice,
  getPriceAsOfLabel,
  getProductDisclosureText,
  isDemoProduct,
  isPlaceholderUrl,
} from "../src/lib/products/affiliate.js";
import { serializeProduct } from "../src/app/api/match-products/route.js";

describe("Phase 5 — Prompt 9: Product Card, Disclosure, and Demo Labelling Helpers", () => {
  test("formatPrice formats INR with Indian digit grouping and supports currency override", () => {
    assert.strictEqual(formatPrice(1499), "₹1,499");
    assert.strictEqual(formatPrice(125000, "INR"), "₹1,25,000");
    assert.strictEqual(formatPrice(null), null);
    assert.strictEqual(formatPrice(NaN), null);
  });

  test("buildOutboundUrl encodes product IDs into /api/out", () => {
    assert.strictEqual(buildOutboundUrl("abc123"), "/api/out?id=abc123");
    assert.strictEqual(buildOutboundUrl(""), null);
    assert.strictEqual(buildOutboundUrl(null), null);
  });

  test("isPlaceholderUrl flags example.com and invalid URLs, allows real store and /api/out URLs", () => {
    assert.strictEqual(isPlaceholderUrl("https://example.com/products/shirt"), true);
    assert.strictEqual(isPlaceholderUrl("https://www.example.com/item"), true);
    assert.strictEqual(isPlaceholderUrl(""), true);
    assert.strictEqual(isPlaceholderUrl("/api/out?id=123"), false);
    assert.strictEqual(isPlaceholderUrl("https://aurafit-quuo6ara.myshopify.com/products/shirt"), false);
  });

  test("isDemoProduct detects isDemo flag and mock/demo-feed sources", () => {
    assert.strictEqual(isDemoProduct({ isDemo: true, source: "shopify" }), true);
    assert.strictEqual(isDemoProduct({ source: "mock" }), true);
    assert.strictEqual(isDemoProduct({ source: "demo-feed" }), true);
    assert.strictEqual(isDemoProduct({ source: "shopify", isDemo: false }), false);
    assert.strictEqual(isDemoProduct({ source: "seed" }), false);
  });

  test("getProductDisclosureText returns neutral wording unless affiliate is active", () => {
    const prevAffiliate = process.env.AFFILIATE_ACTIVE;
    const prevPublicAffiliate = process.env.NEXT_PUBLIC_AFFILIATE_ACTIVE;
    delete process.env.AFFILIATE_ACTIVE;
    delete process.env.NEXT_PUBLIC_AFFILIATE_ACTIVE;

    try {
      assert.strictEqual(getProductDisclosureText([{ source: "shopify" }]), NEUTRAL_DISCLOSURE_TEXT);
      assert.strictEqual(
        getProductDisclosureText([{ source: "amazon-in" }]),
        AFFILIATE_DISCLOSURE_TEXT,
      );

      process.env.AFFILIATE_ACTIVE = "true";
      assert.strictEqual(getProductDisclosureText([{ source: "shopify" }]), AFFILIATE_DISCLOSURE_TEXT);
    } finally {
      if (prevAffiliate === undefined) delete process.env.AFFILIATE_ACTIVE;
      else process.env.AFFILIATE_ACTIVE = prevAffiliate;

      if (prevPublicAffiliate === undefined) delete process.env.NEXT_PUBLIC_AFFILIATE_ACTIVE;
      else process.env.NEXT_PUBLIC_AFFILIATE_ACTIVE = prevPublicAffiliate;
    }
  });

  test("getPriceAsOfLabel shows date only when older than threshold", () => {
    const recent = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const stale = new Date(Date.now() - 10 * 24 * 60 * 60 * 1000);

    assert.strictEqual(getPriceAsOfLabel(recent, 7), null);
    const label = getPriceAsOfLabel(stale, 7);
    assert.ok(typeof label === "string" && label.startsWith("Price as of "));
  });

  test("serializeProduct omits purchaseUrl for seed products without store/purchaseUrl or placeholder links", () => {
    const seedProduct = serializeProduct({
      _id: { toString: () => "seed1" },
      name: "Seed Sweater",
      category: "sweaters",
      brand: "Aura Basics",
      price: 1499,
      image: "https://placehold.co/600x800",
      productUrl: "https://example.com/products/seed-sweater",
      source: "seed",
    });

    assert.strictEqual(seedProduct.store, null);
    assert.strictEqual(seedProduct.purchaseUrl, null);
    assert.strictEqual(seedProduct.isDemo, false);

    const demoProduct = serializeProduct({
      _id: { toString: () => "demo1" },
      name: "Demo Kurta",
      category: "kurtas",
      brand: "Demo Brand",
      price: 1499,
      image: "https://placehold.co/600x800",
      productUrl: "https://example.com/demo",
      purchaseUrl: "https://example.com/demo",
      source: "demo-feed",
      store: "Demo Store",
    });

    assert.strictEqual(demoProduct.isDemo, true);
    assert.strictEqual(demoProduct.purchaseUrl, null);
  });
});
