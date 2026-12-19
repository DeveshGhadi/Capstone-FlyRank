import { createHash } from "node:crypto";
import sharp from "sharp";
import { ProviderError } from "../products/errors.js";

export const PRODUCT_IMAGE_EMBEDDING_MODEL = process.env.OPENROUTER_EMBEDDING_MODEL;
export const PRODUCT_IMAGE_EMBEDDING_VERSION = "2";
export const PRODUCT_IMAGE_EMBEDDING_DIMENSIONS = Number(process.env.OPENROUTER_EMBEDDING_DIMENSIONS);

if (
  !PRODUCT_IMAGE_EMBEDDING_MODEL ||
  !process.env.OPENROUTER_EMBEDDING_DIMENSIONS ||
  !Number.isInteger(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS) ||
  PRODUCT_IMAGE_EMBEDDING_DIMENSIONS < 1
) {
  throw new Error("Embedding model configuration is invalid or incomplete.");
}

import { isAllowedImageHost } from "../products/imageAllowlist.js";

const OPENROUTER_EMBEDDINGS_ENDPOINT = "https://openrouter.ai/api/v1/embeddings";
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 16_000_000;
const NORMALIZED_IMAGE_SIZE = 1024;

function createEmbeddingError(message, { stage, status, retryable = false } = {}) {
  const error = new Error(message);
  error.stage = stage;
  error.status = status;
  error.retryable = retryable;
  return error;
}

export function getProductImageFailureStatus(error) {
  if (error?.stage === "image" && !error.retryable) return "broken";
  if (error?.stage === "provider" && !error.retryable) return "provider_error";
  return "retryable_error";
}

export function isRetryableProductImageFailure(product) {
  if (product?.imageStatus === "retryable_error" || product?.imageStatus === "provider_error") {
    return true;
  }

  if (product?.imageStatus !== "broken" || typeof product.imageFailureReason !== "string") {
    return false;
  }

  return /OpenRouter embedding (?:provider is temporarily unavailable|rate limit reached|request failed with HTTP (?:404|408|429|5\d\d))|OpenRouter returned (?:an invalid embedding response|an embedding with an unexpected shape)/i
    .test(product.imageFailureReason);
}

async function getSanitizedOpenRouterError(response) {
  let payload;
  try {
    payload = JSON.parse(await response.text());
  } catch {
    return `OpenRouter embedding request failed with HTTP ${response.status}.`;
  }

  const providerError = payload?.error;
  const safeDetails = {};
  if (typeof providerError?.code === "string" || typeof providerError?.code === "number") {
    safeDetails.code = providerError.code;
  }
  if (typeof providerError?.message === "string") {
    safeDetails.message = ProviderError.sanitize(providerError.message)
      .replace(/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi, "[IMAGE DATA REDACTED]");
  }
  const providerName = providerError?.metadata?.provider_name;
  if (typeof providerName === "string") safeDetails.provider = ProviderError.sanitize(providerName);

  const sanitizedDetails = JSON.stringify(safeDetails);
  const safeResponse = sanitizedDetails === "{}" ? "" : `: ${sanitizedDetails}`;
  return `OpenRouter embedding request failed with HTTP ${response.status}${safeResponse}`;
}

export function hasCurrentProductImageEmbedding(product) {
  return (
    product?.embeddingModel === PRODUCT_IMAGE_EMBEDDING_MODEL &&
    product.embeddingVersion === PRODUCT_IMAGE_EMBEDDING_VERSION &&
    product.embeddingDimensions === PRODUCT_IMAGE_EMBEDDING_DIMENSIONS &&
    product.embeddingSourceUrl === product.image &&
    /^[a-f0-9]{64}$/.test(product.embeddingSourceHash || "") &&
    product.embeddingIndexedAt instanceof Date &&
    Array.isArray(product.imageEmbedding) &&
    product.imageEmbedding.length === PRODUCT_IMAGE_EMBEDDING_DIMENSIONS &&
    product.imageEmbedding.every((value) => Number.isFinite(value))
  );
}

function validateProductImageUrl(imageUrl) {
  if (typeof imageUrl !== "string" || imageUrl.length > 2048) {
    throw createEmbeddingError("Product image URL is missing or invalid.", { stage: "image" });
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(imageUrl);
  } catch {
    throw createEmbeddingError("Product image URL is invalid.", { stage: "image" });
  }

  if (!isAllowedImageHost(imageUrl)) {
    throw createEmbeddingError("Product image URL must use an allowed public HTTPS host.", { stage: "image" });
  }

  return parsedUrl;
}

async function readLimitedResponse(response) {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_IMAGE_BYTES) {
    throw new Error("Product image exceeds the 8 MB download limit.");
  }

  if (!response.body) {
    throw new Error("Product image response had no body.");
  }

  const reader = response.body.getReader();
  const chunks = [];
  let totalBytes = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;

      totalBytes += value.byteLength;
      if (totalBytes > MAX_IMAGE_BYTES) {
        await reader.cancel();
        throw new Error("Product image exceeds the 8 MB download limit.");
      }

      chunks.push(Buffer.from(value));
    }
  } finally {
    reader.releaseLock();
  }

  if (totalBytes === 0) {
    throw new Error("Product image response was empty.");
  }

  return Buffer.concat(chunks, totalBytes);
}

function decodeImageDataUrl(imageDataUrl) {
  if (typeof imageDataUrl !== "string" || !imageDataUrl.startsWith("data:")) {
    return null;
  }

  const match = /^data:image\/(?:png|jpe?g|webp|gif|avif|svg\+xml);base64,([a-z0-9+/]+={0,2})$/i.exec(imageDataUrl);
  if (!match || match[1].length > Math.ceil(MAX_IMAGE_BYTES * 4 / 3)) {
    throw new Error("Concept image data URL is invalid or exceeds the 8 MB limit.");
  }

  const imageBuffer = Buffer.from(match[1], "base64");
  if (imageBuffer.length === 0 || imageBuffer.length > MAX_IMAGE_BYTES) {
    throw new Error("Concept image data URL is empty or exceeds the 8 MB limit.");
  }

  return imageBuffer;
}

async function loadProductImage(imageSource) {
  const dataUrlBuffer = decodeImageDataUrl(imageSource);
  if (dataUrlBuffer) return dataUrlBuffer;

  const parsedUrl = validateProductImageUrl(imageSource);
  let response;
  try {
    response = await fetch(parsedUrl, {
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw createEmbeddingError("Product image download failed due to a network error or timeout.", {
      stage: "image",
      retryable: true,
    });
  }

  if (response.status >= 300 && response.status < 400) {
    throw createEmbeddingError("Product image redirects are not supported.", { stage: "image" });
  }
  if (!response.ok) {
    const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
    throw createEmbeddingError(`Product image download failed with HTTP ${response.status}.`, {
      stage: "image",
      status: response.status,
      retryable,
    });
  }

  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!contentType?.startsWith("image/")) {
    throw createEmbeddingError("Product image URL did not return an image.", { stage: "image" });
  }

  return readLimitedResponse(response);
}

export async function normalizeProductImage(imageSource) {
  const sourceBuffer = await loadProductImage(imageSource);
  let normalizedBuffer;
  try {
    normalizedBuffer = await sharp(sourceBuffer, {
      limitInputPixels: MAX_IMAGE_PIXELS,
    })
      .rotate()
      .resize({
        width: NORMALIZED_IMAGE_SIZE,
        height: NORMALIZED_IMAGE_SIZE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer();
  } catch {
    throw createEmbeddingError("Product image could not be decoded or normalized.", {
      stage: "image",
    });
  }

  return {
    buffer: normalizedBuffer,
    sourceHash: createHash("sha256").update(normalizedBuffer).digest("hex"),
  };
}

export async function createProductImageEmbedding(imageUrl) {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY is not configured.");
  }

  const { buffer, sourceHash } = await normalizeProductImage(imageUrl);
  const imageDataUrl = `data:image/jpeg;base64,${buffer.toString("base64")}`;
  let response;
  try {
    response = await fetch(OPENROUTER_EMBEDDINGS_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: PRODUCT_IMAGE_EMBEDDING_MODEL,
        encoding_format: "float",
        input: [{
          content: [{
            type: "image_url",
            image_url: { url: imageDataUrl },
          }],
        }],
      }),
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    throw createEmbeddingError("OpenRouter embedding request timed out or failed at the network layer.", {
      stage: "provider",
      retryable: true,
    });
  }

  if (!response.ok) {
    const safeMessage = await getSanitizedOpenRouterError(response);
    const retryable = response.status === 408 || response.status === 429 || response.status >= 500;
    const providerError = createEmbeddingError(safeMessage, {
      stage: "provider",
      status: response.status,
      retryable,
    });
    if (response.status === 429) providerError.retryAfter = response.headers.get("retry-after");
    throw providerError;
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw createEmbeddingError("OpenRouter returned an invalid embedding response.", {
      stage: "provider",
    });
  }

  const embedding = payload?.data?.[0]?.embedding;
  if (
    !Array.isArray(embedding) ||
    embedding.length === 0 ||
    embedding.length !== PRODUCT_IMAGE_EMBEDDING_DIMENSIONS ||
    !embedding.every((value) => typeof value === "number" && Number.isFinite(value))
  ) {
    throw createEmbeddingError("OpenRouter returned an embedding with an unexpected shape.", {
      stage: "provider",
    });
  }

  return { embedding, sourceHash };
}

/**
 * Retrieves the current OpenRouter API key quota and daily request counts.
 *
 * @param {string} [apiKey]
 * @returns {Promise<{ isFreeTier: boolean, dailyRequests: { used: number, limit: number, remaining: number } | null, usage: number | null, label: string | null } | null>}
 */
export async function fetchOpenRouterQuota(apiKey = process.env.OPENROUTER_API_KEY) {
  if (!apiKey) return null;
  try {
    const res = await fetch("https://openrouter.ai/api/v1/auth/key", {
      headers: { Authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(10_000),
    });
    if (!res.ok) return null;
    const body = await res.json();
    const data = body?.data;
    if (!data) return null;
    return {
      isFreeTier: Boolean(data.is_free_tier),
      dailyRequests: data.free_model_daily_requests || null,
      usage: data.usage ?? null,
      label: data.label ?? null,
    };
  } catch {
    return null;
  }
}