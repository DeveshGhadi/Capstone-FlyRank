"use client";

import ConceptCard from "./ConceptCard";

export default function ConceptPreview({
  concepts = [],
  isGenerating = false,
  error = null,
  onRegenerate,
}) {
  if (concepts.length === 0 && !isGenerating && !error) {
    return null;
  }

  return (
    <section
      className="border-t border-aura-border bg-aura-surface p-4 text-left sm:p-6"
      aria-labelledby="concept-preview-title"
      aria-busy={isGenerating}
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.16em] text-aura-accent">
            Visual concept
          </p>
          <h2 id="concept-preview-title" className="mt-1 text-xl font-bold text-aura-fg">
            Three visual directions
          </h2>
          <p className="mt-1 text-sm text-aura-muted">
            Generated from your structured vibe.
          </p>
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
          />
        ))}
      </div>
    </section>
  );
}