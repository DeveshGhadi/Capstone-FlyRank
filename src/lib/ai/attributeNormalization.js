const COMMON_PHRASE_REPLACEMENTS = Object.freeze({
  "navy blue": "blue",
  "navy": "blue",
  "off-white": "white",
  "ivory": "white",
  "casual wear": "casual",
  "smart casual": "casual",
  "autumn": "fall",
  "cozy fall": "fall",
  "t-shirts": "t-shirt",
  "t shirt": "t-shirt",
  "tshirts": "t-shirt",
  "oversized blazer": "blazer",
  "oversized hoodie": "hoodie",
  "oversized sweater": "sweater",
  "oversized jacket": "jacket",
  "oversized shirt": "shirt",
  "wide leg trousers": "trousers",
  "wide-leg trousers": "trousers",
  "wide leg pants": "pants",
  "wide-leg pants": "pants",
});

const COMMON_DESCRIPTOR_TOKENS = Object.freeze([
  "oversized",
  "wide",
  "wide-leg",
  "wideleg",
  "chunky",
  "relaxed",
  "slim",
  "structured",
  "soft",
  "minimal",
  "classic",
  "tailored",
  "plain",
  "lightweight",
  "heavyweight",
  "ribbed",
  "fleece",
  "linen",
  "woven",
  "cashmere",
  "knit",
  "cotton",
  "silk",
  "denim",
  "faux",
  "desaturated",
  "long",
  "short",
  "loose",
  "structured",
  "casual",
  "wear",
]);

const COMMON_SINGULAR_REPLACEMENTS = Object.freeze({
  "blazers": "blazer",
  "jackets": "jacket",
  "sweaters": "sweater",
  "hoodies": "hoodie",
  "shirts": "shirt",
  "t-shirts": "t-shirt",
  "trousers": "trouser",
  "pants": "pant",
  "jeans": "jean",
  "boots": "boot",
  "sneakers": "sneaker",
  "bags": "bag",
  "earrings": "earring",
  "tops": "top",
  "dresses": "dress",
  "skirts": "skirt",
  "coats": "coat",
  "sheets": "sheet",
  "colors": "color",
  "styles": "style",
  "patterns": "pattern",
  "occasions": "occasion",
  "seasons": "season",
});

function collapseWhitespace(value) {
  return value.replace(/\s+/g, " ").trim();
}

function normalizePunctuation(value) {
  return value
    .toLowerCase()
    .replace(/[_/\\]+/g, " ")
    .replace(/[&]+/g, " and ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/-/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function singularizeToken(token) {
  const lowered = token.trim().toLowerCase();
  if (!lowered) return "";

  if (COMMON_SINGULAR_REPLACEMENTS[lowered]) {
    return COMMON_SINGULAR_REPLACEMENTS[lowered];
  }

  if (lowered.endsWith("ies") && lowered.length > 3) {
    return `${lowered.slice(0, -3)}y`;
  }

  if (lowered.endsWith("sses") && lowered.length > 5) {
    return lowered.slice(0, -2);
  }

  if (lowered.endsWith("s") && lowered.length > 3 && !lowered.endsWith("ss")) {
    return lowered.slice(0, -1);
  }

  return lowered;
}

function stripCommonDescriptorTokens(tokens) {
  return tokens.filter((token) => !COMMON_DESCRIPTOR_TOKENS.includes(token));
}

function normalizeComparableValue(value) {
  if (value == null) return "";

  const raw = String(value).trim();
  if (!raw) return "";

  const phraseKey = Object.keys(COMMON_PHRASE_REPLACEMENTS).find(
    (phrase) => raw.toLowerCase() === phrase || raw.toLowerCase().includes(phrase),
  );

  if (phraseKey) {
    return COMMON_PHRASE_REPLACEMENTS[phraseKey];
  }

  let normalized = normalizePunctuation(raw);

  if (!normalized) return "";

  const phraseFallback = Object.keys(COMMON_PHRASE_REPLACEMENTS).find(
    (phrase) => normalized.includes(phrase),
  );

  if (phraseFallback) {
    return COMMON_PHRASE_REPLACEMENTS[phraseFallback];
  }

  const tokens = normalized.split(" ").map(singularizeToken).filter(Boolean);
  const cleaned = stripCommonDescriptorTokens(tokens);

  if (cleaned.length === 0) {
    return tokens.join(" ");
  }

  return collapseWhitespace(cleaned.join(" "));
}

function normalizeStringList(values) {
  if (!Array.isArray(values)) {
    if (values == null) return [];
    return normalizeStringList([values]);
  }

  const seen = new Set();
  const result = [];

  for (const value of values) {
    const normalized = normalizeComparableValue(value);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }

  return result;
}

export function normalizeAttributeValue(value) {
  return normalizeComparableValue(value);
}

export function normalizeAttributeList(values) {
  return normalizeStringList(values);
}

export function normalizeVisualAttributeSet(attributes = {}) {
  return {
    colors: normalizeAttributeList(attributes.colors),
    clothing: normalizeAttributeList(attributes.clothing),
    patterns: normalizeAttributeList(attributes.patterns),
    style: normalizeAttributeList(attributes.style),
    occasion: normalizeAttributeList(attributes.occasion),
    season: normalizeAttributeList(attributes.season),
  };
}

export function normalizeProductAttributeSet(product = {}) {
  const productStyleTags = Array.isArray(product.styleTags)
    ? product.styleTags
    : product.styleTags
      ? [product.styleTags]
      : [];

  const clothingCandidates = [
    product.clothingType,
    product.category,
    product.name,
  ];

  return {
    colors: normalizeAttributeList(product.colors),
    clothing: normalizeAttributeList(clothingCandidates),
    patterns: normalizeAttributeList(product.patterns),
    style: normalizeAttributeList(productStyleTags),
    occasion: normalizeAttributeList(productStyleTags),
    season: normalizeAttributeList(productStyleTags),
  };
}

export function normalizeComparableAttributeSet(attributes = {}) {
  const normalized = normalizeVisualAttributeSet(attributes);
  return {
    ...normalized,
    color: normalized.colors,
    category: normalized.clothing,
  };
}
