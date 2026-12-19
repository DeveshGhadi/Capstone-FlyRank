"use client";

import { Sparkles } from "lucide-react";
import ConceptCard from "./ConceptCard";

/**
 * Renders the three generated visual concept images.
 * Exposes a "Find matching products" action that the user clicks explicitly to
 * trigger hybrid product matching with the selected concept image as the visual
 * anchor.  This is intentionally user-initiated — not auto-triggered — to
 * avoid generating expensive embeddings on every render.
 */
export default function ConceptPreview({
  concepts = [],
  isGenerating = false,
  error = null,
  onRegenerate,
  /** Called with the concept's id when the user wants to match products. */
  onFindProducts,
  /** ID of the concept whose "Find matching products" was last clicked. */
  selectedConceptId = null,
}) {
  if (concepts.length === 0 && !isGenerating && !error) {
    return null;
  }

  // How many concepts have a successfully generated image
  const readyConcepts = concepts.filter((c) => c.image?.dataUrl && !c.isLoading && !c.isRegenerating);
  const canFindProducts = onFindProducts && readyConcepts.length > 0 && !isGenerating;

  return (
    <section
      className="border-t border-aura-border bg-aura-surface p-4 text-left sm:p-6"
      aria-labelledby="concept-preview-title"
      aria-busy={isGenerating}
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-aura-accent">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-aura-accent">
              Visual Direction
            </p>
            <h2 id="concept-preview-title" className="text-base sm:text-lg font-bold text-aura-fg">
              Visual Inspiration
            </h2>
            <p className="mt-0.5 text-xs text-aura-muted">
              Three aesthetic directions generated from your vibe.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <p className="mb-4 text-sm text-red-600" role="alert">
          {error}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {concepts.map((concept, index) => (
          <ConceptCard
            key={concept.id}
            concept={concept}
            index={index}
            isGenerating={isGenerating}
            onRegenerate={onRegenerate}
            onFindProducts={onFindProducts}
            isSelected={concept.id === selectedConceptId}
          />
        ))}
      </div>

      {/* Global "Find matching products" button shown once at least one concept is ready */}
      {canFindProducts && (
        <div className="mt-5 border-t border-aura-border/60 pt-4">
          <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 text-xs text-aura-muted">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-aura-accent" aria-hidden="true" />
              <span>
                {selectedConceptId
                  ? "Products matched to selected visual direction."
                  : "Pick a concept or match directly to find products."}
              </span>
            </div>
            <button
              id="find-matching-products-btn"
              type="button"
              onClick={() => {
                // Use the selected concept or fall back to the first ready concept
                const target =
                  concepts.find((c) => c.id === selectedConceptId && c.image?.dataUrl) ??
                  readyConcepts[0];
                if (target) onFindProducts(target.id);
              }}
              className="inline-flex w-full sm:w-auto shrink-0 items-center justify-center gap-1.5 rounded-lg border border-aura-accent bg-purple-50 px-3.5 py-2 text-xs font-semibold text-aura-accent transition-colors hover:bg-aura-accent hover:text-white focus:outline-none focus:ring-2 focus:ring-purple-300"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {selectedConceptId ? "Rematch products" : "Find matching products"}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}