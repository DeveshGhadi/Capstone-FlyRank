"use client";

import { useState, useRef, useCallback } from "react";

/**
 * @typedef {import("../../../../types/visualAttributes").VisualAttributes} VisualAttributes
 */

/**
 * Manages extraction, loading, error, and persistence state for Phase 3 visual attributes.
 * @param {VisualAttributes | null} initialAttributes
 */
export default function useVisualAttributes(initialAttributes = null) {
  const [attributes, setAttributes] = useState(initialAttributes);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState(null);

  const isAnalyzingRef = useRef(false);
  const attributesRef = useRef(initialAttributes);
  const lastAnalyzedVibePromptRef = useRef(null);

  /**
   * Request attribute extraction from /api/analyze-vibe for a valid structured vibe.
   * Safe and non-throwing to protect the rest of the vibe workflow.
   * @param {import("../../../../types/vibe").Vibe} vibe
   */
  const extractAttributes = useCallback(async (vibe) => {
    if (!vibe || typeof vibe !== "object") {
      return null;
    }

    // Guard against duplicate in-flight requests
    if (isAnalyzingRef.current) {
      return null;
    }

    // Skip duplicate extraction if this exact vibe was already analyzed
    if (
      attributesRef.current &&
      lastAnalyzedVibePromptRef.current === vibe.imagePrompt
    ) {
      return attributesRef.current;
    }

    isAnalyzingRef.current = true;
    setIsAnalyzing(true);
    setAnalysisError(null);

    try {
      const response = await fetch("/api/analyze-vibe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vibe }),
      });

      const payload = await response.json();

      if (!response.ok || !payload.attributes) {
        throw new Error(payload.error || "Unable to extract visual attributes.");
      }

      setAttributes(payload.attributes);
      attributesRef.current = payload.attributes;
      lastAnalyzedVibePromptRef.current = vibe.imagePrompt;
      return payload.attributes;
    } catch (error) {
      setAnalysisError(
        error instanceof TypeError
          ? "Unable to reach visual analysis service. Please check your connection."
          : error instanceof Error
            ? error.message
            : "The visual analysis service encountered an error.",
      );
      return null;
    } finally {
      isAnalyzingRef.current = false;
      setIsAnalyzing(false);
    }
  }, []);

  const clearAttributes = useCallback(() => {
    setAttributes(null);
    attributesRef.current = null;
    setAnalysisError(null);
    lastAnalyzedVibePromptRef.current = null;
  }, []);

  const restoreAttributes = useCallback((savedAttributes) => {
    if (savedAttributes && typeof savedAttributes === "object") {
      setAttributes(savedAttributes);
      attributesRef.current = savedAttributes;
    }
  }, []);

  return {
    attributes,
    isAnalyzing,
    analysisError,
    extractAttributes,
    clearAttributes,
    restoreAttributes,
  };
}
