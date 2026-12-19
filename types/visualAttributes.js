/**
 * Centralized visual attributes extracted from a fashion vibe.
 * Used for visual analysis, UI display, and product-matching preparation.
 * @typedef {Object} VisualAttributes
 * @property {string[]} colors - Palette colors (e.g. "navy", "cream", "burgundy")
 * @property {string[]} clothing - Garments and apparel items (e.g. "trench coat", "linen trousers")
 * @property {string[]} patterns - Fabric prints or textures (e.g. "stripes", "houndstooth", "solid")
 * @property {string[]} style - Stylistic aesthetic tags (e.g. "minimalist", "old money", "streetwear")
 * @property {string[]} occasion - Event or wear contexts (e.g. "casual weekend", "evening dinner")
 * @property {string[]} season - Suitable climate or seasons (e.g. "autumn", "transitional")
 */

/**
 * Envelope for visual attribute API responses.
 * @typedef {Object} VisualAttributesResponse
 * @property {VisualAttributes} attributes
 */

/**
 * Intermediate search & filter criteria prepared for Phase 4 product matching.
 * Mapped from Phase 3 VisualAttributes to align with Phase 2 Product schema fields.
 * @typedef {Object} ProductMatchCriteria
 * @property {string[]} colors - Candidate color filters matching product.colors
 * @property {string[]} categories - Mapped product categories matching product.category
 * @property {string[]} clothingTypes - Mapped clothing types matching product.clothingType
 * @property {string[]} patterns - Pattern filters matching product.patterns
 * @property {string[]} styleTags - Combined aesthetic, season, and occasion tags matching product.styleTags
 * @property {string[]} sourceGarments - Original extracted garment descriptors
 * @property {string[]} season - Source season tags
 * @property {string[]} occasion - Source occasion tags
 */

export { };
