"use client";

import { Sparkles } from "lucide-react";

import { vibeSchema } from "@/lib/ai/vibeSchema";

const vibeFields = [
  ["Aesthetic", "aesthetic"],
  ["Mood", "mood"],
  ["Style", "style"],
  ["Colors", "colors"],
  ["Garments", "garments"],
  ["Patterns", "patterns"],
  ["Season", "season"],
  ["Occasion", "occasion"],
  ["Fit / silhouette", "fit"],
];

export default function VibeSummary({ vibe, isReady = false }) {
  if (!isReady) {
    return null;
  }

  const parsedVibe = vibeSchema.safeParse(vibe);

  if (!parsedVibe.success) {
    return null;
  }

  return (
    <aside
      className="border-t border-aura-border bg-purple-50/60 p-4 sm:p-6"
      aria-labelledby="vibe-summary-title"
    >
      <div className="mb-4 flex items-start gap-3">
        <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-aura-accent text-white">
          <Sparkles className="h-4 w-4" aria-hidden="true" />
        </span>
        <div>
          <p className="text-[0.6875rem] font-semibold uppercase tracking-wide text-aura-accent">
            Style Profile
          </p>
          <h2
            id="vibe-summary-title"
            className="text-lg font-bold text-aura-fg"
          >
            Your Vibe
          </h2>
          <p className="mt-1 text-sm text-aura-muted">
            The core aesthetic, mood, and elements defining your personal look.
          </p>
        </div>
      </div>

      <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
        {vibeFields.map(([label, key]) => {
          const value = parsedVibe.data[key];
          const displayValue = Array.isArray(value)
            ? value.join(", ") || "Not specified"
            : value;

          return (
            <div key={key} className="min-w-0">
              <dt className="text-[0.6875rem] font-semibold uppercase tracking-wide text-aura-muted">
                {label}
              </dt>
              <dd className="mt-1 break-words text-sm leading-6 text-aura-fg [overflow-wrap:anywhere]">
                {displayValue}
              </dd>
            </div>
          );
        })}
      </dl>

      <details className="mt-5 border-t border-purple-200 pt-4">
        <summary className="cursor-pointer text-xs font-semibold text-aura-muted transition-colors hover:text-aura-accent">
          Image prompt (development)
        </summary>
        <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-aura-fg [overflow-wrap:anywhere]">
          {parsedVibe.data.imagePrompt}
        </p>
      </details>
    </aside>
  );
}