import { Product, getProductsCollection } from "../../../models/Product.js";
import { buildOutboundUrl, isDemoProduct, isPlaceholderUrl } from "../../../lib/products/affiliate.js";
import { buildStalenessQueryClause, isProductStale } from "../../../lib/products/syncConfig.js";

export const DEFAULT_PRODUCTS_LIMIT = 24;
export const MAX_PRODUCTS_LIMIT = 60;

const productProjection = {
  name: 1,
  category: 1,
  brand: 1,
  price: 1,
  currency: 1,
  image: 1,
  colors: 1,
  patterns: 1,
  clothingType: 1,
  styleTags: 1,
  productUrl: 1,
  purchaseUrl: 1,
  source: 1,
  store: 1,
  availability: 1,
  isDemo: 1,
  lastSyncedAt: 1,
  createdAt: 1,
  updatedAt: 1,
};

const filterFields = {
  category: "category",
  store: "store",
  brand: "brand",
  clothingType: "clothingType",
  color: "colors",
  pattern: "patterns",
  styleTag: "styleTags",
};

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Base catalog eligibility query shared by listing, count, and facets:
 * - Excludes out_of_stock products
 * - Enforces INR currency (or legacy null)
 * - Excludes demo/mock items in production builds
 */
export function buildBaseCatalogQuery() {
  const query = {
    availability: { $ne: "out_of_stock" },
    currency: { $in: ["INR", null] },
    $and: [buildStalenessQueryClause()],
  };

  if (process.env.NODE_ENV === "production") {
    query.isDemo = { $ne: true };
    query.source = { $nin: ["mock", "demo-feed"] };
  }

  return query;
}

export function buildCatalogQuery(searchParams) {
  const query = buildBaseCatalogQuery();

  for (const [parameter, field] of Object.entries(filterFields)) {
    const rawValue = searchParams.get(parameter);
    if (rawValue === null) continue;

    const value = rawValue.trim();
    if (value.length === 0 || value.length > 100) {
      throw new Error(`Invalid ${parameter} filter.`);
    }

    const normalizedValue = parameter === "styleTag"
      ? value.replace(/-/g, " ")
      : value;

    query[field] = new RegExp(`^${escapeRegex(normalizedValue)}$`, "i");
  }

  return query;
}

export function parsePagination(searchParams) {
  const rawPage = searchParams.get("page");
  const rawLimit = searchParams.get("limit");

  let page = 1;
  if (rawPage !== null && rawPage.trim() !== "") {
    const parsedPage = Number(rawPage);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      throw new Error("Invalid page parameter.");
    }
    page = parsedPage;
  }

  let limit = DEFAULT_PRODUCTS_LIMIT;
  if (rawLimit !== null && rawLimit.trim() !== "") {
    const parsedLimit = Number(rawLimit);
    if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > MAX_PRODUCTS_LIMIT) {
      throw new Error(`Invalid limit parameter. Must be an integer between 1 and ${MAX_PRODUCTS_LIMIT}.`);
    }
    limit = parsedLimit;
  }

  return { page, limit, skip: (page - 1) * limit };
}

export function serializeCatalogProduct(product) {
  const id = product._id?.toString?.() ?? product.id;
  const source = product.source || "seed";
  const rawStore = typeof product.store === "string" && product.store.trim() ? product.store.trim() : null;
  const rawPurchaseUrl = typeof product.purchaseUrl === "string" && product.purchaseUrl.trim()
    ? product.purchaseUrl.trim()
    : null;
  const rawDestination = rawPurchaseUrl || (typeof product.productUrl === "string" ? product.productUrl.trim() : null);

  const hasRealBuyLink =
    Boolean(rawStore) &&
    Boolean(rawDestination) &&
    !isPlaceholderUrl(rawDestination) &&
    (source !== "seed" || (Boolean(rawPurchaseUrl) && !isPlaceholderUrl(rawPurchaseUrl)));

  return {
    id,
    name: product.name,
    category: product.category,
    brand: product.brand,
    price: product.price,
    currency: product.currency || "INR",
    image: product.image,
    imageUrl: product.image,
    colors: product.colors,
    patterns: product.patterns,
    clothingType: product.clothingType,
    styleTags: product.styleTags,
    productUrl: product.productUrl,
    source,
    store: rawStore,
    purchaseUrl: hasRealBuyLink ? buildOutboundUrl(id) : null,
    availability: product.availability || "in_stock",
    isDemo: isDemoProduct(product),
    lastSyncedAt: product.lastSyncedAt instanceof Date
      ? product.lastSyncedAt.toISOString()
      : (product.lastSyncedAt ?? null),
    createdAt: product.createdAt instanceof Date
      ? product.createdAt.toISOString()
      : product.createdAt,
    updatedAt: product.updatedAt instanceof Date
      ? product.updatedAt.toISOString()
      : product.updatedAt,
  };
}

/**
 * Factory for GET /api/products to enable unit testing without live MongoDB.
 */
export function createProductsHandler(deps) {
  const { findProducts, countProducts, findFacets } = deps;

  return async function GET(request) {
    try {
      const searchParams = new URL(request.url).searchParams;
      const query = buildCatalogQuery(searchParams);
      const { page, limit, skip } = parsePagination(searchParams);
      const baseQuery = buildBaseCatalogQuery();

      const [products, total, facets] = await Promise.all([
        findProducts(query, {
          projection: productProjection,
          sort: { name: 1, _id: 1 },
          skip,
          limit,
        }),
        countProducts(query),
        findFacets(baseQuery),
      ]);

      const visibleProducts = (Array.isArray(products) ? products : [])
        .filter((product) => {
          if (process.env.NODE_ENV === "production" && isDemoProduct(product)) {
            return false;
          }
          if (product?.availability === "out_of_stock") return false;
          if (product?.currency && product.currency !== "INR") return false;
          if (isProductStale(product)) return false;
          return true;
        })
        .map(serializeCatalogProduct);

      const totalCount = Number.isFinite(total) ? total : visibleProducts.length;
      const totalPages = Math.max(1, Math.ceil(totalCount / limit));
      const hasMore = skip + visibleProducts.length < totalCount;

      return Response.json({
        count: visibleProducts.length,
        total: totalCount,
        page,
        limit,
        totalPages,
        hasMore,
        facets: {
          stores: Array.isArray(facets?.stores) ? facets.stores : [],
          categories: Array.isArray(facets?.categories) ? facets.categories : [],
        },
        products: visibleProducts,
      });
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Invalid ")) {
        return Response.json(
          { error: error.message },
          { status: 400 },
        );
      }

      console.error("[/api/products] Catalog query failed", {
        name: error instanceof Error ? error.name : "UnknownError",
      });

      return Response.json(
        { error: "The product catalog is temporarily unavailable." },
        { status: 503 },
      );
    }
  };
}

export const GET = createProductsHandler({
  findProducts: (query, options) => Product.find(query, options),
  countProducts: async (query) => {
    const collection = await getProductsCollection();
    return collection.countDocuments(query);
  },
  findFacets: async (baseQuery) => {
    const collection = await getProductsCollection();
    const [rawStores, rawCategories] = await Promise.all([
      collection.distinct("store", baseQuery),
      collection.distinct("category", baseQuery),
    ]);

    const stores = rawStores
      .filter((s) => typeof s === "string" && s.trim().length > 0)
      .map((s) => s.trim())
      .sort((a, b) => a.localeCompare(b));

    const categories = rawCategories
      .filter((c) => typeof c === "string" && c.trim().length > 0)
      .map((c) => c.trim())
      .sort((a, b) => a.localeCompare(b));

    return { stores, categories };
  },
});
