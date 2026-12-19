"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Layers, RefreshCw, ShoppingBag, Sparkles } from "lucide-react";
import ProductCard from "../ProductCard";
import { getProductDisclosureText, isDemoProduct } from "../../../lib/products/affiliate";

const MATCH_ATTRIBUTES = [
  ["clothing", "Clothing"],
  ["color", "Color"],
  ["style", "Style"],
  ["pattern", "Pattern"],
  ["occasion", "Occasion"],
  ["season", "Season"],
];

/**
 * Returns a consumer-friendly match tier badge label.
 * Avoids raw numbers; uses friendly thresholds.
 */
function getMatchTier(result) {
  const score = Number.isFinite(result.finalScore)
    ? result.finalScore
    : result.attributeScore;

  if (score >= 0.65) return "Strong match";
  if (score >= 0.40) return "Good match";
  return "Style match";
}

/**
 * Returns a natural-language reason explaining why the product matches.
 * Derives context from both visual embedding similarity and structured attribute breakdown.
 */
function getMatchReason(result) {
  const isHybrid = Number.isFinite(result.embeddingSimilarity) && result.embeddingSimilarity >= 0.55;
  const breakdown = result.breakdown || {};

  // Rank attribute dimensions by matched weight
  const scoredDims = MATCH_ATTRIBUTES
    .map(([key, label]) => ({ key, label, score: breakdown[key] ?? 0 }))
    .filter((d) => d.score > 0.25)
    .sort((a, b) => b.score - a.score);

  const topKeys = new Set(scoredDims.slice(0, 2).map((d) => d.key));

  if (isHybrid && topKeys.has("color")) {
    return "Matches your look & color palette";
  }

  if (isHybrid && topKeys.has("style")) {
    return "Matches your look & style";
  }

  if (isHybrid) {
    return "Matches your visual inspiration";
  }

  if (topKeys.has("color") && topKeys.has("style")) {
    return "Matches your style & color palette";
  }

  if (topKeys.has("color")) {
    return "Matches your color palette";
  }

  if (topKeys.has("style")) {
    return "Matches your style";
  }

  if (topKeys.has("clothing")) {
    return "Matches your outfit pieces";
  }

  if (topKeys.has("occasion")) {
    return "Matches your occasion";
  }

  if (topKeys.has("season")) {
    return "Matches your season";
  }

  return "Matches your vibe";
}

function RecommendationLoadingState() {
  return (
    <div
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3"
      role="status"
      aria-label="Loading product recommendations"
    >
      {Array.from({ length: 3 }, (_, index) => (
        <div
          key={index}
          className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-aura-border bg-white"
          aria-hidden="true"
        >
          <div className="aspect-4/5 animate-pulse bg-gray-100" />
          <div className="space-y-2 p-3 sm:p-4">
            <div className="h-3 w-1/4 animate-pulse rounded bg-gray-200" />
            <div className="h-4 w-4/5 animate-pulse rounded bg-gray-200" />
            <div className="h-4 w-1/3 animate-pulse rounded bg-gray-200" />
          </div>
          <div className="mt-auto border-t border-aura-border/60 bg-gray-50/60 p-3 space-y-1.5">
            <div className="h-3.5 w-1/3 animate-pulse rounded bg-gray-200" />
            <div className="h-3 w-2/3 animate-pulse rounded bg-gray-200" />
          </div>
        </div>
      ))}
    </div>
  );
}

function ProductRecommendationCard({ result }) {
  const { product, breakdown = {} } = result;
  const matchedAttributes = MATCH_ATTRIBUTES
    .filter(([key]) => breakdown[key] > 0)
    .map(([, label]) => label);

  return (
    <ProductCard
      product={product}
      matchInfo={{
        tier: getMatchTier(result),
        reason: getMatchReason(result),
        attributes: matchedAttributes,
        isHybrid: Number.isFinite(result.embeddingSimilarity),
      }}
    />
  );
}

/**
 * Fetches and renders product recommendations.
 *
 * Key behaviour:
 * - Does NOT auto-fetch on mount. Waits for `matchingTriggered` to become true.
 * - When `products` is null and `matchingTriggered` is true it starts a fresh fetch.
 * - Passes `conceptImage` (data URL) to the API so hybrid scoring can run.
 * - If conceptImage is absent the API falls back to structured attribute matching.
 * - Re-fetches whenever `retryCount` is incremented by the user.
 */
export default function ProductRecommendations({
  attributes,
  /** Data URL of the selected concept image; null → structured-only matching. */
  conceptImage = null,
  /** Becomes true when the user explicitly triggers matching (once, per concept click). */
  matchingTriggered = false,
  products,
  onProductsChange,
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [retryCount, setRetryCount] = useState(0);
  const [matchingMode, setMatchingMode] = useState(null);

  useEffect(() => {
    // Do not auto-fetch — wait for the user to explicitly trigger matching.
    if (!matchingTriggered) return;

    const controller = new AbortController();

    async function loadRecommendations() {
      // If we already have results (restored from session), display immediately.
      if (Array.isArray(products)) {
        setIsLoading(false);
        setError(null);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const requestBody = { attributes };
        // Include concept image for hybrid scoring when available.
        // The route degrades gracefully to attribute-only if embedding fails.
        if (conceptImage) {
          requestBody.conceptImage = { dataUrl: conceptImage };
        }

        const response = await fetch("/api/match-products", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(requestBody),
          signal: controller.signal,
        });
        const payload = await response.json();

        if (!response.ok) {
          throw new Error(payload.error || "Unable to load product recommendations.");
        }

        setMatchingMode(payload.matchingMode ?? null);
        onProductsChange(Array.isArray(payload.products) ? payload.products : []);
      } catch (loadError) {
        if (loadError.name === "AbortError") return;

        setError("Product recommendations could not be loaded. Please try again.");
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }

    loadRecommendations();
    return () => controller.abort();
  // Re-run whenever the user triggers a new match (conceptImage changes) or retries.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchingTriggered, conceptImage, retryCount]);

  // If matching has not been triggered yet, render nothing.
  // ConceptPreview handles the CTA button.
  if (!matchingTriggered) return null;

  // Filter out demo products in production builds even if restored from session state
  const visibleProducts = Array.isArray(products)
    ? process.env.NODE_ENV === "production"
      ? products.filter((r) => !isDemoProduct(r?.product))
      : products
    : products;

  // Derive effective mode from state or from the restored product list.
  const effectiveMode = matchingMode ?? (
    Array.isArray(visibleProducts) && visibleProducts.some((r) => Number.isFinite(r.embeddingSimilarity))
      ? "hybrid"
      : "attributes"
  );

  const disclosureText = getProductDisclosureText(visibleProducts);

  return (
    <section
      className="min-w-0 border-t border-aura-border bg-aura-surface p-4 text-left sm:p-6"
      aria-labelledby="product-recommendations-title"
      aria-busy={isLoading}
    >
      <div className="mb-4 flex min-w-0 items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-aura-accent">
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-aura-accent">
              Curated Selection
            </p>
            <h2 id="product-recommendations-title" className="text-base sm:text-lg font-bold text-aura-fg">
              Products for Your Vibe
            </h2>
            <p className="mt-0.5 text-xs text-aura-muted">
              {effectiveMode === "hybrid"
                ? "Curated pieces matching your visual inspiration and style attributes."
                : "Curated pieces matching your style attributes."}
            </p>
            <p className="mt-1 text-[0.6875rem] text-aura-muted/90">
              {disclosureText}
            </p>
          </div>
        </div>

        {/* Matching mode badge */}
        {!isLoading && Array.isArray(visibleProducts) && visibleProducts.length > 0 && (
          <span
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[0.6875rem] font-semibold ${
              effectiveMode === "hybrid"
                ? "bg-purple-100 text-purple-800"
                : "bg-gray-100 text-gray-600"
            }`}
            title={
              effectiveMode === "hybrid"
                ? "Matched with visual inspiration and style attributes"
                : "Matched with style attributes"
            }
          >
            {effectiveMode === "hybrid" ? (
              <Sparkles className="h-3 w-3 text-aura-accent" aria-hidden="true" />
            ) : (
              <Layers className="h-3 w-3 text-gray-500" aria-hidden="true" />
            )}
            {effectiveMode === "hybrid" ? "Visual & Style Match" : "Style Match"}
          </span>
        )}
      </div>

      {isLoading && <RecommendationLoadingState />}

      {!isLoading && error && (
        <div
          className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <div className="flex min-w-0 items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
            <div>
              <h4 className="text-sm font-semibold text-amber-900">Unable to load recommendations</h4>
              <p className="text-xs text-amber-800 mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setRetryCount((count) => count + 1)}
            className="inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 self-start rounded-lg border border-amber-300 bg-white px-3 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100 focus:outline-none focus:ring-2 focus:ring-amber-400 sm:self-auto cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {!isLoading && !error && visibleProducts?.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-xl border border-aura-border bg-gray-50/50 p-8 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-purple-50 text-aura-accent">
            <ShoppingBag className="h-6 w-6" aria-hidden="true" />
          </div>
          <h3 className="mt-3 text-sm font-semibold text-aura-fg">
            Couldn&apos;t find close matches for this vibe yet.
          </h3>
          <p className="mt-1 max-w-sm text-xs text-aura-muted">
            Try selecting a different visual concept or refining your vibe.
          </p>
        </div>
      )}

      {!isLoading && !error && visibleProducts?.length > 0 && (
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3">
          {visibleProducts.map((result) => (
            <ProductRecommendationCard key={result.product.id} result={result} />
          ))}
        </div>
      )}
    </section>
  );
}