import { z } from "zod";

import { normalizeVisualAttributeSet } from "./attributeNormalization.js";

const attributeListSchema = z.array(z.string().trim().min(1)).default([]);

/**
 * Centralized schema for Phase 3 visual fashion attributes.
 * Represents extracted fashion dimensions across all 6 core categories.
 */
export const visualAttributesSchema = z.object({
  colors: attributeListSchema,
  clothing: attributeListSchema,
  patterns: attributeListSchema,
  style: attributeListSchema,
  occasion: attributeListSchema,
  season: attributeListSchema,
});

/**
 * Wrapper schema for API responses returning visual attributes.
 */
export const visualAttributesResponseSchema = z.object({
  attributes: visualAttributesSchema,
});

/**
 * Empty baseline structure for visual attributes state initialization.
 */
export const emptyVisualAttributes = Object.freeze({
  colors: [],
  clothing: [],
  patterns: [],
  style: [],
  occasion: [],
  season: [],
});

/**
 * Validates any candidate object against the visual attributes schema.
 * @param {unknown} data
 * @returns {import("zod").SafeParseReturnType<unknown, import("../../../types/visualAttributes").VisualAttributes>}
 */
export function validateVisualAttributes(data) {
  return visualAttributesSchema.safeParse(data);
}

/**
 * Normalizes visual attributes for consistent downstream processing and product matching:
 * - Trims whitespace
 * - Converts strings to lowercase for case-insensitive matching
 * - Removes duplicates while preserving order
 * @param {import("../../../types/visualAttributes").VisualAttributes} attributes
 * @returns {import("../../../types/visualAttributes").VisualAttributes}
 */
export function normalizeVisualAttributes(attributes) {
  const parsed = visualAttributesSchema.parse(attributes);
  return normalizeVisualAttributeSet(parsed);
}

export { prepareProductMatchCriteria } from "./productMapping.js";
