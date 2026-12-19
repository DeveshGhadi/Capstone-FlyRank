import { Product, getProductsCollection } from "../../../models/Product.js";
import { isAllowedOutboundUrl, getAllowedOutboundDomains } from "../../../lib/products/imageAllowlist.js";
import { getProductDisclosureText } from "../../../lib/products/affiliate.js";
import clientPromise from "../../../lib/db/mongodb.js";

const AFFILIATE_DISCLOSURE = getProductDisclosureText();

/**
 * Logs a lightweight click event to the `product_clicks` collection.
 * Failures are suppressed — click logging must never block the redirect.
 */
async function defaultLogClick(productId, meta = {}) {
  try {
    const client = await clientPromise;
    const db = client.db();
    const collection = db.collection("product_clicks");

    await collection.insertOne({
      productId,
      store: meta.store || null,
      source: meta.source || null,
      clickedAt: new Date(),
    });
  } catch {
    // Suppress — click logging is best-effort and must never block the redirect
  }
}

/**
 * Best-effort update of product availability when an outbound link is dead or unavailable.
 */
async function defaultUpdateAvailability(productId, availability) {
  try {
    const collection = await getProductsCollection();
    await collection.updateOne(
      { _id: productId },
      { $set: { availability, updatedAt: new Date() } },
    );
  } catch {
    // Suppress — availability update must never crash the outbound route
  }
}

/**
 * Lightweight store link availability check (HEAD request with short timeout).
 * Only flags clear 404/410 responses as gone; network errors, timeouts, or 403s
 * do not falsely mark products out of stock.
 */
async function defaultCheckDestinationAlive(url) {
  try {
    const response = await fetch(url, {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(2500),
    });

    if (response.status === 404 || response.status === 410) {
      return { alive: false, status: response.status };
    }

    return { alive: true, status: response.status };
  } catch {
    return { alive: true, status: null };
  }
}

/**
 * Factory for GET /api/out?id=<productId> to enable unit testing without live DB/network.
 */
export function createOutHandler(deps) {
  const { findProductById, updateAvailability, checkDestinationAlive, logClick } = deps;

  return async function GET(request) {
    const disclosureHeaders = {
      "X-Affiliate-Disclosure": AFFILIATE_DISCLOSURE,
      "Cache-Control": "no-store",
    };

    // ── 1. Parse `id` parameter ──────────────────────────────────────────────
    const { searchParams } = new URL(request.url);
    const rawId = searchParams.get("id");

    if (!rawId || typeof rawId !== "string" || rawId.trim().length === 0) {
      return Response.json(
        { error: "A product id is required." },
        { status: 400, headers: disclosureHeaders },
      );
    }

    const productId = rawId.trim();

    // ── 2. Look up the product from MongoDB ──────────────────────────────────
    let product;
    try {
      product = await findProductById(productId);
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "";
      const isInvalidId =
        errorMessage.includes("ObjectId") ||
        errorMessage.includes("hex string") ||
        errorMessage.includes("24") ||
        errorMessage.includes("must be a string of 12 bytes");

      if (isInvalidId) {
        return Response.json(
          { error: "The provided product id is not valid." },
          { status: 400, headers: disclosureHeaders },
        );
      }

      console.error("[/api/out] Product lookup failed", {
        name: error instanceof Error ? error.name : "UnknownError",
      });

      return Response.json(
        { error: "The product catalog is temporarily unavailable." },
        { status: 503, headers: disclosureHeaders },
      );
    }

    if (!product) {
      return Response.json(
        { error: "Product not found." },
        { status: 404, headers: disclosureHeaders },
      );
    }

    // ── 3. Reject already out-of-stock products cleanly ──────────────────────
    if (product.availability === "out_of_stock") {
      return Response.json(
        { error: "This product is currently out of stock at the store." },
        { status: 410, headers: disclosureHeaders },
      );
    }

    // ── 4. Resolve and validate the destination URL ──────────────────────────
    const destination = product.purchaseUrl || product.productUrl;

    if (!destination || typeof destination !== "string" || !destination.trim()) {
      console.warn("[/api/out] Product has no purchase destination", { id: productId });
      await updateAvailability(product._id ?? productId, "unknown");
      return Response.json(
        { error: "This product has no available purchase link." },
        { status: 422, headers: disclosureHeaders },
      );
    }

    const allowedDomains = getAllowedOutboundDomains({ source: product.source });
    const isValid = isAllowedOutboundUrl(destination, allowedDomains);

    if (!isValid) {
      console.warn("[/api/out] Purchase URL failed domain allowlist check", {
        id: productId,
        source: product.source,
        allowed: allowedDomains,
        hostname: (() => { try { return new URL(destination).hostname; } catch { return "invalid"; } })(),
      });

      await updateAvailability(product._id ?? productId, "unknown");
      return Response.json(
        { error: "This product's purchase link is not available at this time." },
        { status: 422, headers: disclosureHeaders },
      );
    }

    // ── 5. Dead-link check for external products ─────────────────────────────
    if (product.source && product.source !== "seed") {
      const linkCheck = await checkDestinationAlive(destination);
      if (linkCheck && linkCheck.alive === false) {
        console.warn("[/api/out] Store returned dead link; marking out_of_stock", {
          id: productId,
          status: linkCheck.status,
        });
        await updateAvailability(product._id ?? productId, "out_of_stock");
        return Response.json(
          { error: "This product is no longer available at the store." },
          { status: 410, headers: disclosureHeaders },
        );
      }
    }

    // ── 6. Log click event (best-effort, non-blocking) ───────────────────────
    logClick(productId, {
      store: product.store || product.brand || null,
      source: product.source || null,
    });

    // ── 7. Redirect ──────────────────────────────────────────────────────────
    return Response.redirect(destination, 302);
  };
}

export const GET = createOutHandler({
  findProductById: (id) => Product.findById(id),
  updateAvailability: defaultUpdateAvailability,
  checkDestinationAlive: defaultCheckDestinationAlive,
  logClick: defaultLogClick,
});
