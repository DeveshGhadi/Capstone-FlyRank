import test, { describe, afterEach } from "node:test";
import assert from "node:assert/strict";
import {
  VIBE_HISTORY_STORAGE_KEY,
  clearVibeHistory,
  deleteVibeHistorySession,
  readVibeHistory,
  saveVibeHistorySession,
  getVibeHistorySession,
} from "../src/lib/products/vibeHistory.js";

const previousWindow = globalThis.window;
const previousLocalStorage = globalThis.localStorage;

function installStorage(initialEntries = []) {
  const values = new Map([
    [VIBE_HISTORY_STORAGE_KEY, JSON.stringify(initialEntries)],
  ]);
  globalThis.window = {};
  globalThis.localStorage = {
    getItem: (key) => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
}

afterEach(() => {
  globalThis.window = previousWindow;
  globalThis.localStorage = previousLocalStorage;
});

describe("Persistent vibe history", () => {
  test("saves and reopens a completed vibe snapshot", () => {
    installStorage();
    const saved = saveVibeHistorySession({
      id: "vibe-1",
      title: "Minimal black tailoring",
      vibe: { aesthetic: "Minimal black tailoring" },
      attributes: { colors: ["black"] },
      concepts: [{ id: "concept-1", image: { dataUrl: "data:image/png;base64,AA==" } }],
      messages: [{ id: "message-1", role: "user", parts: [{ type: "text", text: "Black outfit" }] }],
      products: null,
      selectedConceptId: "concept-1",
    });

    assert.equal(saved.id, "vibe-1");
    assert.equal(readVibeHistory().length, 1);
    assert.equal(getVibeHistorySession("vibe-1").title, "Minimal black tailoring");
  });

  test("malformed storage safely returns an empty history", () => {
    installStorage();
    globalThis.localStorage.getItem = () => "{not-json";
    assert.deepEqual(readVibeHistory(), []);
  });

  test("deletes one session and clears the complete history", () => {
    installStorage();
    saveVibeHistorySession({ id: "vibe-1", title: "One", vibe: { aesthetic: "One" } });
    saveVibeHistorySession({ id: "vibe-2", title: "Two", vibe: { aesthetic: "Two" } });

    assert.equal(deleteVibeHistorySession("vibe-1"), true);
    assert.equal(readVibeHistory().some((session) => session.id === "vibe-1"), false);

    assert.equal(clearVibeHistory(), true);
    assert.deepEqual(readVibeHistory(), []);
  });

  test("vibe-ready snapshot can be read immediately before concept generation", () => {
    installStorage();
    const saved = saveVibeHistorySession({
      id: "ready-vibe",
      title: "rustic cozy",
      vibe: { aesthetic: "rustic cozy", imagePrompt: "cozy fall outfit" },
      attributes: null,
      concepts: [],
      products: null,
      messages: [{ id: "m1", role: "assistant", parts: [{ type: "text", text: "Vibe Ready" }] }],
    });

    assert.equal(saved.id, "ready-vibe");
    assert.equal(getVibeHistorySession("ready-vibe").vibe.aesthetic, "rustic cozy");
  });

  test("keeps no more than 12 history entries", () => {
    installStorage();
    for (let index = 1; index <= 14; index += 1) {
      saveVibeHistorySession({
        id: `vibe-${index}`,
        title: `Vibe ${index}`,
        vibe: { aesthetic: `Vibe ${index}` },
      });
    }

    const history = readVibeHistory();
    assert.equal(history.length, 12);
    assert.equal(history.some((session) => session.id === "vibe-1"), false);
  });

  test("normalizes malformed entries and bounds the stored history", () => {
    installStorage([
      null,
      { id: "broken" },
      {
        id: "valid",
        title: "Valid",
        createdAt: "2026-12-19T10:00:00.000Z",
        updatedAt: "2026-12-19T10:00:00.000Z",
        vibe: { aesthetic: "Valid" },
      },
    ]);

    assert.equal(readVibeHistory().length, 1);
    assert.equal(readVibeHistory()[0].id, "valid");
  });
});
