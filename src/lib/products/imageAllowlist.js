import fs from "node:fs";
import path from "node:path";

/**
 * Centralized image allowlist and hosting rules for external products and embeddings.
 * Ensures external image URLs are served strictly over HTTPS from verified hosts,
 * preventing SSRF, private network leakage, untrusted asset loading, and unauthorized third-party embedding.
 *
 * Rules:
 * 1. Exact hostname matches only (NO WILDCARDS).
 * 2. Populated from the active provider's real CDN hosts:
 *    - Shopify path: cdn.shopify.com
 *    - Feed path: hosts actually present in the feed file (e.g., placehold.co)
 *    - Mock/Seed path: placehold.co
 * 3. Never permits unauthorized retailer CDNs (Amazon, Myntra, Ajio) unless verified in catalog with explicit license.
 */

export const DEFAULT_ALLOWED_IMAGE_HOSTS = [
  "placehold.co",
  "cdn.shopify.com",
];

export const SOURCES_ALLOWED_FOR_EMBEDDING = Object.freeze([
  "mock",
  "shopify",
  "feed",
  "demo-feed",
]);

/**
 * Default outbound/purchase link domains allowed for redirect validation.
 * Populated from the active provider: Shopify store domain or feed purchase-link hosts.
 */
export const DEFAULT_ALLOWED_OUTBOUND_DOMAINS = [
  "placehold.co",
];

/**
 * Checks whether a given product source's terms have been verified
 * to permit sending images to third-party AI embedding providers (e.g. OpenRouter).
 *
 * @param {string} [source]
 * @returns {boolean}
 */
export function isSourceAllowedForEmbedding(source) {
  if (!source || typeof source !== "string") return false;
  return SOURCES_ALLOWED_FOR_EMBEDDING.includes(source.trim().toLowerCase());
}

/**
 * Extracts distinct image hostnames actually present in the configured feed file.
 *
 * @param {string} [customFeedPath]
 * @returns {string[]}
 */
export function getFeedImageHosts(customFeedPath) {
  const filePath = customFeedPath || process.env.FEED_DATA_PATH || path.join(process.cwd(), "src", "data", "external-products-feed.json");
  try {
    if (!fs.existsSync(/* turbopackIgnore: true */ filePath)) return [];
    const content = fs.readFileSync(/* turbopackIgnore: true */ filePath, "utf-8");
    const parsed = JSON.parse(content);
    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : Array.isArray(parsed?.products)
          ? parsed.products
          : [];

    const hosts = new Set();
    for (const item of items) {
      const urlStr = item?.image_link || item?.image || item?.imageUrl;
      if (typeof urlStr === "string") {
        try {
          const u = new URL(urlStr);
          if (u.protocol === "https:" && u.hostname) {
            hosts.add(u.hostname.toLowerCase());
          }
        } catch {}
      }
    }
    return Array.from(hosts);
  } catch {
    return [];
  }
}

/**
 * Extracts distinct purchase/landing-page hostnames from the configured feed file.
 * Used to populate the outbound domain allowlist for the feed provider.
 *
 * @param {string} [customFeedPath]
 * @returns {string[]}
 */
export function getFeedPurchaseHosts(customFeedPath) {
  const filePath = customFeedPath || process.env.FEED_DATA_PATH || path.join(process.cwd(), "src", "data", "external-products-feed.json");
  try {
    if (!fs.existsSync(/* turbopackIgnore: true */ filePath)) return [];
    const content = fs.readFileSync(/* turbopackIgnore: true */ filePath, "utf-8");
    const parsed = JSON.parse(content);
    const items = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : Array.isArray(parsed?.products)
          ? parsed.products
          : [];

    const hosts = new Set();
    for (const item of items) {
      const urlStr = item?.link || item?.purchase_link || item?.purchaseUrl || item?.productUrl;
      if (typeof urlStr === "string") {
        try {
          const u = new URL(urlStr);
          if (u.protocol === "https:" && u.hostname) {
            hosts.add(u.hostname.toLowerCase());
          }
        } catch {}
      }
    }
    return Array.from(hosts);
  } catch {
    return [];
  }
}

/**
 * Returns the allowed outbound/purchase link domains for the active provider.
 * Prioritizes OUTBOUND_ALLOWED_DOMAINS env if set; otherwise derives from the active source.
 *
 * Sources:
 *   - shopify: SHOPIFY_STORE_DOMAIN env var hostname
 *   - feed: hostnames from the feed's purchase/link fields
 *   - mock/seed: placehold.co (demo only)
 *
 * @param {object} [options]
 * @param {string} [options.source] Optional provider source key override
 * @returns {string[]}
 */
export function getAllowedOutboundDomains(options = {}) {
  // Explicit env override takes precedence (comma-separated list)
  const envDomains = process.env.OUTBOUND_ALLOWED_DOMAINS;
  if (envDomains && typeof envDomains === "string") {
    const parsed = envDomains
      .split(",")
      .map((d) => d.trim().toLowerCase())
      .filter(Boolean);
    if (parsed.length > 0) return Array.from(new Set(parsed));
  }

  const activeSource = (options?.source || process.env.PRODUCT_SOURCE || "mock").trim().toLowerCase();

  switch (activeSource) {
    case "shopify": {
      const shopifyDomain = (process.env.SHOPIFY_STORE_DOMAIN || "").trim().toLowerCase();
      const domains = shopifyDomain ? [shopifyDomain] : [];
      // Also allow the canonical myshopify.com storefront URL pattern
      if (shopifyDomain && !shopifyDomain.endsWith(".myshopify.com")) {
        // keep only the explicitly configured domain — no wildcards
      }
      return domains.length > 0 ? Array.from(new Set(domains)) : ["placehold.co"];
    }
    case "feed": {
      const feedHosts = getFeedPurchaseHosts();
      return feedHosts.length > 0 ? feedHosts : ["placehold.co"];
    }
    case "mock":
    case "seed":
    default:
      return ["placehold.co"];
  }
}

/**
 * Resolves the allowed CDN hosts for the active provider.
 *
 * @param {string} [source]
 * @returns {string[]}
 */
export function getActiveSourceCdnHosts(source) {
  const activeSource = (source || process.env.PRODUCT_SOURCE || "mock").trim().toLowerCase();
  switch (activeSource) {
    case "shopify":
      return ["cdn.shopify.com"];
    case "feed": {
      const feedHosts = getFeedImageHosts();
      return feedHosts.length > 0 ? feedHosts : ["placehold.co"];
    }
    case "mock":
    case "seed":
    default:
      return ["placehold.co"];
  }
}

/**
 * Returns the currently active list of allowed image hostnames.
 * Prioritizes PRODUCT_IMAGE_ALLOWED_HOSTS env if set, otherwise populates from the active source's CDN hosts.
 *
 * @param {object} [options]
 * @param {string} [options.source] Optional provider source key
 * @returns {string[]}
 */
export function getAllowedImageHosts(options = {}) {
  const envHosts = process.env.PRODUCT_IMAGE_ALLOWED_HOSTS;
  if (envHosts && typeof envHosts === "string") {
    const parsed = envHosts
      .split(",")
      .map((h) => h.trim().toLowerCase())
      .filter(Boolean);
    if (parsed.length > 0) {
      return Array.from(new Set(parsed));
    }
  }

  // Populate from active provider CDN hosts
  const activeCdns = getActiveSourceCdnHosts(options?.source);
  return Array.from(new Set(activeCdns));
}

/**
 * Validates whether an image URL points to a permitted public HTTPS host.
 * Strictly enforces exact hostname equality with NO WILDCARDS.
 *
 * @param {string} imageUrl
 * @param {string[]} [customAllowedHosts]
 * @returns {boolean}
 */
export function isAllowedImageHost(imageUrl, customAllowedHosts) {
  if (typeof imageUrl !== "string" || !imageUrl.trim() || imageUrl.length > 2048) {
    return false;
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(imageUrl);
  } catch {
    return false;
  }

  if (parsedUrl.protocol !== "https:") {
    return false;
  }

  // Reject credentials in URL
  if (parsedUrl.username || parsedUrl.password) {
    return false;
  }

  const hostname = parsedUrl.hostname.toLowerCase();

  // Block localhost, private IPs, and local domain suffixes
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) ||
    hostname.startsWith("[")
  ) {
    return false;
  }

  const allowedHosts = customAllowedHosts || getAllowedImageHosts();

  // Strict exact match: NO WILDCARDS
  return allowedHosts.some((allowed) => {
    const cleanAllowed = allowed.toLowerCase().trim();
    return hostname === cleanAllowed;
  });
}

/**
 * Validates that an outbound landing or purchase link is safe.
 * Enforces HTTPS, rejects credentials, localhost, private networks,
 * and hostnames not on the active provider's outbound domain allowlist.
 *
 * @param {string} url
 * @param {string[]} [customAllowedDomains] Optional override for the allowlist
 * @returns {boolean}
 */
export function isAllowedOutboundUrl(url, customAllowedDomains) {
  if (typeof url !== "string" || !url.trim() || url.length > 2048) {
    return false;
  }

  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }

  if (parsed.protocol !== "https:") {
    return false;
  }

  if (parsed.username || parsed.password) {
    return false;
  }

  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname) ||
    hostname.startsWith("[")
  ) {
    return false;
  }

  // Enforce outbound domain allowlist (exact match, no wildcards)
  const allowedDomains = customAllowedDomains || getAllowedOutboundDomains();
  return allowedDomains.some((d) => hostname === d.toLowerCase().trim());
}

/**
 * Checks whether a given hostname is on the outbound domain allowlist.
 *
 * @param {string} url
 * @param {string[]} [customAllowedDomains]
 * @returns {boolean}
 */
export function isAllowedOutboundDomain(url, customAllowedDomains) {
  return isAllowedOutboundUrl(url, customAllowedDomains);
}

/**
 * Startup and ingestion inspection check.
 * Lists every distinct image host found across catalog products and flags any not on the allowlist.
 *
 * @param {Array<{ image?: string, name?: string, source?: string }>} products
 * @param {string[]} [customAllowedHosts]
 * @returns {{
 *   distinctHosts: string[],
 *   allowedHosts: string[],
 *   unauthorizedHosts: string[],
 *   flaggedCount: number,
 *   flaggedProducts: Array<{ name: string, host: string, source?: string }>
 * }}
 */
export function inspectCatalogImageHosts(products, customAllowedHosts) {
  const allowed = customAllowedHosts || getAllowedImageHosts();
  const distinctHostsSet = new Set();
  const unauthorizedHostsSet = new Set();
  const flaggedProducts = [];

  for (const product of products) {
    if (!product?.image || typeof product.image !== "string") continue;
    try {
      const parsed = new URL(product.image);
      const host = parsed.hostname.toLowerCase();
      distinctHostsSet.add(host);
      if (!isAllowedImageHost(product.image, allowed)) {
        unauthorizedHostsSet.add(host);
        flaggedProducts.push({
          name: product.name,
          host,
          source: product.source,
        });
      }
    } catch {
      flaggedProducts.push({
        name: product.name,
        host: "invalid-url",
        source: product.source,
      });
    }
  }

  return {
    distinctHosts: Array.from(distinctHostsSet),
    allowedHosts: allowed,
    unauthorizedHosts: Array.from(unauthorizedHostsSet),
    flaggedCount: flaggedProducts.length,
    flaggedProducts,
  };
}
