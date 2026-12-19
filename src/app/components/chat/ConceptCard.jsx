"use client";

import { ImageIcon, LoaderCircle, RefreshCw, Sparkles } from "lucide-react";
import Image from "next/image";

export default function ConceptCard({
  concept,
  index,
  isGenerating = false,
  onRegenerate,
  /** Called with the concept's id when the user wants to match products against this concept. */
  onFindProducts,
  /** Whether this card was the last one used for product matching. */
  isSelected = false,
}) {
  const label = `Concept ${index + 1}`;
  const isLoading = concept?.isLoading || (isGenerating && !concept?.image?.dataUrl);
  const hasImage = Boolean(concept?.image?.dataUrl);
  const canFindProducts = onFindProducts && hasImage && !isLoading && !concept?.isRegenerating;

  return (
    <article className="min-w-0">
      {/* Image container — highlighted with a purple ring when selected */}
      <div
        className={`relative aspect-square overflow-hidden rounded-lg bg-aura-surface transition-all ${
          isSelected
            ? "ring-2 ring-aura-accent ring-offset-2"
            : "ring-1 ring-aura-border"
        }`}
      >
        {hasImage && (
          <Image
            src={concept.image.dataUrl}
            alt={`${label} generated fashion direction`}
            fill
            unoptimized
            sizes="(max-width: 767px) 100vw, 33vw"
            className="object-cover"
          />
        )}

        {isLoading && !hasImage && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-aura-surface text-center">
            <div className="absolute inset-0 animate-pulse bg-aura-muted opacity-10"></div>
            <LoaderCircle
              className="relative z-10 h-8 w-8 animate-spin text-aura-accent"
              aria-hidden="true"
            />
            <div className="relative z-10 space-y-1 px-4">
              <p className="text-sm font-semibold text-aura-fg">Creating your look</p>
              <p className="text-xs text-aura-muted">AuraFit is shaping this direction</p>
            </div>
          </div>
        )}

        {concept?.isRegenerating && (
          <div className="absolute inset-0 flex items-center justify-center bg-aura-bg/60 backdrop-blur-sm">
            <LoaderCircle
              className="h-8 w-8 animate-spin text-aura-accent"
              aria-hidden="true"
            />
            <span className="sr-only">Regenerating {label}</span>
          </div>
        )}

        {concept?.error && !concept.isRegenerating && (
          <div className={`absolute flex flex-col items-center justify-center gap-2 text-center text-aura-fg ${
            hasImage
              ? "inset-x-0 bottom-0 p-3 bg-aura-surface/90 backdrop-blur-sm border-t border-red-900/20"
              : "inset-0 p-4 bg-aura-surface"
          }`}>
            <ImageIcon className={`${hasImage ? "h-4 w-4" : "h-8 w-8"} text-aura-muted`} aria-hidden="true" />
            <p className={`${hasImage ? "text-xs" : "text-sm"} text-red-600`} role="alert">
              {concept.error}
            </p>
          </div>
        )}

        {/* "Selected" badge overlay when this concept is the active match source */}
        {isSelected && hasImage && (
          <div className="pointer-events-none absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-aura-accent/90 px-2 py-0.5 text-[0.625rem] font-semibold text-white backdrop-blur-sm">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Matched
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <p className="min-w-0 truncate text-xs font-semibold uppercase tracking-wide text-aura-muted">
          {label}
        </p>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Per-card "Find matching products" button — only rendered when an image is ready */}
          {canFindProducts && (
            <button
              type="button"
              id={`find-products-concept-${index + 1}`}
              onClick={() => onFindProducts(concept.id)}
              aria-label={`Find matching products for ${label}`}
              title={`Find matching products for ${label}`}
              className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[0.6875rem] font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-purple-300 ${
                isSelected
                  ? "border-aura-accent bg-purple-50 text-aura-accent"
                  : "border-aura-border text-aura-fg hover:border-aura-accent hover:text-aura-accent"
              }`}
            >
              <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>{isSelected ? "Matched" : "Match"}</span>
            </button>
          )}

          {/* Regenerate button */}
          <button
            type="button"
            onClick={() => onRegenerate?.(concept.id)}
            disabled={isGenerating || concept?.isRegenerating || !onRegenerate}
            aria-label={`Regenerate ${label}`}
            title={`Regenerate ${label}`}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-aura-border text-aura-fg transition-colors hover:border-aura-accent hover:text-aura-accent focus:outline-none focus:ring-2 focus:ring-purple-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </article>
  );
}