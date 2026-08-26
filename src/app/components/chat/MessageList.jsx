"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown, Sparkles } from "lucide-react";

import Message, { getMessageText } from "./Message";
import ThinkingIndicator from "./ThinkingIndicator";

const BOTTOM_THRESHOLD = 32;

export default function MessageList({
  messages = [],
  isLoading = false,
  error,
  onRetry,
  onSuggestionClick,
}) {
  const scrollContainerRef = useRef(null);
  const isNearBottomRef = useRef(true);
  // Timestamp (ms) until which scroll events are considered programmatic.
  // Using a deadline instead of a boolean flag means it self-expires:
  // if a user scroll arrives after the deadline the handler treats it as
  // user-initiated even if the smooth animation is still running.
  const programmaticScrollUntilRef = useRef(0);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);

  const lastMessage = messages[messages.length - 1];
  const hasAssistantContent =
    lastMessage?.role === "assistant" && Boolean(getMessageText(lastMessage));
  const showThinkingIndicator = isLoading && !hasAssistantContent;

  function isNearBottom() {
    const container = scrollContainerRef.current;

    if (!container) {
      return true;
    }

    return (
      container.scrollHeight - container.scrollTop - container.clientHeight <=
      BOTTOM_THRESHOLD
    );
  }

  function handleScroll() {
    // Ignore scroll events that are part of a programmatic scroll animation,
    // but only within the deadline window. Once the window expires every
    // scroll event — including the user scrolling mid-animation — is treated
    // as user-initiated so isNearBottomRef stays accurate.
    if (Date.now() < programmaticScrollUntilRef.current) {
      return;
    }

    const nearBottom = isNearBottom();
    isNearBottomRef.current = nearBottom;
    setShowJumpToLatest((isVisible) => {
      const shouldShow = !nearBottom;
      return isVisible === shouldShow ? isVisible : shouldShow;
    });
  }

  function scrollToLatest() {
    const container = scrollContainerRef.current;

    if (!container) {
      return;
    }

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    // Mark scroll events as programmatic for 150 ms — long enough to cover a
    // smooth-scroll animation start, short enough that a deliberate upscroll
    // immediately after will be caught once the window expires.
    if (!prefersReducedMotion) {
      programmaticScrollUntilRef.current = Date.now() + 150;
    }

    container.scrollTo({
      top: container.scrollHeight,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });

    isNearBottomRef.current = true;
    setShowJumpToLatest(false);
  }

  useLayoutEffect(() => {
    if (!isNearBottomRef.current) {
      return;
    }

    const container = scrollContainerRef.current;

    if (!container) {
      return;
    }

    // Instant jump (no animation) so we never need to suppress user scroll
    // events during streaming. Smooth scroll is only used by scrollToLatest.
    container.scrollTop = container.scrollHeight;
  }, [messages, isLoading]);

  return (
    <div className="relative">
      <div
        ref={scrollContainerRef}
        onScroll={handleScroll}
        className="min-h-80 max-h-[min(65vh,42rem)] overscroll-contain space-y-5 overflow-x-hidden overflow-y-auto bg-aura-surface p-3 sm:space-y-6 sm:p-6"
        aria-live="polite"
        aria-label="Conversation"
        aria-busy={showThinkingIndicator}
      >
        {messages.length === 0 ? (
          <div className="flex min-h-[24rem] flex-col items-center justify-center p-4 text-center sm:p-8">
            <div className="mb-6 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-purple-500 to-indigo-600 text-white shadow-lg">
              <Sparkles className="h-8 w-8" aria-hidden="true" />
            </div>
            <h2 className="mb-3 text-2xl font-bold tracking-tight text-aura-fg">
              AuraFit Vibe Stylist
            </h2>
            <p className="mb-10 max-w-md text-base leading-relaxed text-aura-muted">
              Start with a mood, aesthetic, or outfit idea and shape it with your AI stylist. Choose a vibe below to get started.
            </p>
            <div className="flex w-full max-w-xl flex-wrap justify-center gap-3">
              {[
                "Cozy fall weekend",
                "Dark academia",
                "Minimal summer",
                "Y2K streetwear",
                "Soft romantic",
                "Casual monochrome",
              ].map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => onSuggestionClick?.(suggestion)}
                  className="rounded-full border border-aura-border bg-aura-surface px-5 py-2.5 text-sm font-medium text-aura-fg shadow-sm transition-all hover:scale-105 hover:border-aura-accent hover:text-aura-accent hover:shadow-md focus:outline-none focus:ring-2 focus:ring-purple-200"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((message, index) => {
            const isLast = index === messages.length - 1;
            const isLastGenerating = isLast && isLoading;
            const text = getMessageText(message);

            if (message.role === "assistant" && !text && isLastGenerating) {
              return null;
            }

            // An assistant message with no text that is not actively streaming
            // was either stopped before tokens arrived or returned empty. In
            // both cases the neutral "response stopped" label is most accurate.
            const wasInterrupted =
              message.role === "assistant" &&
              !text &&
              !isLastGenerating;
            return (
              <Message
                key={message.id ?? `message-${index}`}
                message={message}
                isLastGenerating={isLastGenerating}
                wasInterrupted={wasInterrupted}
              />
            );
          })
        )}

        {showThinkingIndicator && <ThinkingIndicator />}
        {error && (
          <div className="flex flex-col items-center gap-2 text-center" role="alert">
            <p className="text-sm text-red-600">
              The Vibe Stylist could not complete that response.
            </p>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                disabled={isLoading}
                className="rounded-lg border border-aura-border px-3 py-2 text-xs font-semibold text-aura-fg transition-colors hover:border-aura-accent hover:text-aura-accent focus:outline-none focus:ring-2 focus:ring-purple-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Try again
              </button>
            )}
          </div>
        )}
      </div>

      {showJumpToLatest && (
        <button
          type="button"
          onClick={scrollToLatest}
          className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-2 rounded-full border border-aura-border bg-aura-surface px-3 py-2 text-xs font-semibold text-aura-fg shadow-md transition-colors hover:border-aura-accent hover:text-aura-accent focus:outline-none focus:ring-2 focus:ring-purple-200 sm:bottom-4"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
          Jump to latest
        </button>
      )}
    </div>
  );
}
