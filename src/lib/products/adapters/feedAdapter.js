import fs from "node:fs";
import path from "node:path";
import { BaseProductAdapter } from "./baseAdapter.js";
import { ProviderError } from "../errors.js";
import { isAllowedImageHost } from "../imageAllowlist.js";
import { wrapAffiliateLink } from "../affiliate.js";
import { mapGoogleMerchantFeedItem, validateExternalProduct } from "../externalProductContract.js";

/**
 * Adapter that ingests external products from a local JSON product feed
 * (e.g., Google Merchant Center format or unified contract array).
 */
export class FeedProductAdapter extends BaseProductAdapter {
  /**
   * @param {object} [options]
   * @param {string} [options.filePath] Optional custom file path to feed JSON
   * @param {string} [options.source="feed"] Source identifier
   * @param {string} [options.store="Feed Partner"] Default merchant name
   * @param {boolean} [options.isDemo=false]
   */
  constructor(options = {}) {
    super(options.source || "feed");
    this.customFilePath = options.filePath;
    this.defaultStore = options.store || "Feed Partner";
    this.isDemo = Boolean(options.isDemo);
  }

  getFilePath() {
    if (this.customFilePath) {
      return path.resolve(this.customFilePath);
    }
    if (process.env.FEED_DATA_PATH) {
      return path.resolve(process.env.FEED_DATA_PATH);
    }
    return path.join(process.cwd(), "src", "data", "external-products-feed.json");
  }

  isEnabled() {
    try {
      const p = this.getFilePath();
      return fs.existsSync(p);
    } catch {
      return false;
    }
  }

  /**
   * Reads and parses feed items from disk, validating every item through
   * the central image allowlist and ExternalProductContract.
   * Invalid items are dropped and counted, never thrown.
   *
   * @returns {{ items: Array<object>, droppedCount: number, totalRaw: number }}
   */
  readAndValidateFeed() {
    const filePath = this.getFilePath();

    if (!fs.existsSync(filePath)) {
      throw new ProviderError(`Feed file not found at path: ${path.basename(filePath)}`, {
        provider: this.name,
        code: "FEED_FILE_NOT_FOUND",
        status: 404,
      });
    }

    let rawContent;
    try {
      rawContent = fs.readFileSync(filePath, "utf-8");
    } catch (err) {
      throw new ProviderError("Failed to read feed file from disk.", {
        provider: this.name,
        code: "IO_ERROR",
        cause: err,
      });
    }

    let parsed;
    try {
      parsed = JSON.parse(rawContent);
    } catch (err) {
      throw new ProviderError("Feed file contains malformed JSON.", {
        provider: this.name,
        code: "MALFORMED_PAYLOAD",
        cause: err,
      });
    }

    const rawList = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed?.items)
        ? parsed.items
        : Array.isArray(parsed?.products)
          ? parsed.products
          : [];

    const validItems = [];
    let droppedCount = 0;

    for (const rawItem of rawList) {
      if (!rawItem || typeof rawItem !== "object") {
        droppedCount++;
        continue;
      }

      // Check image URL against the central image allowlist
      const rawImageUrl = rawItem.image_link || rawItem.image || rawItem.imageUrl;
      if (!isAllowedImageHost(rawImageUrl)) {
        droppedCount++;
        continue;
      }

      try {
        let contractProduct;
        // Check if item is already in contract shape or Google Merchant feed format
        if (rawItem.externalId && rawItem.purchaseUrl && rawItem.imageUrl) {
          contractProduct = validateExternalProduct({
            ...rawItem,
            source: this.name,
            store: rawItem.store || this.defaultStore,
            isDemo: rawItem.isDemo !== undefined ? rawItem.isDemo : this.isDemo,
            lastSyncedAt: new Date(),
          });
        } else {
          contractProduct = mapGoogleMerchantFeedItem(rawItem, {
            source: this.name,
            store: this.defaultStore,
            isDemo: this.isDemo,
          });
        }

        // Apply affiliate link extension point (no-op by default)
        contractProduct.purchaseUrl = wrapAffiliateLink(contractProduct.purchaseUrl);

        validItems.push(contractProduct);
      } catch {
        // Drop invalid items and count them
        droppedCount++;
      }
    }

    return {
      items: validItems,
      droppedCount,
      totalRaw: rawList.length,
    };
  }

  async searchProducts({ query, category, limit = 20 } = {}) {
    const { items, droppedCount } = this.readAndValidateFeed();

    let filtered = items;

    if (category) {
      const normCat = category.toLowerCase().trim();
      filtered = filtered.filter((item) =>
        (item.category && item.category.toLowerCase().includes(normCat)) ||
        (item.clothingType && item.clothingType.toLowerCase().includes(normCat))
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
          ...(item.styles || []),
          ...(item.colors || []),
          ...(item.patterns || []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();

        return qTokens.every((token) => searchText.includes(token));
      });
    }

    const cappedLimit = Math.max(1, Math.min(100, Number(limit) || 20));
    const sliced = filtered.slice(0, cappedLimit);

    return {
      items: sliced,
      totalFound: filtered.length,
      droppedCount,
    };
  }

  async fetchProduct(externalId) {
    if (!externalId) {
      return { item: null };
    }

    const { items } = this.readAndValidateFeed();
    const cleanId = String(externalId).trim();
    const found = items.find((item) => item.externalId === cleanId);

    return {
      item: found || null,
    };
  }
}
