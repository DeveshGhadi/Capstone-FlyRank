export const vibeCategories = Object.freeze([
  Object.freeze({ label: "Cozy Fall", category: "sweaters" }),
  Object.freeze({ label: "Dark Academia", category: "jackets" }),
  Object.freeze({ label: "Y2K", category: "t-shirts" }),
  Object.freeze({ label: "Minimal Streetwear", category: "shirts" }),
  Object.freeze({ label: "Coastal Summer", category: "dresses" }),
  Object.freeze({ label: "Old Money", category: "trousers" }),
]);

export function buildExploreProductsHref(category) {
  if (typeof category !== "string" || category.trim().length === 0) {
    return "/products";
  }
  return `/products?category=${encodeURIComponent(category.trim())}`;
}
