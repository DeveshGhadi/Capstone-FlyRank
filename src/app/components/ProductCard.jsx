"use client";

import { useState } from "react";
import Image from "next/image";
import { ExternalLink, ShoppingBag, Sparkles, Store } from "lucide-react";
import {
  buildOutboundUrl,
  formatPrice,
  getPriceAsOfLabel,
  isDemoProduct,
  isPlaceholderUrl,
} from "../../lib/products/affiliate.js";

/**
 * Shared presentational product card used by both Home recommendations
 * and the /products catalog page.
 *
 * @param {object} props
 * @param {object} props.product
 * @param {{ tier?: string, reason?: string, attributes?: string[], isHybrid?: boolean }} [props.matchInfo]
 * @param {string} [props.categoryLabel]
 */
export default function ProductCard({
  product,
  matchInfo = null,
  categoryLabel = null,
}) {
  const [failedImageSrc, setFailedImageSrc] = useState(null);

  if (!product) return null;

  const isDemo = isDemoProduct(product);
  if (process.env.NODE_ENV === "production" && isDemo) {
    return null;
  }

  const imageSrc = product.imageUrl || product.image || null;
  const showImage = Boolean(imageSrc) && failedImageSrc !== imageSrc;

  const price = formatPrice(product.price, product.currency || "INR");
  const priceAsOf = getPriceAsOfLabel(product.lastSyncedAt);

  const storeName =
    typeof product.store === "string" && product.store.trim()
      ? product.store.trim()
      : null;

  const rawPurchaseUrl =
    typeof product.purchaseUrl === "string" && product.purchaseUrl.trim()
      ? product.purchaseUrl.trim()
      : null;

  // Never show "View at {store}" for seed products without a store/purchaseUrl
  // or for any product whose link is a placeholder (e.g. example.com).
  const hasRealBuyLink =
    Boolean(storeName) &&
    Boolean(rawPurchaseUrl) &&
    !isPlaceholderUrl(rawPurchaseUrl) &&
    (rawPurchaseUrl.startsWith("/api/out") || !isPlaceholderUrl(product.productUrl));

  const outboundHref = hasRealBuyLink
    ? rawPurchaseUrl.startsWith("/api/out")
      ? rawPurchaseUrl
      : buildOutboundUrl(product.id)
    : null;

  const showUnknownAvailability = product.availability === "unknown";
  const isHybrid = Boolean(matchInfo?.isHybrid);
  const matchedAttributes = Array.isArray(matchInfo?.attributes)
    ? matchInfo.attributes
    : [];
  const HeadingTag = matchInfo ? "h3" : "h2";

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-xl border border-aura-border bg-white shadow-xs transition-all hover:border-purple-200 hover:shadow-md">
      {/* Product image container with 4:5 aspect ratio */}
      <div className="relative aspect-4/5 overflow-hidden bg-gray-50">
        {showImage ? (
          <Image
            src={imageSrc}
            alt={product.name || "Product image"}
            fill
            unoptimized
            loading="lazy"
            sizes="(max-width: 639px) 100vw, (max-width: 767px) 50vw, 33vw"
            onError={() => setFailedImageSrc(imageSrc)}
            className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-1.5 text-aura-muted">
            <ShoppingBag className="h-8 w-8 text-gray-400" aria-hidden="true" />
            <span className="text-[0.6875rem] font-medium text-gray-600">
              No image available
            </span>
          </div>
        )}

        {/* Demo item badge (non-production only) */}
        {isDemo && (
          <div className="pointer-events-none absolute left-2 top-2 inline-flex items-center rounded-full bg-amber-100/95 px-2 py-0.5 text-[0.625rem] font-semibold text-amber-900 shadow-xs backdrop-blur-sm">
            Demo item
          </div>
        )}

        {/* Visual match badge overlay when embedding similarity contributed */}
        {isHybrid && (
          <div className="pointer-events-none absolute right-2 top-2 inline-flex items-center gap-1 rounded-full bg-purple-900/80 px-2 py-0.5 text-[0.625rem] font-medium text-white shadow-xs backdrop-blur-md">
            <Sparkles className="h-2.5 w-2.5 text-purple-300" aria-hidden="true" />
            Visual match
          </div>
        )}
      </div>

      {/* Card body */}
      <div className="flex min-w-0 flex-1 flex-col p-3 sm:p-4">
        {product.brand && (
          <p className="truncate text-[0.6875rem] font-semibold uppercase tracking-wider text-aura-muted">
            {product.brand}
          </p>
        )}

        <HeadingTag className="mt-1 line-clamp-2 text-sm font-semibold leading-5 text-aura-fg">
          {product.name}
        </HeadingTag>

        {/* Price & optional category / freshness */}
        <div className="mt-2 flex min-w-0 flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
          <div className="min-w-0">
            {price && (
              <p className="text-sm font-bold text-aura-fg sm:text-base">{price}</p>
            )}
            {priceAsOf && (
              <p className="text-[0.6875rem] text-aura-muted">{priceAsOf}</p>
            )}
          </div>

          {categoryLabel && (
            <span className="max-w-full truncate rounded-full bg-gray-100 px-2.5 py-0.5 text-xs font-medium text-gray-600">
              {categoryLabel}
            </span>
          )}
        </div>

        {/* Store badge & availability */}
        {(storeName || showUnknownAvailability) && (
          <div className="mt-2.5 flex min-w-0 flex-col gap-1">
            {storeName && (
              <span className="inline-flex max-w-full items-center gap-1 self-start rounded-md bg-gray-100 px-2 py-0.5 text-[0.6875rem] font-medium text-gray-700">
                <Store className="h-3 w-3 shrink-0 text-gray-500" aria-hidden="true" />
                <span className="truncate">Sold by {storeName}</span>
              </span>
            )}
            {showUnknownAvailability && (
              <p className="text-[0.6875rem] text-aura-muted">
                Check store for availability
              </p>
            )}
          </div>
        )}

        {/* Primary outbound CTA — omitted for seed / placeholder products */}
        {outboundHref && storeName && (
          <div className="mt-auto pt-3">
            <a
              href={outboundHref}
              target="_blank"
              rel="noopener noreferrer sponsored"
              aria-label={`View ${product.name} at ${storeName} (opens in new tab)`}
              className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-lg bg-aura-accent px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-purple-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-500 focus-visible:ring-offset-1"
            >
              <span className="truncate">View at {storeName}</span>
              <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            </a>
          </div>
        )}
      </div>

      {/* Match details footer (Home recommendations only; hidden on /products) */}
      {matchInfo && (
        <div className="mt-auto border-t border-aura-border bg-gray-50/70 p-3 sm:px-4">
          <div className="flex items-center justify-between gap-2">
            {matchInfo.tier && (
              <span className="inline-flex items-center rounded-full bg-purple-100 px-2 py-0.5 text-[0.6875rem] font-semibold text-purple-800">
                {matchInfo.tier}
              </span>
            )}
            {matchedAttributes.length > 0 && (
              <span
                className="truncate text-right text-[0.6875rem] text-aura-muted"
                title={matchedAttributes.join(", ")}
              >
                {matchedAttributes.slice(0, 3).join(" · ")}
              </span>
            )}
          </div>
          {matchInfo.reason && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-aura-muted">
              <span className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-aura-accent" />
              <span className="truncate">{matchInfo.reason}</span>
            </p>
          )}
        </div>
      )}
    </article>
  );
}
