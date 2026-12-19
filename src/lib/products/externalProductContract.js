import { z } from "zod";

import { normalizeAttributeList } from "../ai/attributeNormalization.js";
import { CONTEXT_STYLE_TAG_MAP, GARMENT_TAXONOMY_MAP } from "../ai/productMapping.js";

/**
 * Phase 5 — Unified External Product Contract
 *
 * Provider-independent product normalization layer.
 * Standardizes external products (Google Merchant feeds, Shopify Storefront API, demo feeds)
 * into a single unified contract compatible with the AuraFit matching pipeline and MongoDB storage.
 *
 * Principles:
 * 1. Server-safe and framework-independent (no React or MongoDB dependencies).
 * 2. Strict INR currency enforcement (non-INR products rejected at ingestion).
 * 3. Safe string trimming, bounds enforcement, and HTTPS URL validation.
 * 4. Fashion attribute derivation from existing taxonomy maps without parallel schemas.
 */

export const VALID_SOURCES = Object.freeze([
  "seed",
  "demo-feed",
  "feed",
  "shopify",
  "mock",
  "amazon-in",
]);

export const VALID_AVAILABILITIES = Object.freeze([
  "in_stock",
  "out_of_stock",
  "unknown",
]);

/**
 * Parses and validates pricing inputs according to Phase 5 rules:
 * - Accepts numeric prices (e.g. 1499, 1499.50)
 * - Accepts price strings (e.g. "1499.00 INR", "₹1499", "1499.00")
 * - Strictly enforces currency === "INR" (rejects non-INR, foreign currencies, and foreign currency symbols)
 * - Rejects non-finite, NaN, and negative prices
 * - Rounds minor-safe to 2 decimal places
 *
 * @param {number|string} rawPrice
 * @param {string} [expectedCurrency="INR"]
 * @returns {{ price: number, currency: "INR" }}
 */
export function parsePrice(rawPrice, expectedCurrency = "INR") {
  if (rawPrice === null || rawPrice === undefined) {
    throw new Error("Price is required.");
  }

  if (expectedCurrency && String(expectedCurrency).trim().toUpperCase() !== "INR") {
    throw new Error(`Currency must be INR. Rejected non-INR currency: ${expectedCurrency}.`);
  }

  let numericPrice;
  let parsedCurrency = "INR";

  if (typeof rawPrice === "number") {
    numericPrice = rawPrice;
  } else if (typeof rawPrice === "string") {
    const trimmed = rawPrice.trim();
    if (!trimmed) {
      throw new Error("Price string cannot be empty.");
    }

    if (!/\d/.test(trimmed)) {
      throw new Error("Price must be a valid finite number.");
    }

    // Check for standard 3-letter currency codes
    const currencyMatch = trimmed.match(/[A-Z]{3}/i);
    if (currencyMatch) {
      const detected = currencyMatch[0].toUpperCase();
      if (detected !== "INR") {
        throw new Error(`Currency must be INR. Rejected non-INR currency: ${detected}.`);
      }
    }

    // Check for foreign currency symbols
    if (/[$\u20AC\u00A3\u00A5]/.test(trimmed)) {
      throw new Error("Currency must be INR. Foreign currency symbol detected.");
    }

    // Strip currency symbols (₹), letters, commas, and whitespace
    const cleaned = trimmed
      .replace(/[A-Za-z₹,\s]/g, "")
      .trim();

    if (!cleaned) {
      throw new Error("Price must be a valid finite number.");
    }

    numericPrice = Number(cleaned);
  } else {
    throw new Error("Price must be a number or string.");
  }

  if (typeof numericPrice !== "number" || !Number.isFinite(numericPrice) || Number.isNaN(numericPrice)) {
    throw new Error("Price must be a valid finite number.");
  }

  if (numericPrice < 0) {
    throw new Error("Price cannot be negative.");
  }

  // Minor-safe rounding (2 decimal places)
  const minorSafePrice = Math.round(numericPrice * 100) / 100;

  return {
    price: minorSafePrice,
    currency: "INR",
  };
}

/**
 * Validates that a string is a well-formed HTTPS URL.
 * Rejects HTTP, relative paths, data URLs, and URLs exceeding 2048 characters.
 *
 * @param {unknown} value
 * @param {string} [fieldName="URL"]
 * @returns {string}
 */
export function validateHttpsUrl(value, fieldName = "URL") {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`${fieldName} is required.`);
  }

  const trimmed = value.trim();
  if (trimmed.length > 2048) {
    throw new Error(`${fieldName} exceeds maximum length of 2048 characters.`);
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(`${fieldName} must be a valid URL.`);
  }

  if (parsed.protocol !== "https:") {
    throw new Error(`${fieldName} must use HTTPS protocol. Rejected: ${parsed.protocol}`);
  }

  return trimmed;
}

/**
 * Centralized Zod schema for the Unified External Product Contract.
 */
export const ExternalProductContractSchema = z.object({
  source: z.enum(VALID_SOURCES, {
    errorMap: () => ({ message: `Source must be one of: ${VALID_SOURCES.join(", ")}` }),
  }),
  externalId: z.string({ required_error: "externalId is required" })
    .trim()
    .min(1, "externalId cannot be empty")
    .max(256, "externalId exceeds 256 characters"),
  store: z.string({ required_error: "store is required" })
    .trim()
    .min(1, "store cannot be empty")
    .max(256, "store exceeds 256 characters"),
  name: z.string({ required_error: "name is required" })
    .trim()
    .min(1, "name cannot be empty")
    .max(512, "name exceeds 512 characters"),
  brand: z.string().trim().max(256).optional(),
  imageUrl: z.string({ required_error: "imageUrl is required" })
    .trim()
    .max(2048)
    .refine((val) => {
      try {
        return new URL(val).protocol === "https:";
      } catch {
        return false;
      }
    }, { message: "imageUrl must be a valid HTTPS URL." }),
  price: z.number({ required_error: "price is required" })
    .finite("price must be finite")
    .nonnegative("price must be non-negative"),
  currency: z.literal("INR", {
    errorMap: () => ({ message: "currency must be 'INR'" }),
  }),
  purchaseUrl: z.string({ required_error: "purchaseUrl is required" })
    .trim()
    .max(2048)
    .refine((val) => {
      try {
        return new URL(val).protocol === "https:";
      } catch {
        return false;
      }
    }, { message: "purchaseUrl must be a valid HTTPS URL." }),
  productUrl: z.string().trim().max(2048).optional().refine((val) => {
    if (!val) return true;
    try {
      return new URL(val).protocol === "https:";
    } catch {
      return false;
    }
  }, { message: "productUrl must be a valid HTTPS URL." }),
  availability: z.enum(VALID_AVAILABILITIES).default("in_stock"),
  category: z.string().trim().max(128).optional(),
  clothingType: z.string().trim().max(128).optional(),
  colors: z.array(z.string().trim()).default([]),
  patterns: z.array(z.string().trim()).default([]),
  styleTags: z.array(z.string().trim()).default([]),
  isDemo: z.boolean().default(false),
  lastSyncedAt: z.date().optional(),
});

/**
 * Validates a candidate raw product object against the Unified External Product Contract.
 * Throws a formatted ZodError if validation fails.
 *
 * @param {unknown} data
 * @returns {z.infer<typeof ExternalProductContractSchema>}
 */
export function validateExternalProduct(data) {
  if (!data || typeof data !== "object") {
    throw new Error("External product data must be a non-null object.");
  }

  // Pre-process price and currency if price is given as a string
  const raw = { ...data };
  if (typeof raw.price === "string" || typeof raw.price === "number") {
    const parsed = parsePrice(raw.price, raw.currency);
    raw.price = parsed.price;
    raw.currency = parsed.currency;
  }

  // Pre-process dates if passed as ISO strings
  if (typeof raw.lastSyncedAt === "string") {
    const date = new Date(raw.lastSyncedAt);
    if (!Number.isNaN(date.getTime())) {
      raw.lastSyncedAt = date;
    }
  }

  return ExternalProductContractSchema.parse(raw);
}

/**
 * Derives missing fashion taxonomy attributes (clothingType, category, styleTags, patterns)
 * using the existing taxonomy rules in productMapping.js and attributeNormalization.js.
 *
 * @param {object} item
 * @returns {{ clothingType: string, category: string, colors: string[], patterns: string[], styleTags: string[] }}
 */
export function deriveProductFashionAttributes(item) {
  const combinedText = [
    item.name,
    item.category,
    item.clothingType,
    Array.isArray(item.styleTags) ? item.styleTags.join(" ") : "",
    Array.isArray(item.colors) ? item.colors.join(" ") : "",
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  let derivedCategory = item.category ? item.category.trim().toLowerCase() : "";
  let derivedClothingType = item.clothingType ? item.clothingType.trim().toLowerCase() : "";

  // 1. Match against existing GARMENT_TAXONOMY_MAP
  for (const rule of GARMENT_TAXONOMY_MAP) {
    if (rule.keywords.some((kw) => combinedText.includes(kw))) {
      if (!derivedCategory) derivedCategory = rule.category;
      if (!derivedClothingType) derivedClothingType = rule.clothingType;
      break;
    }
  }

  // Fallbacks if not recognized by taxonomy rules
  if (!derivedCategory) derivedCategory = "tops";
  if (!derivedClothingType) derivedClothingType = "tops";

  // 2. Derive context style tags from existing CONTEXT_STYLE_TAG_MAP
  const derivedStyleTags = new Set(
    normalizeAttributeList(Array.isArray(item.styleTags) ? item.styleTags : []),
  );
  for (const rule of CONTEXT_STYLE_TAG_MAP) {
    if (rule.match.some((keyword) => combinedText.includes(keyword))) {
      derivedStyleTags.add(rule.tag);
    }
  }

  // 3. Patterns: normalize or default to ["solid"]
  const rawPatterns = Array.isArray(item.patterns) ? item.patterns : [];
  const normalizedPatterns = normalizeAttributeList(rawPatterns);
  if (normalizedPatterns.length === 0) {
    // Check if pattern keyword is present in title
    const patternKeywords = ["striped", "stripe", "floral", "check", "plaid", "argyle", "cable-knit", "solid"];
    const foundPattern = patternKeywords.find((kw) => combinedText.includes(kw));
    normalizedPatterns.push(foundPattern ? (foundPattern === "stripe" ? "striped" : foundPattern) : "solid");
  }

  // 4. Colors: normalize
  const normalizedColors = normalizeAttributeList(Array.isArray(item.colors) ? item.colors : []);

  return {
    category: derivedCategory,
    clothingType: derivedClothingType,
    colors: normalizedColors,
    patterns: normalizedPatterns,
    styleTags: Array.from(derivedStyleTags),
  };
}

/**
 * Maps a validated ExternalProductContract object into the existing AuraFit Product model shape.
 *
 * Field mapping:
 * - imageUrl -> image
 * - purchaseUrl -> purchaseUrl (affiliate-capable link)
 * - productUrl -> productUrl (falls back to purchaseUrl if not separately provided)
 * - store -> store
 * - source -> source
 * - externalId -> externalId
 * - currency -> currency (always "INR")
 * - availability -> availability
 * - isDemo -> isDemo
 * - lastSyncedAt -> lastSyncedAt
 * - brand -> brand (falls back to store if missing)
 * - clothingType, category, colors, patterns, styleTags -> derived and normalized
 *
 * @param {z.infer<typeof ExternalProductContractSchema>} contractData
 * @returns {object} Clean Product model candidate document
 */
export function mapExternalToProduct(contractData) {
  const validated = validateExternalProduct(contractData);
  const fashionAttrs = deriveProductFashionAttributes(validated);

  return {
    name: validated.name,
    category: fashionAttrs.category,
    brand: validated.brand || validated.store,
    price: validated.price,
    currency: validated.currency,
    image: validated.imageUrl,
    colors: fashionAttrs.colors,
    patterns: fashionAttrs.patterns,
    clothingType: fashionAttrs.clothingType,
    styleTags: fashionAttrs.styleTags,
    productUrl: validated.productUrl || validated.purchaseUrl,
    purchaseUrl: validated.purchaseUrl,
    store: validated.store,
    source: validated.source,
    externalId: validated.externalId,
    availability: validated.availability,
    isDemo: Boolean(validated.isDemo),
    lastSyncedAt: validated.lastSyncedAt || new Date(),
  };
}

/**
 * Maps a Google Merchant Center style product feed entry into the ExternalProductContract.
 *
 * Explicit mapping:
 * - id -> externalId
 * - title -> name
 * - brand -> brand
 * - price ("1499.00 INR" or numeric) -> price & currency
 * - image_link -> imageUrl
 * - link -> purchaseUrl & productUrl
 * - availability ("in_stock" / "out_of_stock") -> availability
 * - product_type / google_product_category -> category & clothingType
 * - color -> colors
 * - pattern -> patterns
 * - description / tags -> styleTags
 *
 * @param {object} item Raw feed item
 * @param {object} [options]
 * @param {string} [options.source="feed"]
 * @param {string} [options.store="Retail Partner"]
 * @param {boolean} [options.isDemo=false]
 * @returns {z.infer<typeof ExternalProductContractSchema>}
 */
export function mapGoogleMerchantFeedItem(item, options = {}) {
  if (!item || typeof item !== "object") {
    throw new Error("Feed item must be a valid object.");
  }

  const { source = "feed", store = "Retail Partner", isDemo = false } = options;

  const rawPriceString = typeof item.price === "string"
    ? item.price
    : typeof item.price === "number"
      ? `${item.price} INR`
      : "";

  const { price, currency } = parsePrice(rawPriceString);

  const colors = item.color
    ? [String(item.color)]
    : Array.isArray(item.colors)
      ? item.colors
      : [];

  const patterns = item.pattern
    ? [String(item.pattern)]
    : Array.isArray(item.patterns)
      ? item.patterns
      : [];

  const styleTags = Array.isArray(item.tags)
    ? item.tags
    : typeof item.description === "string"
      ? [item.description]
      : [];

  const availability = item.availability === "out_of_stock" || item.availability === "out of stock"
    ? "out_of_stock"
    : "in_stock";

  return validateExternalProduct({
    source,
    externalId: String(item.id || item.sku || "").trim(),
    store: String(item.store || store).trim(),
    name: String(item.title || item.name || "").trim(),
    brand: item.brand ? String(item.brand).trim() : undefined,
    imageUrl: String(item.image_link || item.image || "").trim(),
    price,
    currency,
    purchaseUrl: String(item.link || item.purchaseUrl || "").trim(),
    productUrl: item.product_link ? String(item.product_link).trim() : undefined,
    availability,
    category: item.product_type || item.google_product_category,
    clothingType: item.clothing_type || item.clothingType,
    colors,
    patterns,
    styleTags,
    isDemo,
    lastSyncedAt: new Date(),
  });
}

/**
 * Maps a Shopify Storefront GraphQL product node into the ExternalProductContract.
 *
 * Mapping:
 * - id ("gid://shopify/Product/123456") -> externalId ("123456")
 * - title -> name
 * - vendor -> store / brand
 * - priceRange.minVariantPrice.amount -> price
 * - priceRange.minVariantPrice.currencyCode -> currency (must be "INR")
 * - images.edges[0].node.url -> imageUrl
 * - availableForSale -> availability ("in_stock" | "out_of_stock")
 * - productType -> category
 * - tags -> styleTags
 * - onlineStoreUrl / handle -> purchaseUrl
 *
 * @param {object} node Shopify product GraphQL node
 * @param {object} options
 * @param {string} options.storeName
 * @param {string} options.storefrontUrl
 * @param {string} [options.source="shopify"]
 * @param {boolean} [options.isDemo=false]
 * @returns {z.infer<typeof ExternalProductContractSchema>}
 */
export function mapShopifyProductNode(node, options = {}) {
  if (!node || typeof node !== "object") {
    throw new Error("Shopify product node must be a valid object.");
  }

  const { storeName = "Shopify Store", storefrontUrl, source = "shopify", isDemo = false } = options;

  // Extract clean ID from Shopify GID (e.g. "gid://shopify/Product/12345" -> "12345")
  const rawId = String(node.id || "");
  const externalId = rawId.includes("/")
    ? rawId.split("/").pop()
    : rawId;

  // Extract price and verify INR currency
  const variantPrice = node.priceRange?.minVariantPrice;
  const rawAmount = variantPrice?.amount;
  const currencyCode = (variantPrice?.currencyCode || "").toUpperCase();

  if (currencyCode !== "INR") {
    throw new Error(`Shopify product currency must be INR. Received: ${currencyCode || "missing"}.`);
  }

  const { price, currency } = parsePrice(rawAmount);

  // Extract first image URL
  const imageUrl = node.images?.edges?.[0]?.node?.url || node.image?.url || "";

  // Extract colors from options
  const colorOption = Array.isArray(node.options)
    ? node.options.find((opt) => opt.name?.toLowerCase() === "color")
    : null;
  const colors = colorOption ? colorOption.values || [] : [];

  // Availability
  const availability = node.availableForSale === false ? "out_of_stock" : "in_stock";

  // Build destination URL
  let purchaseUrl = node.onlineStoreUrl;
  if (!purchaseUrl && storefrontUrl && node.handle) {
    purchaseUrl = `${storefrontUrl.replace(/\/$/, "")}/products/${node.handle}`;
  }

  return validateExternalProduct({
    source,
    externalId,
    store: storeName,
    name: String(node.title || "").trim(),
    brand: node.vendor ? String(node.vendor).trim() : storeName,
    imageUrl,
    price,
    currency,
    purchaseUrl: purchaseUrl || "",
    productUrl: purchaseUrl || "",
    availability,
    category: node.productType || undefined,
    colors,
    patterns: [],
    styleTags: Array.isArray(node.tags) ? node.tags : [],
    isDemo,
    lastSyncedAt: new Date(),
  });
}
