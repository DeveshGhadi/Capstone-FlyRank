/**
 * Base abstract adapter interface for external product providers.
 * All adapters must implement searchProducts and fetchProduct,
 * and validate all outgoing items against the ExternalProductContract.
 */
export class BaseProductAdapter {
  /**
   * @param {string} name Provider name identifier (e.g. "feed", "mock", "shopify")
   */
  constructor(name) {
    if (!name) {
      throw new Error("Adapter must have a provider name.");
    }
    this.name = name;
  }

  /**
   * Indicates whether the adapter is configured with required credentials/paths to operate.
   *
   * @returns {boolean}
   */
  isEnabled() {
    return true;
  }

  /**
   * Searches for products matching the given query/category.
   *
   * @param {object} [params]
   * @param {string} [params.query] Search text
   * @param {string} [params.category] Category filter
   * @param {number} [params.limit=20] Max items to return
   * @returns {Promise<{ items: Array<object>, totalFound: number, droppedCount: number }>}
   */
  async searchProducts(params = {}) {
    throw new Error(`searchProducts not implemented for adapter '${this.name}'`);
  }

  /**
   * Fetches a single product by its externalId.
   *
   * @param {string} externalId
   * @returns {Promise<{ item: object | null }>}
   */
  async fetchProduct(externalId) {
    throw new Error(`fetchProduct not implemented for adapter '${this.name}'`);
  }
}
