"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Clock3, RotateCcw, Trash2 } from "lucide-react";
import { clearVibeHistory, deleteVibeHistorySession, readVibeHistory } from "../../lib/products/vibeHistory";

export default function HistoryPage() {
  const [sessions, setSessions] = useState([]);

  useEffect(() => {
    queueMicrotask(() => {
      setSessions(readVibeHistory());
    });
  }, []);

  function removeSession(id) {
    if (!deleteVibeHistorySession(id)) return;
    setSessions((current) => current.filter((session) => session.id !== id));
  }

  function removeAll() {
    if (!clearVibeHistory()) return;
    setSessions([]);
  }

  return (
    <main className="mx-auto max-w-4xl px-4 py-8 sm:py-12">
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold tracking-tight text-gray-900">Your Vibes</h1>
          <p className="mt-1 text-sm text-gray-500">Reopen or remove saved AuraFit sessions.</p>
        </div>
        {sessions.length > 0 && (
          <button type="button" onClick={removeAll} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-red-200 px-3 text-sm font-semibold text-red-700 transition-colors hover:bg-red-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Clear history
          </button>
        )}
      </div>

      {sessions.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-gray-200 bg-gray-50 p-8 text-center">
          <p className="text-sm font-medium text-gray-600">No generated vibes yet.</p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {sessions.map((session) => (
            <article key={session.id} className="rounded-xl border border-aura-border bg-white p-4 shadow-xs sm:p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-bold text-aura-fg">{session.title}</h2>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-aura-muted">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                    {new Date(session.updatedAt).toLocaleString()}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => removeSession(session.id)}
                  aria-label={`Delete ${session.title}`}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 text-gray-500 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-300"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {session.attributes?.colors?.length > 0 && (
                <p className="mt-3 text-xs text-gray-600">Colors: {session.attributes.colors.join(", ")}</p>
              )}

              <Link
                href={`/?session=${encodeURIComponent(session.id)}`}
                className="mt-4 inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg bg-aura-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-purple-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-300"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reopen vibe
              </Link>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}