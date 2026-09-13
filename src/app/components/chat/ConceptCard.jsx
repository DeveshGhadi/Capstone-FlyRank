"use client";

import { ImageIcon, LoaderCircle, RefreshCw } from "lucide-react";
import Image from "next/image";

export default function ConceptCard({
  concept,
  index,
  isGenerating = false,
  onRegenerate,
}) {
  const label = `Concept ${index + 1}`;
  const isLoading = concept?.isLoading || (isGenerating && !concept?.image?.dataUrl);

  return (
    <article className="min-w-0">
      <div className="relative aspect-square overflow-hidden rounded-lg bg-aura-surface ring-1 ring-aura-border">
        {concept?.image?.dataUrl && (
          <Image
            src={concept.image.dataUrl}
            alt={`${label} generated fashion direction`}
            fill
            unoptimized
            sizes="(max-width: 767px) 100vw, 33vw"
            className="object-cover"
          />
        )}

        {isLoading && !concept?.image?.dataUrl && (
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
            concept?.image?.dataUrl 
              ? "inset-x-0 bottom-0 p-3 bg-aura-surface/90 backdrop-blur-sm border-t border-red-900/20"
              : "inset-0 p-4 bg-aura-surface"
          }`}>
            <ImageIcon className={`${concept?.image?.dataUrl ? "h-4 w-4" : "h-8 w-8"} text-aura-muted`} aria-hidden="true" />
            <p className={`${concept?.image?.dataUrl ? "text-xs" : "text-sm"} text-red-600`} role="alert">
              {concept.error}
            </p>
          </div>
        )}
      </div>

      <div className="mt-3 flex items-center justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-aura-muted">
          {label}
        </p>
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
    </article>
  );
}