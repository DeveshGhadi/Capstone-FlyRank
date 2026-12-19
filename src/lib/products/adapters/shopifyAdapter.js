import { BaseProductAdapter } from "./baseAdapter.js";
import { ProviderError } from "../errors.js";
import { fetchWithRetry, RateLimiter } from "../httpClient.js";
import { mapShopifyProductNode } from "../externalProductContract.js";
import { wrapAffiliateLink } from "../affiliate.js";

const DEFAULT_SHOPIFY_API_VERSION = "2025-01";

const SEARCH_PRODUCTS_QUERY = `
  query SearchProducts($query: String, $first: Int!) {
    products(first: $first, query: $query) {
      edges {
        node {
          id
          title
          description
          vendor
          productType
          availableForSale
          priceRange {
            minVariantPrice {
              amount
              currencyCode
            }
          }
          images(first: 1) {
            edges {
              node {
                url
                altText
              }
            }
          }
          onlineStoreUrl
          handle
          tags
          options {
            name
            values
          }
        }
      }
    }
  }
`;

const GET_PRODUCT_QUERY = `
  query GetProduct($id: ID!) {
    product(id: $id) {
      id
      title
      description
      vendor
      productType
      availableForSale
      priceRange {
        minVariantPrice {
          amount
          currencyCode
        }
      }
      images(first: 1) {
        edges {
          node {
            url
            altText
          }
        }
      }
      onlineStoreUrl
      handle
      tags
      options {
        name
        values
      }
    }
  }
`;

/**
 * Server-side Shopify Storefront GraphQL API Adapter.
 * Disabled by default unless SHOPIFY_STORE_DOMAIN and SHOPIFY_STOREFRONT_TOKEN are configured.
 */
export class ShopifyProductAdapter extends BaseProductAdapter {
  /**
   * @param {object} [options]
   * @param {string} [options.storeDomain] Custom domain (or read from SHOPIFY_STORE_DOMAIN)
   * @param {string} [options.storefrontToken] Token (or read from SHOPIFY_STOREFRONT_TOKEN)
   * @param {string} [options.apiVersion] API version (e.g. "2025-01")
   * @param {number} [options.timeoutMs=10000] Request timeout
   * @param {RateLimiter} [options.rateLimiter]
   * @param {typeof fetch} [options.customFetch] For testing / mocked HTTP
   */
  constructor(options = {}) {
    super("shopify");
    this.storeDomain = options.storeDomain || process.env.SHOPIFY_STORE_DOMAIN || "";
    this.storefrontToken = options.storefrontToken || process.env.SHOPIFY_STOREFRONT_TOKEN || "";
    this.apiVersion = options.apiVersion || process.env.SHOPIFY_STOREFRONT_API_VERSION || DEFAULT_SHOPIFY_API_VERSION;
    this.timeoutMs = options.timeoutMs || 10000;
    this.rateLimiter = options.rateLimiter || new RateLimiter({ requestsPerInterval: 2, intervalMs: 1000 });
    this.customFetch = options.customFetch;
  }

  isEnabled() {
    return Boolean(this.storeDomain && this.storefrontToken);
  }

  getEndpoint() {
    if (!this.storeDomain) {
      throw new ProviderError("Shopify store domain is not configured.", {
        provider: this.name,
        code: "CONFIGURATION_ERROR",
      });
    }

    let domain = this.storeDomain.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
    if (!domain.includes(".")) {
      domain = `${domain}.myshopify.com`;
    }

    return `https://${domain}/api/${this.apiVersion}/graphql.json`;
  }

  /**
   * Executes a GraphQL query against the Shopify Storefront API.
   *
   * @param {string} query
   * @param {object} variables
   * @returns {Promise<any>}
   */
  async executeGraphQL(query, variables = {}) {
    if (!this.isEnabled()) {
      throw new ProviderError(
        "Shopify adapter is disabled because SHOPIFY_STORE_DOMAIN or SHOPIFY_STOREFRONT_TOKEN are not configured.",
        {
          provider: this.name,
          code: "DISABLED",
          status: 503,
        }
      );
    }

    const endpoint = this.getEndpoint();
    const fetchOptions = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Storefront-Access-Token": this.storefrontToken,
      },
      body: JSON.stringify({ query, variables }),
    };

    let response;
    if (this.customFetch) {
      // Mocked fetch for testing
      response = await this.customFetch(endpoint, fetchOptions);
    } else {
      response = await fetchWithRetry(endpoint, {
        provider: this.name,
        timeoutMs: this.timeoutMs,
        rateLimiter: this.rateLimiter,
        fetchOptions,
      });
    }

    let payload;
    try {
      payload = await response.json();
    } catch (err) {
      throw new ProviderError("Shopify returned invalid or unparseable JSON.", {
        provider: this.name,
        code: "MALFORMED_PAYLOAD",
        cause: err,
      });
    }

    if (payload.errors && Array.isArray(payload.errors) && payload.errors.length > 0) {
      const firstError = payload.errors[0]?.message || "GraphQL execution failed";
      throw new ProviderError(`Shopify GraphQL error: ${firstError}`, {
        provider: this.name,
        code: "GRAPHQL_ERROR",
        status: 400,
      });
    }

    return payload.data;
  }

  async searchProducts({ query = "", category, limit = 20 } = {}) {
    let searchQuery = query.trim();
    if (category) {
      searchQuery = searchQuery ? `${searchQuery} tag:${category}` : `tag:${category}`;
    }

    const cappedLimit = Math.max(1, Math.min(100, Number(limit) || 20));

    const data = await this.executeGraphQL(SEARCH_PRODUCTS_QUERY, {
      query: searchQuery || undefined,
      first: cappedLimit,
    });

    const edges = data?.products?.edges || [];
    const validItems = [];
    let droppedCount = 0;

    for (const edge of edges) {
      const node = edge?.node;
      if (!node) {
        droppedCount++;
        continue;
      }

      try {
        const item = mapShopifyProductNode(node, {
          storeName: node.vendor || "Shopify Store",
          storefrontUrl: `https://${this.storeDomain}`,
          source: "shopify",
          isDemo: false,
        });

        item.purchaseUrl = wrapAffiliateLink(item.purchaseUrl);
        validItems.push(item);
      } catch {
        // Items with non-INR currencies or missing required attributes are dropped and counted
        droppedCount++;
      }
    }

    return {
      items: validItems,
      totalFound: edges.length,
      droppedCount,
    };
  }

  async fetchProduct(externalId) {
    if (!externalId) {
      return { item: null };
    }

    // Shopify GraphQL IDs are usually GIDs: "gid://shopify/Product/{id}"
    const gid = String(externalId).startsWith("gid://")
      ? String(externalId)
      : `gid://shopify/Product/${String(externalId).trim()}`;

    const data = await this.executeGraphQL(GET_PRODUCT_QUERY, { id: gid });
    const node = data?.product;

    if (!node) {
      return { item: null };
    }

    try {
      const item = mapShopifyProductNode(node, {
        storeName: node.vendor || "Shopify Store",
        storefrontUrl: `https://${this.storeDomain}`,
        source: "shopify",
        isDemo: false,
      });
      item.purchaseUrl = wrapAffiliateLink(item.purchaseUrl);
      return { item };
    } catch {
      return { item: null };
    }
  }
}
