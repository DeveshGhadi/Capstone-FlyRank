"use client";

import { AlertCircle, Layers, RefreshCw } from "lucide-react";

const ATTRIBUTE_CATEGORIES = [
  { key: "colors", label: "Colors" },
  { key: "clothing", label: "Clothing" },
  { key: "patterns", label: "Patterns" },
  { key: "style", label: "Style" },
  { key: "occasion", label: "Occasion" },
  { key: "season", label: "Season" },
];

/**
 * Renders extracted Phase 3 visual attributes in a compact, accessible tag layout.
 * Displays loading skeletons during extraction and resilient error recovery if extraction fails.
 */
export default function VisualAttributes({
  attributes,
  isLoading = false,
  error = null,
  onRetry,
}) {
  // If no attributes, not loading, and no error, do not render
  if (!attributes && !isLoading && !error) {
    return null;
  }

  return (
    <aside
      className="border-t border-aura-border bg-white/70 p-4 sm:p-6 transition-all"
      aria-labelledby="visual-attributes-title"
      aria-busy={isLoading}
    >
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-100 text-aura-accent">
            <Layers className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-aura-accent">
              Style Dimensions
            </p>
            <h3
              id="visual-attributes-title"
              className="text-base font-bold text-aura-fg"
            >
              Visual Attributes
            </h3>
            <p className="text-xs text-aura-muted">
              Key aesthetic signals extracted to guide your visual concepts and matches.
            </p>
          </div>
        </div>

        {isLoading && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-purple-50 px-2.5 py-1 text-[0.6875rem] font-medium text-purple-700 animate-pulse shrink-0">
            <span className="h-1.5 w-1.5 rounded-full bg-purple-600 animate-ping" />
            Analyzing...
          </span>
        )}
      </div>

      {/* Loading Skeleton */}
      {isLoading && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ATTRIBUTE_CATEGORIES.map((cat) => (
            <div
              key={cat.key}
              className="rounded-lg border border-aura-border/60 bg-aura-surface/60 p-3 animate-pulse"
            >
              <div className="h-3 w-16 rounded bg-gray-200 mb-2" />
              <div className="flex flex-wrap gap-1.5">
                <div className="h-5 w-14 rounded-md bg-gray-200" />
                <div className="h-5 w-20 rounded-md bg-gray-200" />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Clean Non-Technical Error State */}
      {!isLoading && error && !attributes && (
        <div
          className="flex flex-col gap-2 rounded-lg border border-amber-200 bg-amber-50/70 p-3 sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
            <p className="text-xs text-amber-800">
              Visual attributes could not be extracted at this time. Your vibe is still intact and ready for visual concepts.
            </p>
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1 self-start rounded-md border border-amber-300 bg-white px-2.5 py-1 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 sm:self-auto shrink-0 cursor-pointer"
            >
              <RefreshCw className="h-3 w-3" />
              Try again
            </button>
          )}
        </div>
      )}

      {/* Populated Attributes Grid */}
      {!isLoading && attributes && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ATTRIBUTE_CATEGORIES.map(({ key, label }) => {
            const items = Array.isArray(attributes[key]) ? attributes[key] : [];

            return (
              <div
                key={key}
                className="rounded-lg border border-aura-border bg-aura-surface p-3 transition-colors hover:border-purple-200 shadow-[0_1px_2px_rgba(0,0,0,0.02)] min-w-0"
              >
                <span className="text-[0.6875rem] font-semibold uppercase tracking-wider text-aura-muted">
                  {label}
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5 min-w-0">
                  {items.length > 0 ? (
                    items.map((item, index) => (
                      <span
                        key={`${key}-${index}-${item}`}
                        className="inline-flex items-center rounded-md border border-purple-100 bg-purple-50 px-2 py-0.5 text-xs font-medium text-purple-900 break-words [overflow-wrap:anywhere]"
                      >
                        {item}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-aura-muted italic">
                      None specified
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
