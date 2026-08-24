"use client";

import { useState } from "react";

/**
 * @typedef {import("../../../../types/vibe").Vibe} Vibe
 */

/**
 * Holds the structured result separately from conversational messages.
 * @param {Vibe | null} initialVibe
 */
export default function useVibeState(initialVibe = null) {
  const [vibe, setVibe] = useState(initialVibe);
  const [isVibeReady, setIsVibeReady] = useState(Boolean(initialVibe));

  /**
   * Accept only an already validated structured result from a future flow.
   * @param {Vibe} nextVibe
   */
  function setVibeResult(nextVibe) {
    setVibe(nextVibe);
    setIsVibeReady(true);
  }

  function clearVibe() {
    setVibe(null);
    setIsVibeReady(false);
  }

  return { vibe, isVibeReady, setVibeResult, clearVibe };
}