"use client";

import { useEffect, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { CheckCircle2 } from "lucide-react";

import ChatInput from "./ChatInput";
import ConceptPreview from "./ConceptPreview";
import MessageList from "./MessageList";
import VibeSummary from "./VibeSummary";
import useImageGeneration from "./useImageGeneration";
import useVibeState from "./useVibeState";


export default function Chat({
  placeholder = "Describe your vibe...",
  initialVibe = null,
  onVibeReady,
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
  const isLoading = status === "submitted" || status === "streaming";

  // Restore session on mount
  useEffect(() => {
    try {
      const savedSession = localStorage.getItem("aurafit-vibe-session");
      if (savedSession) {
        const parsed = JSON.parse(savedSession);

        if (Array.isArray(parsed.messages) && parsed.messages.length > 0) {
          setMessages(parsed.messages);
        }
        if (parsed.vibe) {
          setVibeResult(parsed.vibe);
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
    } catch (e) {
      console.error("Failed to restore vibe session", e);
    } finally {
      setIsInitialized(true);
    }
  }, [setMessages, setVibeResult, restoreConcepts]);

  // Persist session whenever state changes
  useEffect(() => {
    if (isInitialized) {
      try {
        const session = {
          messages,
          vibe,
          concepts
        };
        localStorage.setItem("aurafit-vibe-session", JSON.stringify(session));
      } catch (e) {
        if (e.name === "QuotaExceededError" || e.code === 22) {
          console.error("LocalStorage quota exceeded when saving vibe session. Image sizes are too large.");
          // Temporary strategy: Strip image data URLs to prevent total persistence failure
          const safeConcepts = concepts.map(c => ({
            ...c,
            image: c.image ? { ...c.image, dataUrl: "" } : null,
            error: c.image && c.image.dataUrl ? "Storage limits exceeded. Please regenerate this concept." : c.error
          }));
          const safeSession = { messages, vibe, concepts: safeConcepts };
          try {
            localStorage.setItem("aurafit-vibe-session", JSON.stringify(safeSession));
          } catch (fallbackError) {
            console.error("Failed to persist even safe session", fallbackError);
          }
        } else {
          console.error("Failed to persist vibe session", e);
        }
      }
    }
  }, [messages, vibe, concepts, isInitialized]);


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
      clearConcepts();
      onVibeReady?.(payload.vibe);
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
                  Ready to be converted into visual concepts.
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
      {isVibeReady && (
        <div className="border-t border-aura-border px-4 py-4 sm:px-6">
          <button
            type="button"
            onClick={() => generateConcepts(vibe)}
            disabled={isGeneratingConcept || !vibe}
            className="w-full rounded-lg bg-aura-accent px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-300 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isGeneratingConcept
              ? "Generating visual concepts..."
              : concepts.length > 0
                ? "Regenerate visual concepts"
                : "Generate visual concepts"}
          </button>
        </div>
      )}
      <ConceptPreview
        concepts={concepts}
        isGenerating={isGeneratingConcept}
        error={conceptError}
        onRegenerate={
          vibe ? (conceptId) => regenerateConcept(conceptId, vibe) : undefined
        }
      />
    </section>
  );
}