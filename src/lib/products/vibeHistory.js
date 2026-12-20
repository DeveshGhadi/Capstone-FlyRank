import { compactProductRecommendations } from "./sessionPersistence.js";

export const VIBE_HISTORY_STORAGE_KEY = "aurafit-vibe-history";
export const VIBE_HISTORY_LIMIT = 12;

export function createVibeHistoryId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `vibe-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeHistorySession(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.id !== "string") return null;

  const createdAt = typeof raw.createdAt === "string" ? raw.createdAt : null;
  const updatedAt = typeof raw.updatedAt === "string" ? raw.updatedAt : createdAt;

  if (!createdAt || Number.isNaN(new Date(createdAt).getTime())) return null;

  const concepts = Array.isArray(raw.concepts)
    ? raw.concepts
      .filter((concept) => concept && typeof concept === "object")
      .slice(0, 3)
      .map((concept) => ({
        ...concept,
        id: typeof concept.id === "string" ? concept.id : createVibeHistoryId(),
        image: concept.image && typeof concept.image === "object"
          ? {
            ...concept.image,
            dataUrl: typeof concept.image.dataUrl === "string" ? concept.image.dataUrl : "",
          }
          : null,
      }))
    : [];

  return {
    id: raw.id,
    title: typeof raw.title === "string" && raw.title.trim()
      ? raw.title.trim().slice(0, 160)
      : "Saved AuraFit vibe",
    createdAt,
    updatedAt: updatedAt && !Number.isNaN(new Date(updatedAt).getTime()) ? updatedAt : createdAt,
    messages: Array.isArray(raw.messages) ? raw.messages.slice(0, 100) : [],
    vibe: raw.vibe && typeof raw.vibe === "object" ? raw.vibe : null,
    attributes: raw.attributes && typeof raw.attributes === "object" ? raw.attributes : null,
    concepts,
    products: compactProductRecommendations(raw.products),
    selectedConceptId: typeof raw.selectedConceptId === "string" ? raw.selectedConceptId : null,
  };
}

export function readVibeHistory() {
  if (typeof window === "undefined") return [];

  try {
    const stored = localStorage.getItem(VIBE_HISTORY_STORAGE_KEY);
    if (!stored) return [];

    const parsed = JSON.parse(stored);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map(normalizeHistorySession)
      .filter(Boolean)
      .sort((left, right) => new Date(right.updatedAt).getTime() - new Date(left.updatedAt).getTime())
      .slice(0, VIBE_HISTORY_LIMIT);
  } catch {
    return [];
  }
}

export function getVibeHistorySession(id) {
  if (typeof id !== "string" || !id.trim()) return null;
  return readVibeHistory().find((session) => session.id === id) || null;
}

export function saveVibeHistorySession(session) {
  if (typeof window === "undefined" || !session || typeof session !== "object") return null;

  const now = new Date().toISOString();
  const existing = getVibeHistorySession(session.id);
  const normalized = normalizeHistorySession({
    ...session,
    id: typeof session.id === "string" && session.id.trim() ? session.id : createVibeHistoryId(),
    title: typeof session.title === "string" && session.title.trim()
      ? session.title
      : session.vibe?.aesthetic || "Saved AuraFit vibe",
    createdAt: existing?.createdAt || session.createdAt || now,
    updatedAt: now,
  });

  if (!normalized) return null;

  const history = readVibeHistory()
    .filter((item) => item.id !== normalized.id);

  try {
    localStorage.setItem(
      VIBE_HISTORY_STORAGE_KEY,
      JSON.stringify([normalized, ...history].slice(0, VIBE_HISTORY_LIMIT)),
    );
    return normalized;
  } catch {
    const compactHistory = [normalized, ...history]
      .slice(0, VIBE_HISTORY_LIMIT)
      .map((item) => ({
        ...item,
        concepts: item.concepts.map((concept) => ({
          ...concept,
          image: concept.image
            ? { ...concept.image, dataUrl: "" }
            : null,
        })),
      }));

    try {
      localStorage.setItem(VIBE_HISTORY_STORAGE_KEY, JSON.stringify(compactHistory));
      return normalized;
    } catch {
      return null;
    }
  }
}

export function deleteVibeHistorySession(id) {
  if (typeof window === "undefined") return false;

  const history = readVibeHistory().filter((item) => item.id !== id);
  try {
    localStorage.setItem(VIBE_HISTORY_STORAGE_KEY, JSON.stringify(history));
    return true;
  } catch {
    return false;
  }
}

export function clearVibeHistory() {
  if (typeof window === "undefined") return false;

  try {
    localStorage.removeItem(VIBE_HISTORY_STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
