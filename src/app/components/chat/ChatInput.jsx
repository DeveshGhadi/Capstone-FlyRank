"use client";

import { useRef, useState } from "react";
import { Send, Square } from "lucide-react";

export default function ChatInput({
  onSubmit,
  onStop,
  disabled = false,
  isGenerating = false,
  placeholder = "Write a message...",
}) {
  const [value, setValue] = useState("");
  const textareaRef = useRef(null);

  const canSend = !disabled && !isGenerating && value.trim().length > 0;

  function submit() {
    const message = value.trim();
    if (!message || disabled || isGenerating) return;

    onSubmit?.(message);
    setValue("");

    // Keep textarea focused so the user can type the next message immediately
    textareaRef.current?.focus();
  }

  function handleSubmit(event) {
    event.preventDefault();
    submit();
  }

  function handleKeyDown(event) {
    if (event.key === "Enter" && !event.shiftKey) {
      // Enter alone → send (only if allowed)
      event.preventDefault();
      submit();
    }
    // Shift+Enter → default textarea behaviour (new line) — no action needed
  }

  function handleStop() {
    onStop?.();
    // After stop, refocus so user can type the next message straight away
    textareaRef.current?.focus();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex min-w-0 items-end gap-2 border-t border-gray-200 bg-white p-3 sm:p-4"
    >
      <label htmlFor="chat-message" className="sr-only">
        Message
      </label>
      <textarea
        ref={textareaRef}
        id="chat-message"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        disabled={disabled}
        rows={1}
        className="min-h-11 min-w-0 flex-1 resize-none rounded-lg border border-gray-300 px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:border-purple-500 focus:outline-none focus:ring-2 focus:ring-purple-100 disabled:cursor-not-allowed disabled:bg-gray-50"
      />
      {isGenerating ? (
        <button
          type="button"
          onClick={handleStop}
          aria-label="Stop generating"
          title="Stop generating"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-gray-300 bg-white text-gray-700 transition-colors hover:border-gray-400 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-purple-300"
        >
          <Square className="h-4 w-4" aria-hidden="true" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Send message"
          title="Send message"
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-purple-600 text-white transition-colors hover:bg-purple-700 focus:outline-none focus:ring-2 focus:ring-purple-300 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </form>
  );
}