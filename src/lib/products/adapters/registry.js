import { MockProductAdapter } from "./mockAdapter.js";
import { FeedProductAdapter } from "./feedAdapter.js";
import { ShopifyProductAdapter } from "./shopifyAdapter.js";
import { ProviderError } from "../errors.js";

/**
 * Registry holding instantiations of product adapters.
 */
class ProviderRegistry {
  constructor() {
    this.adapters = new Map();
    this.register("mock", new MockProductAdapter());
    this.register("feed", new FeedProductAdapter());
    this.register("shopify", new ShopifyProductAdapter());
  }

  /**
   * Registers a provider adapter under a unique key.
   *
   * @param {string} key
   * @param {import("./baseAdapter.js").BaseProductAdapter} adapter
   */
  register(key, adapter) {
    this.adapters.set(key.toLowerCase(), adapter);
  }

  /**
   * Resolves the active provider key from the environment.
   * Defaults to "mock" if PRODUCT_SOURCE is unspecified.
   *
   * @returns {string}
   */
  getActiveKey() {
    const raw = process.env.PRODUCT_SOURCE;
    if (raw && typeof raw === "string") {
      return raw.trim().toLowerCase();
    }
    return "mock";
  }

  /**
   * Retrieves an adapter by key.
   *
   * @param {string} [key]
   * @returns {import("./baseAdapter.js").BaseProductAdapter}
   */
  getAdapter(key) {
    const targetKey = (key || this.getActiveKey()).toLowerCase();
    const adapter = this.adapters.get(targetKey);

    if (!adapter) {
      throw new ProviderError(`Unknown product provider source '${targetKey}'.`, {
        provider: targetKey,
        code: "UNKNOWN_PROVIDER",
        status: 400,
      });
    }

    return adapter;
  }

  /**
   * Returns the active provider adapter determined by PRODUCT_SOURCE.
   *
   * @returns {import("./baseAdapter.js").BaseProductAdapter}
   */
  getActiveProvider() {
    return this.getAdapter(this.getActiveKey());
  }

  /**
   * Lists all registered providers and their operational status.
   *
   * @returns {Array<{ key: string, name: string, isEnabled: boolean }>}
   */
  listProviders() {
    const list = [];
    for (const [key, adapter] of this.adapters.entries()) {
      list.push({
        key,
        name: adapter.name,
        isEnabled: adapter.isEnabled(),
      });
    }
    return list;
  }
}

// Global registry singleton
export const providerRegistry = new ProviderRegistry();

export function getProviderAdapter(key) {
  return providerRegistry.getAdapter(key);
}

export function getActiveProvider() {
  return providerRegistry.getActiveProvider();
}

export function listAvailableProviders() {
  return providerRegistry.listProviders();
}
