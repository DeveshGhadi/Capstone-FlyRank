"use client";

import { useCallback, useEffect, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { CheckCircle2 } from "lucide-react";

import ChatInput from "./ChatInput";
import ConceptPreview from "./ConceptPreview";
import MessageList from "./MessageList";
import ProductRecommendations from "./ProductRecommendations";
import VibeSummary from "./VibeSummary";
import useImageGeneration from "./useImageGeneration";
import useVibeState from "./useVibeState";
import useVisualAttributes from "./useVisualAttributes";
import VisualAttributes from "./VisualAttributes";
import {
  compactProductRecommendations,
  readStoredSession,
  SESSION_STORAGE_KEY,
} from "../../../lib/products/sessionPersistence";
import {
  createVibeHistoryId,
  getVibeHistorySession,
  saveVibeHistorySession,
} from "../../../lib/products/vibeHistory";

/**
 * Picks the dataUrl from the first concept with a successfully generated image.
 * Returns null when no concept has a ready image.
 * @param {import("./useImageGeneration").Concept[]} concepts
 * @param {string|null} preferredId  UUID of the concept the user clicked
 */
function resolveConceptImage(concepts, preferredId) {
  if (!Array.isArray(concepts) || concepts.length === 0) return null;

  // Try the explicitly selected concept first
  if (preferredId) {
    const preferred = concepts.find((c) => c.id === preferredId);
    if (preferred?.image?.dataUrl) return preferred.image.dataUrl;
  }

  // Fall back to the first concept that has an image
  return concepts.find((c) => c.image?.dataUrl)?.image?.dataUrl ?? null;
}

export default function Chat({
  placeholder = "Describe your vibe...",
  initialVibe = null,
  initialAttributes = null,
  onVibeReady,
  onAttributesReady,
}) {
  // One transport per component instance. useState with a lazy initializer
  // runs the factory exactly once at mount, giving each Chat its own transport
  // without reading a ref during render (which the React Compiler forbids).
  const [transport] = useState(
    () => new DefaultChatTransport({ api: "/api/chat" }),
  );

  const { messages, sendMessage, stop, regenerate, status, error, setMessages } = useChat({
    transport,
  });
  const { vibe, isVibeReady, setVibeResult } = useVibeState(initialVibe);
  const {
    attributes,
    isAnalyzing: isAnalyzingAttributes,
    analysisError,
    extractAttributes,
    clearAttributes,
    restoreAttributes,
  } = useVisualAttributes(initialAttributes);
  const {
    concepts,
    isGenerating: isGeneratingConcept,
    generationError: conceptError,
    generateConcepts,
    regenerateConcept,
    clearConcepts,
    restoreConcepts,
  } = useImageGeneration();
  const [isFinalizingVibe, setIsFinalizingVibe] = useState(false);
  const [vibeError, setVibeError] = useState(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [historySessionId, setHistorySessionId] = useState(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("session");
  });

  // Lazy-read both products and selectedConceptId from the persisted session
  // on first render. Subsequent updates go through the effect below.
  const [productRecommendations, setProductRecommendations] = useState(
    () => readStoredSession().products ?? null,
  );
  const [selectedConceptId, setSelectedConceptId] = useState(
    () => readStoredSession().selectedConceptId ?? null,
  );

  const isLoading = status === "submitted" || status === "streaming";

  const handleProductRecommendationsChange = useCallback((results) => {
    setProductRecommendations(compactProductRecommendations(results));
  }, []);

  /**
   * Triggered when the user explicitly clicks "Find matching products" on a concept.
   * Clears current recommendations so that ProductRecommendations begins a fresh fetch.
   * Does nothing while concepts are still generating.
   */
  const handleFindProducts = useCallback((conceptId) => {
    if (isGeneratingConcept) return;
    setSelectedConceptId(conceptId);
    setProductRecommendations(null);
  }, [isGeneratingConcept]);

  // Restore a reopened history snapshot or the current live session on mount.
  useEffect(() => {
    try {
      if (historySessionId) {
        const historySession = getVibeHistorySession(historySessionId);
        if (historySession) {
          if (Array.isArray(historySession.messages) && historySession.messages.length > 0) {
            setMessages(historySession.messages);
          }
          if (historySession.vibe) {
            setVibeResult(historySession.vibe);
          }
          if (historySession.attributes) {
            restoreAttributes(historySession.attributes);
          }
          if (Array.isArray(historySession.concepts) && historySession.concepts.length > 0) {
            restoreConcepts(historySession.concepts);
          }
          queueMicrotask(() => {
            setProductRecommendations(historySession.products ?? null);
            setSelectedConceptId(historySession.selectedConceptId ?? null);
          });
        }
      } else {
        const savedSession = localStorage.getItem(SESSION_STORAGE_KEY);
        if (savedSession) {
          const parsed = JSON.parse(savedSession);

          if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
            setMessages(parsed.messages);
          }
          if (parsed.vibe) {
            setVibeResult(parsed.vibe);
          }
          if (parsed.attributes) {
            restoreAttributes(parsed.attributes);
          }
          if (Array.isArray(parsed.concepts) && parsed.concepts.length > 0) {
            restoreConcepts(parsed.concepts);
          }
        } else {
          // Fallback for backwards compatibility with previous persistence
          const oldChat = localStorage.getItem("aurafit-vibe-chat");
          if (oldChat) {
            const parsed = JSON.parse(oldChat);
            if (Array.isArray(parsed) && parsed.length > 0) {
              setMessages(parsed);
            }
          }
        }
      }
    } catch (e) {
      console.error("Failed to restore vibe session", e);
    } finally {
      setIsInitialized(true);
    }
  }, [historySessionId, setMessages, setVibeResult, restoreAttributes, restoreConcepts]);

  // Persist session whenever state changes
  useEffect(() => {
    if (isInitialized) {
      try {
        const session = {
          messages,
          vibe,
          attributes,
          concepts,
          products: compactProductRecommendations(productRecommendations),
          selectedConceptId,
        };
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
      } catch (e) {
        if (e.name === "QuotaExceededError" || e.code === 22) {
          console.error("LocalStorage quota exceeded when saving vibe session. Image sizes are too large.");
          // Temporary strategy: Strip image data URLs to prevent total persistence failure
          const safeConcepts = concepts.map(c => ({
            ...c,
            image: c.image ? { ...c.image, dataUrl: "" } : null,
            error: c.image && c.image.dataUrl ? "Storage limits exceeded. Please regenerate this concept." : c.error
          }));
          const safeSession = {
            messages,
            vibe,
            attributes,
            concepts: safeConcepts,
            products: compactProductRecommendations(productRecommendations),
            selectedConceptId,
          };
          try {
            localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(safeSession));
          } catch (fallbackError) {
            console.error("Failed to persist even safe session", fallbackError);
          }
        } else {
          console.error("Failed to persist vibe session", e);
        }
      }
    }
  }, [messages, vibe, attributes, concepts, productRecommendations, selectedConceptId, isInitialized]);

  // Persist completed vibe snapshots separately from the live workspace.
  useEffect(() => {
    if (!isInitialized || !isVibeReady || !vibe || !historySessionId) return;

    saveVibeHistorySession({
      id: historySessionId,
      title: vibe.aesthetic || "Saved AuraFit vibe",
      messages,
      vibe,
      attributes,
      concepts,
      products: compactProductRecommendations(productRecommendations),
      selectedConceptId,
    });
  }, [messages, vibe, attributes, concepts, productRecommendations, selectedConceptId, isInitialized, isVibeReady, historySessionId]);


  async function prepareVibe() {
    if (isLoading || isFinalizingVibe || messages.length === 0) {
      return;
    }

    setIsFinalizingVibe(true);
    setVibeError(null);

    try {
      const response = await fetch("/api/vibe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages }),
      });
      const payload = await response.json();

      if (!response.ok || !payload.vibe) {
        throw new Error(payload.error || "Unable to prepare the vibe.");
      }

      setVibeResult(payload.vibe);

      const nextHistorySessionId = historySessionId || createVibeHistoryId();
      if (!historySessionId) {
        setHistorySessionId(nextHistorySessionId);
      }
      saveVibeHistorySession({
        id: nextHistorySessionId,
        title: payload.vibe.aesthetic || "Saved AuraFit vibe",
        messages,
        vibe: payload.vibe,
        attributes: null,
        concepts: [],
        products: null,
        selectedConceptId: null,
      });
      clearConcepts();
      clearAttributes();
      setProductRecommendations(null);
      setSelectedConceptId(null);
      onVibeReady?.(payload.vibe);

      // Trigger Phase 3 Visual Attribute Extraction asynchronously
      extractAttributes(payload.vibe).then((extracted) => {
        if (extracted) {
          onAttributesReady?.(extracted);
        }
      });
    } catch (error) {
      setVibeError(
        error instanceof TypeError
          ? "We could not reach the Vibe Stylist. Check your connection and try again."
          : "The Vibe Stylist could not prepare your vibe. Try again.",
      );
    } finally {
      setIsFinalizingVibe(false);
    }
  }

  return (
    <section
      className="mx-auto min-w-0 w-full max-w-3xl overflow-hidden rounded-xl border border-aura-border bg-aura-surface shadow-sm"
      data-vibe-ready={isVibeReady}
      data-vibe-present={Boolean(vibe)}
      data-attributes-analyzing={isAnalyzingAttributes}
      data-attributes-present={Boolean(attributes)}
    >
      <MessageList
        messages={messages}
        isLoading={isLoading}
        error={error}
        onRetry={() => regenerate()}
        onSuggestionClick={(text) => sendMessage({ text })}
      />
      <ChatInput
        isGenerating={isLoading}
        onStop={stop}
        onSubmit={(text) => sendMessage({ text })}
        placeholder={placeholder}
      />
      <div className="flex flex-col gap-2 border-t border-aura-border px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
        <div aria-live="polite">
          {vibeError && (
            <p className="text-xs text-red-600" role="alert">
              {vibeError}
            </p>
          )}
          {analysisError && !vibeError && (
            <p className="text-xs text-amber-600" role="alert">
              Visual analysis note: {analysisError}
            </p>
          )}
          {isVibeReady && !vibeError && (
            <div className="flex items-start gap-2">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-green-600"
                aria-hidden="true"
              />
              <div>
                <p className="text-xs font-semibold text-aura-fg">
                  Vibe Ready
                </p>
                <p className="text-xs text-aura-muted">
                  {isAnalyzingAttributes
                    ? "Extracting visual attributes..."
                    : "Ready to be converted into visual concepts."}
                </p>
              </div>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={prepareVibe}
          disabled={isLoading || isFinalizingVibe || messages.length === 0}
          className="self-start rounded-lg border border-aura-border px-3 py-2 text-xs font-semibold text-aura-fg transition-colors hover:border-aura-accent hover:text-aura-accent focus:outline-none focus:ring-2 focus:ring-purple-200 disabled:cursor-not-allowed disabled:opacity-50 sm:self-auto"
        >
          {isFinalizingVibe
            ? "Preparing..."
            : vibeError
              ? "Try again"
              : isVibeReady
                ? "Refresh vibe"
                : "Prepare vibe"}
        </button>
      </div>
      <VibeSummary vibe={vibe} isReady={isVibeReady} />
      <VisualAttributes
        attributes={attributes}
        isLoading={isAnalyzingAttributes}
        error={analysisError}
        onRetry={vibe ? () => {
          setProductRecommendations(null);
          extractAttributes(vibe);
        } : undefined}
      />
      {isVibeReady && (
        <div className="border-t border-aura-border px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => {
              setProductRecommendations(null);
              setSelectedConceptId(null);
              generateConcepts(vibe);
            }}
            disabled={isGeneratingConcept || !vibe}
            className="w-full rounded-lg bg-aura-accent px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-300 disabled:cursor-not-allowed disabled:opacity-50 cursor-pointer"
          >
            {isGeneratingConcept
              ? "Generating visual inspiration..."
              : concepts.length > 0
                ? "Regenerate visual inspiration"
                : "Generate visual inspiration"}
          </button>
        </div>
      )}
      <ConceptPreview
        concepts={concepts}
        isGenerating={isGeneratingConcept}
        error={conceptError}
        onRegenerate={
          vibe ? (conceptId) => {
            // Clear matching state for this concept so the user can re-match
            // after regeneration by clicking the button again.
            if (selectedConceptId === conceptId) {
              setSelectedConceptId(null);
              setProductRecommendations(null);
            }
            regenerateConcept(conceptId, vibe);
          } : undefined
        }
        onFindProducts={attributes && !isAnalyzingAttributes ? handleFindProducts : undefined}
        selectedConceptId={selectedConceptId}
      />
      {!isAnalyzingAttributes && attributes && concepts.length > 0 && (
        <ProductRecommendations
          attributes={attributes}
          conceptImage={resolveConceptImage(concepts, selectedConceptId)}
          matchingTriggered={selectedConceptId !== null || productRecommendations !== null}
          products={productRecommendations}
          onProductsChange={handleProductRecommendationsChange}
        />
      )}
    </section>
  );
}