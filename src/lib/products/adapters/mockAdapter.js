import { BaseProductAdapter } from "./baseAdapter.js";
import { validateExternalProduct } from "../externalProductContract.js";
import { wrapAffiliateLink } from "../affiliate.js";

/**
 * Clearly flagged in-memory mock product fixtures.
 * Uses placeholder image URLs and example.com URLs to ensure they can never
 * be mistaken for real retailers or production affiliate links.
 */
const MOCK_FIXTURES = [
  {
    source: "mock",
    externalId: "mock-prod-001",
    store: "Mock Fashion Lab",
    name: "[Mock] Oversized Minimalist Linen Shirt",
    brand: "Mock Apparel",
    imageUrl: "https://placehold.co/600x800/f5f5f0/222222?text=Mock+Linen+Shirt",
    price: 1899.00,
    currency: "INR",
    purchaseUrl: "https://example.com/mock-store/products/mock-linen-shirt",
    availability: "in_stock",
    category: "shirts",
    clothingType: "tops",
    colors: ["white", "cream"],
    styles: ["minimalist", "casual", "relaxed"],
    patterns: ["solid"],
    occasion: ["casual outing", "weekend"],
    season: ["summer", "spring"],
    isDemo: true,
  },
  {
    source: "mock",
    externalId: "mock-prod-002",
    store: "Mock Fashion Lab",
    name: "[Mock] Pleated Relaxed Fit Trousers",
    brand: "Mock Studio",
    imageUrl: "https://placehold.co/600x800/2b2d42/ffffff?text=Mock+Pleated+Trousers",
    price: 2499.00,
    currency: "INR",
    purchaseUrl: "https://example.com/mock-store/products/mock-pleated-trousers",
    availability: "in_stock",
    category: "trousers",
    clothingType: "bottoms",
    colors: ["charcoal", "black", "grey"],
    styles: ["quiet luxury", "smart casual", "tailored"],
    patterns: ["solid"],
    occasion: ["workwear", "dinner"],
    season: ["all-season"],
    isDemo: true,
  },
  {
    source: "mock",
    externalId: "mock-prod-003",
    store: "Mock Fashion Lab",
    name: "[Mock] Chunky Ribbed Wool Blend Sweater",
    brand: "Mock Knitwear",
    imageUrl: "https://placehold.co/600x800/e9ecef/111111?text=Mock+Ribbed+Sweater",
    price: 3299.00,
    currency: "INR",
    purchaseUrl: "https://example.com/mock-store/products/mock-ribbed-sweater",
    availability: "in_stock",
    category: "sweaters",
    clothingType: "outerwear",
    colors: ["olive", "beige", "khaki"],
    styles: ["cozy", "scandi", "casual"],
    patterns: ["ribbed", "textured"],
    occasion: ["casual", "outdoor"],
    season: ["autumn", "winter"],
    isDemo: true,
  },
  {
    source: "mock",
    externalId: "mock-prod-004",
    store: "Mock Fashion Lab",
    name: "[Mock] Structured Double-Breasted Trench Coat",
    brand: "Mock Outerwear",
    imageUrl: "https://placehold.co/600x800/d4a373/111111?text=Mock+Trench+Coat",
    price: 4999.00,
    currency: "INR",
    purchaseUrl: "https://example.com/mock-store/products/mock-trench-coat",
    availability: "in_stock",
    category: "outerwear",
    clothingType: "outerwear",
    colors: ["camel", "beige", "tan"],
    styles: ["classic", "elegant", "smart casual"],
    patterns: ["solid"],
    occasion: ["commute", "travel"],
    season: ["autumn", "transitional"],
    isDemo: true,
  },
  {
    source: "mock",
    externalId: "mock-prod-005",
    store: "Mock Fashion Lab",
    name: "[Mock] Vintage Distressed Denim Jacket",
    brand: "Mock Denim",
    imageUrl: "https://placehold.co/600x800/1d3557/ffffff?text=Mock+Denim+Jacket",
    price: 3499.00,
    currency: "INR",
    purchaseUrl: "https://example.com/mock-store/products/mock-denim-jacket",
    availability: "in_stock",
    category: "jackets",
    clothingType: "outerwear",
    colors: ["indigo", "dark blue"],
    styles: ["streetwear", "casual", "vintage"],
    patterns: ["solid"],
    occasion: ["everyday", "college"],
    season: ["all-season"],
    isDemo: true,
  },
];

/**
 * Mock provider adapter returning zero-credential demo fashion items.
 * All items have source "mock" and isDemo: true.
 */
export class MockProductAdapter extends BaseProductAdapter {
  constructor() {
    super("mock");
  }

  isEnabled() {
    return true;
  }

  async searchProducts({ query, category, limit = 20 } = {}) {
    let filtered = MOCK_FIXTURES;

    if (category) {
      const normCat = category.toLowerCase().trim();
      filtered = filtered.filter((item) =>
        item.category.toLowerCase().includes(normCat) ||
        item.clothingType.toLowerCase().includes(normCat)
      );
    }

    if (query) {
      const qTokens = query.toLowerCase().split(/\s+/).filter(Boolean);
      filtered = filtered.filter((item) => {
        const searchText = [
          item.name,
          item.brand,
          item.category,
          item.clothingType,
          ...item.styles,
          ...item.colors,
          ...item.patterns,
        ]
          .join(" ")
          .toLowerCase();

        return qTokens.every((token) => searchText.includes(token));
      });
    }

    const cappedLimit = Math.max(1, Math.min(100, Number(limit) || 20));
    const items = filtered.slice(0, cappedLimit).map((item) => {
      const valid = validateExternalProduct({
        ...item,
        lastSyncedAt: new Date(),
      });
      valid.purchaseUrl = wrapAffiliateLink(valid.purchaseUrl);
      return valid;
    });

    return {
      items,
      totalFound: filtered.length,
      droppedCount: 0,
    };
  }

  async fetchProduct(externalId) {
    if (!externalId) {
      return { item: null };
    }

    const cleanId = String(externalId).trim();
    const item = MOCK_FIXTURES.find((f) => f.externalId === cleanId);
    if (!item) {
      return { item: null };
    }

    const valid = validateExternalProduct({
      ...item,
      lastSyncedAt: new Date(),
    });
    valid.purchaseUrl = wrapAffiliateLink(valid.purchaseUrl);

    return { item: valid };
  }
}
