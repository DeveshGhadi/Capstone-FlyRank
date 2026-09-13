"use client";

import { useState, useRef, useCallback } from "react";

const CONCEPT_COUNT = 3;

const conceptVariations = [
  "Direction: Core Vibe - Direct interpretation of the structured vibe.",
  "Direction: Alternative Styling - Same aesthetic, but different garment combinations, silhouette, layering, or styling.",
  "Direction: Editorial Interpretation - Expressive/editorial interpretation while strictly preserving the core aesthetic."
];

function createConcept(sourceVibe) {
  return {
    id: crypto.randomUUID(),
    image: null,
    isLoading: true,
    isRegenerating: false,
    error: null,
    sourceVibe,
  };
}

async function requestConcept(vibe, seed) {
  const response = await fetch("/api/image", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ vibe, seed }),
  });
  const payload = await response.json();

  if (!response.ok || !payload.concept?.image?.dataUrl) {
    throw new Error(payload.error || "Unable to generate a visual concept.");
  }

  return payload.concept.image;
}

export default function useImageGeneration() {
  const [concepts, setConcepts] = useState([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState(null);
  const [regeneratingConceptIds, setRegeneratingConceptIds] = useState(new Set());

  const isGeneratingRef = useRef(false);
  const regeneratingConceptIdsRef = useRef(new Set());

  async function generateConcepts(vibe) {
    if (isGeneratingRef.current || regeneratingConceptIdsRef.current.size > 0) {
      return;
    }

    isGeneratingRef.current = true;
    setIsGenerating(true);
    setGenerationError(null);

    const nextConcepts = Array.from(
      { length: CONCEPT_COUNT },
      (_, index) => {
        const sourceVibe = {
          ...vibe,
          imagePrompt: `${conceptVariations[index]}\nDescription: ${vibe.imagePrompt}`.slice(
            0,
            600,
          ),
        };

        return createConcept(sourceVibe);
      },
    );

    setConcepts(nextConcepts);

    const results = await Promise.all(
      nextConcepts.map(async (concept) => {
        try {
          const image = await requestConcept(concept.sourceVibe);

          setConcepts((currentConcepts) =>
            currentConcepts.map((currentConcept) =>
              currentConcept.id === concept.id
                ? { ...currentConcept, image, isLoading: false }
                : currentConcept,
            ),
          );
          return true;
        } catch (error) {
          setConcepts((currentConcepts) =>
            currentConcepts.map((currentConcept) =>
              currentConcept.id === concept.id
                ? {
                  ...currentConcept,
                  isLoading: false,
                  error: error instanceof Error ? error.message : "The image generator could not create this concept.",
                }
                : currentConcept,
            ),
          );
          return false;
        }
      }),
    );

    if (results.some((result) => !result)) {
      setGenerationError("Some visual concepts could not be generated.");
    }

    setIsGenerating(false);
    isGeneratingRef.current = false;
  }

  async function regenerateConcept(conceptId, vibe) {
    if (isGeneratingRef.current || regeneratingConceptIdsRef.current.has(conceptId)) {
      return;
    }

    const conceptToRegenerate = concepts.find(
      (concept) => concept.id === conceptId,
    );

    if (!conceptToRegenerate) {
      return;
    }

    regeneratingConceptIdsRef.current.add(conceptId);
    setRegeneratingConceptIds(new Set(regeneratingConceptIdsRef.current));
    setConcepts((currentConcepts) =>
      currentConcepts.map((concept) =>
        concept.id === conceptId
          ? { ...concept, isRegenerating: true, error: null }
          : concept,
      ),
    );

    try {
      // Use a random seed to guarantee a new interpretation on regenerate
      const seed = Math.floor(Math.random() * 100000000);
      const image = await requestConcept(conceptToRegenerate.sourceVibe || vibe, seed);

      setConcepts((currentConcepts) =>
        currentConcepts.map((concept) =>
          concept.id === conceptId
            ? { ...concept, image, isRegenerating: false, error: null }
            : concept,
        ),
      );
    } catch (error) {
      setConcepts((currentConcepts) =>
        currentConcepts.map((concept) =>
          concept.id === conceptId
            ? {
              ...concept,
              isRegenerating: false,
              error: error instanceof Error ? error.message : "The image generator could not create this concept.",
            }
            : concept,
        ),
      );
    } finally {
      regeneratingConceptIdsRef.current.delete(conceptId);
      setRegeneratingConceptIds(new Set(regeneratingConceptIdsRef.current));
    }
  }

  const clearConcepts = useCallback(() => {
    setConcepts([]);
    setGenerationError(null);
  }, []);

  const restoreConcepts = useCallback((savedConcepts) => {
    setConcepts(savedConcepts);
  }, []);

  return {
    concepts,
    isGenerating,
    generationError,
    regeneratingConceptIds,
    generateConcepts,
    regenerateConcept,
    clearConcepts,
    restoreConcepts,
  };
}