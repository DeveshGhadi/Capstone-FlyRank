import { normalizeVisualAttributes } from "./visualAttributesSchema.js";

/**
 * Known product catalog categories from Phase 2.
 */
export const CATALOG_CATEGORIES = Object.freeze([
  "accessories",
  "dresses",
  "hoodies",
  "jackets",
  "jeans",
  "shirts",
  "skirts",
  "sweaters",
  "t-shirts",
  "tops",
  "trousers",
]);

/**
 * Known product clothing types from Phase 2.
 */
export const CATALOG_CLOTHING_TYPES = Object.freeze([
  "bags",
  "bottoms",
  "dresses",
  "hair accessories",
  "jewelry",
  "outerwear",
  "shoes",
  "tops",
]);

/**
 * Keyword rules mapping extracted garment descriptors to catalog clothingType and category.
 */
export const GARMENT_TAXONOMY_MAP = [
  // Outerwear / Jackets
  {
    keywords: ["coat", "jacket", "blazer", "trench", "parka", "bomber", "cardigan", "overcoat", "shacket", "windbreaker"],
    clothingType: "outerwear",
    category: "jackets",
  },
  // Sweaters / Knitwear
  {
    keywords: ["sweater", "pullover", "turtleneck", "knit", "crewneck", "fleece"],
    clothingType: "tops",
    category: "sweaters",
  },
  // Hoodies
  {
    keywords: ["hoodie", "sweatshirt"],
    clothingType: "tops",
    category: "hoodies",
  },
  // T-shirts
  {
    keywords: ["t-shirt", "tee", "graphic tee"],
    clothingType: "tops",
    category: "t-shirts",
  },
  // Shirts / Button-downs
  {
    keywords: ["shirt", "button-down", "button up", "oxford", "flannel", "blouse"],
    clothingType: "tops",
    category: "shirts",
  },
  // General Tops
  {
    keywords: ["top", "tank", "camisole", "corset", "halter"],
    clothingType: "tops",
    category: "tops",
  },
  // Jeans
  {
    keywords: ["jean", "denim"],
    clothingType: "bottoms",
    category: "jeans",
  },
  // Trousers / Pants
  {
    keywords: ["trouser", "pants", "chino", "slack", "cargo", "jogger", "sweatpant"],
    clothingType: "bottoms",
    category: "trousers",
  },
  // Skirts
  {
    keywords: ["skirt", "mini skirt", "maxi skirt", "midi skirt", "pleated skirt"],
    clothingType: "bottoms",
    category: "skirts",
  },
  // Dresses
  {
    keywords: ["dress", "gown", "slip dress", "sundress"],
    clothingType: "dresses",
    category: "dresses",
  },
  // Shoes / Footwear
  {
    keywords: ["boot", "bootie", "loafer", "sneaker", "shoe", "heel", "sandal", "mule", "oxford shoe"],
    clothingType: "shoes",
    category: "accessories",
  },
  // Bags
  {
    keywords: ["bag", "tote", "crossbody", "backpack", "clutch", "purse"],
    clothingType: "bags",
    category: "accessories",
  },
  // Accessories & Jewelry
  {
    keywords: ["scarf", "hat", "cap", "beret", "belt", "sunglasses", "glasses", "gloves", "jewelry", "necklace", "ring", "earring"],
    clothingType: "jewelry",
    category: "accessories",
  },
];

/**
 * Keyword rules mapping seasons and occasions into product styleTags.
 */
export const CONTEXT_STYLE_TAG_MAP = [
  { match: ["autumn", "fall"], tag: "cozy fall" },
  { match: ["winter", "cold"], tag: "layering" },
  { match: ["dinner", "evening", "date night", "cocktail"], tag: "evening" },
  { match: ["formal", "gala", "black tie", "wedding"], tag: "formal" },
  { match: ["casual", "weekend", "brunch", "daywear", "coffee"], tag: "casual" },
  { match: ["academia", "university", "college", "library", "study"], tag: "dark academia" },
  { match: ["vintage", "retro", "thrift"], tag: "vintage" },
  { match: ["grunge", "punk"], tag: "grunge" },
  { match: ["cabin", "lodge", "outdoor", "nature"], tag: "cabincore" },
  { match: ["cottage", "floral", "pastoral"], tag: "cottagecore" },
];

/**
 * Prepares clean intermediate product-matching criteria from Phase 3 visual attributes.
 * This is a deterministic mapping without performing database queries or vector search.
 *
 * @param {import("../../../types/visualAttributes").VisualAttributes} rawAttributes
 * @returns {import("../../../types/visualAttributes").ProductMatchCriteria}
 */
export function prepareProductMatchCriteria(rawAttributes) {
  const attributes = normalizeVisualAttributes(rawAttributes);

  const categories = new Set();
  const clothingTypes = new Set();
  const styleTags = new Set(attributes.style);

  // 1. Map extracted clothing descriptors to candidate product categories & clothing types
  for (const item of attributes.clothing) {
    const lower = item.toLowerCase();
    for (const rule of GARMENT_TAXONOMY_MAP) {
      if (rule.keywords.some((kw) => lower.includes(kw))) {
        categories.add(rule.category);
        clothingTypes.add(rule.clothingType);
      }
    }
  }

  // 2. Map season and occasion context to product styleTags
  const combinedContext = [...attributes.season, ...attributes.occasion];
  for (const contextItem of combinedContext) {
    const lower = contextItem.toLowerCase();
    for (const rule of CONTEXT_STYLE_TAG_MAP) {
      if (rule.match.some((keyword) => lower.includes(keyword))) {
        styleTags.add(rule.tag);
      }
    }
  }

  return {
    colors: attributes.colors,
    categories: Array.from(categories),
    clothingTypes: Array.from(clothingTypes),
    patterns: attributes.patterns,
    styleTags: Array.from(styleTags),
    sourceGarments: attributes.clothing,
    season: attributes.season,
    occasion: attributes.occasion,
  };
}
