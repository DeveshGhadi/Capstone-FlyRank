"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, LoaderCircle, RefreshCw, ShoppingBag, SlidersHorizontal, X } from "lucide-react";
import ProductCard from "../components/ProductCard";
import { getProductDisclosureText } from "../../lib/products/affiliate";

const PAGE_LIMIT = 24;

function formatCategory(category) {
  return category
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function ProductSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-aura-border bg-white shadow-xs" aria-hidden="true">
      <div className="aspect-4/5 animate-pulse bg-gray-100" />
      <div className="space-y-2 p-3 sm:p-4">
        <div className="h-3 w-1/3 animate-pulse rounded bg-gray-200" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-gray-200" />
        <div className="h-4 w-1/4 animate-pulse rounded bg-gray-200" />
      </div>
    </div>
  );
}

function ProductsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category") || "";
  const initialStore = searchParams.get("store") || "";

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [stores, setStores] = useState([]);

  const [category, setCategory] = useState(initialCategory);
  const [store, setStore] = useState(initialStore);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [total, setTotal] = useState(0);

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);

  const activeFilterCount = (category ? 1 : 0) + (store ? 1 : 0);

  function syncFilterUrl(nextCategory, nextStore) {
    const params = new URLSearchParams();
    if (nextCategory) params.set("category", nextCategory);
    if (nextStore) params.set("store", nextStore);
    const query = params.toString();
    router.replace(query ? `/products?${query}` : "/products", { scroll: false });
  }

  function handleFilterChange({ nextCategory = category, nextStore = store }) {
    setCategory(nextCategory);
    setStore(nextStore);
    setPage(1);
    syncFilterUrl(nextCategory, nextStore);
  }

  function clearFilters() {
    setCategory("");
    setStore("");
    setPage(1);
    syncFilterUrl("", "");
  }

  useEffect(() => {
    const controller = new AbortController();
    const isInitialPage = page === 1;

    async function loadProducts() {
      if (isInitialPage) {
        setIsLoading(true);
      } else {
        setIsLoadingMore(true);
      }
      setError(null);

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: String(PAGE_LIMIT),
        });
        if (category) params.set("category", category);
        if (store) params.set("store", store);

        const response = await fetch(`/api/products?${params.toString()}`, {
          signal: controller.signal,
        });
        const payload = await response.json();

        if (!response.ok) {
          throw new Error(payload.error || "Unable to load the product catalog.");
        }

        const catalog = Array.isArray(payload.products) ? payload.products : [];
        setProducts((prev) => (isInitialPage ? catalog : [...prev, ...catalog]));
        setHasMore(Boolean(payload.hasMore));
        setTotal(Number.isFinite(payload.total) ? payload.total : catalog.length);

        const facetCategories = Array.isArray(payload.facets?.categories)
          ? payload.facets.categories
          : [];
        const facetStores = Array.isArray(payload.facets?.stores)
          ? payload.facets.stores
          : [];

        if (facetCategories.length > 0) {
          setCategories(facetCategories);
        } else if (isInitialPage && !category) {
          setCategories(
            [...new Set(catalog.map((product) => product.category).filter(Boolean))]
              .sort((left, right) => left.localeCompare(right)),
          );
        }

        if (facetStores.length > 0) {
          setStores(facetStores);
        } else if (isInitialPage && !store) {
          setStores(
            [...new Set(catalog.map((product) => product.store).filter(Boolean))]
              .sort((left, right) => left.localeCompare(right)),
          );
        }
      } catch (loadError) {
        if (loadError.name === "AbortError") return;

        if (isInitialPage) {
          setProducts([]);
        }
        setError("The product catalog could not be loaded. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    }

    loadProducts();
    return () => controller.abort();
  }, [category, store, page, retryCount]);

  const disclosureText = getProductDisclosureText(products);

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:py-10">
      {/* Header row: Products on the left, Filter button on the right */}
      <div className="mb-4 flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-gray-900 sm:text-3xl md:text-4xl">
            Products
          </h1>
          <p className="mt-1 text-xs text-aura-muted">
            {disclosureText}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsFilterOpen((open) => !open)}
          aria-expanded={isFilterOpen}
          aria-controls="products-filter-panel"
          className={`inline-flex min-h-9 shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-400 cursor-pointer ${isFilterOpen || activeFilterCount > 0
              ? "border-aura-accent bg-purple-50 text-aura-accent"
              : "border-aura-border bg-white text-gray-700 hover:bg-gray-50"
            }`}
        >
          <SlidersHorizontal className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Filter</span>
          {activeFilterCount > 0 && (
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-aura-accent px-1.5 text-[0.6875rem] font-semibold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Inline filter panel (no modal) */}
      {isFilterOpen && (
        <div
          id="products-filter-panel"
          className="mb-6 rounded-xl border border-aura-border bg-white p-4 shadow-xs"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:gap-4">
            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-gray-700">
              <span>Store</span>
              <select
                value={store}
                onChange={(event) => handleFilterChange({ nextStore: event.target.value })}
                disabled={isLoading && stores.length === 0}
                className="min-h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-300 disabled:bg-gray-50"
              >
                <option value="">All stores</option>
                {stores.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex min-w-0 flex-1 flex-col gap-1 text-xs font-semibold text-gray-700">
              <span>Category</span>
              <select
                value={category}
                onChange={(event) => handleFilterChange({ nextCategory: event.target.value })}
                disabled={isLoading && categories.length === 0}
                className="min-h-10 w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-normal text-gray-700 focus:outline-none focus:ring-2 focus:ring-purple-300 disabled:bg-gray-50"
              >
                <option value="">All categories</option>
                {categories.map((item) => (
                  <option key={item} value={item}>
                    {formatCategory(item)}
                  </option>
                ))}
              </select>
            </label>

            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-300 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                Clear filters
              </button>
            )}
          </div>
        </div>
      )}

      {isLoading && (
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3" aria-label="Loading products">
          {Array.from({ length: 6 }, (_, index) => <ProductSkeleton key={index} />)}
        </div>
      )}

      {!isLoading && error && products.length === 0 && (
        <div className="flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between" role="alert">
          <div className="flex min-w-0 items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <p className="text-sm text-amber-900">{error}</p>
          </div>
          <button
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-md border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-400 sm:self-auto cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {!isLoading && !error && products.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-aura-border bg-white p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-purple-50 text-purple-600">
            <ShoppingBag className="h-6 w-6" aria-hidden="true" />
          </div>
          <h2 className="mt-3 text-base font-semibold text-gray-800">
            No products found
          </h2>
          <p className="mt-1 text-xs text-gray-500">
            {activeFilterCount > 0
              ? "No products match the selected filters."
              : "Our product catalog is currently being updated."}
          </p>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={clearFilters}
              className="mt-4 inline-flex min-h-9 items-center justify-center rounded-lg border border-aura-border bg-white px-4 text-xs font-semibold text-aura-fg transition-colors hover:bg-gray-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-300 cursor-pointer"
            >
              Clear filters
            </button>
          )}
        </div>
      )}

      {!isLoading && products.length > 0 && (
        <>
          <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                categoryLabel={product.category ? formatCategory(product.category) : null}
              />
            ))}
          </div>

          {error && (
            <div className="mt-4 flex flex-col gap-3 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:flex-row sm:items-center sm:justify-between" role="alert">
              <p className="text-xs text-amber-900">{error}</p>
              <button
                type="button"
                onClick={() => setRetryCount((count) => count + 1)}
                className="inline-flex min-h-8 shrink-0 items-center justify-center gap-1.5 self-start rounded-md border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 hover:bg-amber-100 sm:self-auto cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {hasMore && (
            <div className="mt-8 flex flex-col items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => current + 1)}
                disabled={isLoadingMore}
                className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-aura-border bg-white px-5 py-2 text-sm font-semibold text-aura-fg shadow-xs transition-colors hover:bg-gray-50 disabled:opacity-60 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-300 cursor-pointer"
              >
                {isLoadingMore && (
                  <LoaderCircle className="h-4 w-4 animate-spin text-aura-accent" aria-hidden="true" />
                )}
                <span>{isLoadingMore ? "Loading..." : "Load more"}</span>
              </button>
              <p className="text-xs text-aura-muted">
                Showing {products.length} of {total} products
              </p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-5xl px-4 py-10 text-sm text-aura-muted">Loading products...</div>}>
      <ProductsPageFromUrl />
    </Suspense>
  );
}

function ProductsPageFromUrl() {
  const searchParams = useSearchParams();
  const category = searchParams.get("category") || "";
  const store = searchParams.get("store") || "";
  return <ProductsContent key={`${category}:${store}`} />;
}
