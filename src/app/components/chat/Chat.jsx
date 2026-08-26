"use client";

import { useEffect, useState } from "react";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { CheckCircle2 } from "lucide-react";

import ChatInput from "./ChatInput";
import MessageList from "./MessageList";
import VibeSummary from "./VibeSummary";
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
  const [isFinalizingVibe, setIsFinalizingVibe] = useState(false);
  const [vibeError, setVibeError] = useState(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const isLoading = status === "submitted" || status === "streaming";

  // Restore messages from localStorage on mount
  useEffect(() => {
    try {
      const saved = localStorage.getItem("aurafit-vibe-chat");
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setMessages(parsed);
        }
      }
    } catch (e) {
      console.error("Failed to restore chat", e);
    } finally {
      setIsInitialized(true);
    }
  }, [setMessages]);

  // Persist messages whenever they change after initialization
  useEffect(() => {
    if (isInitialized) {
      localStorage.setItem("aurafit-vibe-chat", JSON.stringify(messages));
    }
  }, [messages, isInitialized]);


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
    </section>
  );
}