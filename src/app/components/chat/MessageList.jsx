"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { ArrowDown } from "lucide-react";

import Message, { getMessageText } from "./Message";
import ThinkingIndicator from "./ThinkingIndicator";

const BOTTOM_THRESHOLD = 32;

export default function MessageList({
  messages = [],
  isLoading = false,
  error,
  onRetry,
}) {
  const scrollContainerRef = useRef(null);
  const isNearBottomRef = useRef(true);
  const isProgrammaticScrollRef = useRef(false);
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
    const nearBottom = isNearBottom();

    if (isProgrammaticScrollRef.current) {
      if (nearBottom) {
        isProgrammaticScrollRef.current = false;
      }
      return;
    }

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
    isProgrammaticScrollRef.current = !prefersReducedMotion;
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

    if (container) {
      container.scrollTop = container.scrollHeight;
    }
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
          <div className="flex min-h-64 items-center justify-center text-center">
            <p className="max-w-sm text-sm leading-6 text-gray-500">
              Start with a mood, aesthetic, or outfit idea and shape it with your
              Vibe Stylist.
            </p>
          </div>
        ) : (
          messages.map((message, index) => (
            <Message
              key={message.id ?? `message-${index}`}
              message={message}
              isGenerating={isLoading}
            />
          ))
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