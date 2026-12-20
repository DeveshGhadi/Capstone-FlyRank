import test, { describe } from "node:test";
import assert from "node:assert/strict";
import {
  buildExploreProductsHref,
  vibeCategories,
} from "../src/lib/exploreCategories.js";

describe("Explore category product links", () => {
  test("all vibe tiles use existing catalog category fields", () => {
    assert.equal(vibeCategories.length, 6);
    assert.deepEqual(
      vibeCategories.map((vibe) => vibe.category),
      ["sweaters", "jackets", "t-shirts", "shirts", "dresses", "trousers"],
    );
  });

  test("builds exact product query URLs", () => {
    assert.equal(buildExploreProductsHref("t-shirts"), "/products?category=t-shirts");
    assert.equal(buildExploreProductsHref("  dresses  "), "/products?category=dresses");
  });

  test("falls back to unfiltered products for an invalid category", () => {
    assert.equal(buildExploreProductsHref(""), "/products");
    assert.equal(buildExploreProductsHref(null), "/products");
  });
});
