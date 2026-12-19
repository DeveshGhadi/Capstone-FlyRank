/**
 * Centralized affiliate, outbound link, disclosure, and product formatting helpers.
 * Safe for both server routes and client components.
 */

export const AFFILIATE_DISCLOSURE_TEXT =
  "AuraFit may earn a commission when you buy through these links.";

export const NEUTRAL_DISCLOSURE_TEXT =
  "Prices and availability are set by the store and may change.";

export const DEFAULT_PRICE_FRESHNESS_DAYS = 7;

const PLACEHOLDER_HOSTS = new Set([
  "example.com",
  "www.example.com",
  "example.org",
  "www.example.org",
  "example.net",
  "www.example.net",
  "localhost",
  "127.0.0.1",
]);

/**
 * Checks whether an affiliate program is enabled via environment configuration.
 *
 * @returns {boolean}
 */
export function isAffiliateActive() {
  if (typeof process === "undefined" || !process.env) {
    return false;
  }

  return (
    process.env.NEXT_PUBLIC_AFFILIATE_ACTIVE === "true" ||
    process.env.AFFILIATE_ACTIVE === "true"
  );
}

/**
 * Returns the truthful disclosure text to display for a list of products.
 * Shows affiliate commission wording only when an affiliate program is active
 * for at least one product shown; otherwise returns neutral wording.
 *
 * @param {Array<object>} [products]
 * @returns {string}
 */
export function getProductDisclosureText(products = []) {
  const hasAffiliateProduct =
    Array.isArray(products) &&
    products.some((item) => {
      const product = item?.product ?? item;
      return Boolean(product?.isAffiliate || product?.source === "amazon-in");
    });

  if (isAffiliateActive() || hasAffiliateProduct) {
    return AFFILIATE_DISCLOSURE_TEXT;
  }

  return NEUTRAL_DISCLOSURE_TEXT;
}

/**
 * Builds the safe server-side outbound redirect URL for a product ID.
 * Components must never construct raw external purchase URLs directly.
 *
 * @param {string|number|null|undefined} productId
 * @returns {string|null}
 */
export function buildOutboundUrl(productId) {
  if (productId === null || productId === undefined) {
    return null;
  }
  const normalized = String(productId).trim();
  if (!normalized) {
    return null;
  }
  return `/api/out?id=${encodeURIComponent(normalized)}`;
}

/**
 * Returns true when a URL is missing or points to a placeholder domain
 * (such as example.com) that must never be rendered as a live store link.
 *
 * @param {string|null|undefined} url
 * @returns {boolean}
 */
export function isPlaceholderUrl(url) {
  if (typeof url !== "string" || !url.trim()) {
    return true;
  }

  const trimmed = url.trim();
  // Relative /api/out URLs are valid internal outbound links, not placeholders
  if (trimmed.startsWith("/api/out")) {
    return false;
  }

  try {
    const parsed = new URL(trimmed);
    const hostname = parsed.hostname.toLowerCase();
    return (
      PLACEHOLDER_HOSTS.has(hostname) ||
      hostname.endsWith(".example.com") ||
      hostname.endsWith(".example")
    );
  } catch {
    return true;
  }
}

/**
 * Returns true if the product is a demo/mock item.
 *
 * @param {object|null|undefined} product
 * @returns {boolean}
 */
export function isDemoProduct(product) {
  if (!product || typeof product !== "object") {
    return false;
  }
  return Boolean(
    product.isDemo ||
    product.source === "mock" ||
    product.source === "demo-feed"
  );
}

/**
 * Formats a numeric price in the given currency using Indian digit grouping.
 *
 * @param {number|null|undefined} price
 * @param {string} [currency="INR"]
 * @returns {string|null}
 */
export function formatPrice(price, currency = "INR") {
  if (typeof price !== "number" || !Number.isFinite(price)) {
    return null;
  }

  const normalizedCurrency =
    typeof currency === "string" && currency.trim().length === 3
      ? currency.trim().toUpperCase()
      : "INR";

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: normalizedCurrency,
      maximumFractionDigits: 0,
    }).format(price);
  } catch {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 0,
    }).format(price);
  }
}

/**
 * Returns a formatted "Price as of {date}" string if `lastSyncedAt` is older
 * than the configured freshness threshold, or null if fresh / unavailable.
 *
 * @param {string|Date|null|undefined} lastSyncedAt
 * @param {number} [thresholdDays]
 * @returns {string|null}
 */
export function getPriceAsOfLabel(lastSyncedAt, thresholdDays) {
  if (!lastSyncedAt) {
    return null;
  }

  const syncedDate = lastSyncedAt instanceof Date ? lastSyncedAt : new Date(lastSyncedAt);
  if (Number.isNaN(syncedDate.getTime())) {
    return null;
  }

  const envThreshold =
    typeof process !== "undefined" && process.env
      ? Number(process.env.NEXT_PUBLIC_PRICE_FRESHNESS_DAYS)
      : NaN;

  const effectiveThresholdDays =
    Number.isFinite(thresholdDays) && thresholdDays >= 0
      ? thresholdDays
      : Number.isFinite(envThreshold) && envThreshold >= 0
        ? envThreshold
        : DEFAULT_PRICE_FRESHNESS_DAYS;

  const ageMs = Date.now() - syncedDate.getTime();
  const thresholdMs = effectiveThresholdDays * 24 * 60 * 60 * 1000;

  if (ageMs <= thresholdMs) {
    return null;
  }

  const formatted = new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(syncedDate);

  return `Price as of ${formatted}`;
}

/**
 * Centralized affiliate URL transformation extension point.
 *
 * Current Phase: Prompt 4 no-op implementation.
 * Future Extension: When affiliate networks (e.g., Cuelinks) are enabled,
 * this function transforms destination product URLs into tracking links.
 *
 * @param {string} url The original product/store landing URL
 * @param {object} [options]
 * @param {string} [options.subId] Optional user/session tracking identifier
 * @returns {string} The transformed affiliate link or unchanged URL
 */
export function wrapAffiliateLink(url, options = {}) {
  if (typeof url !== "string" || !url.trim()) {
    return url;
  }

  // Extension point for Cuelinks / network publisher tags
  // Currently a no-op as requested in Phase 5 specifications.
  return url;
}
