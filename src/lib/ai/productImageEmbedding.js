import { createHash } from "node:crypto";
import sharp from "sharp";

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
    throw new Error("Product image URL is missing or invalid.");
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(imageUrl);
  } catch {
    throw new Error("Product image URL is invalid.");
  }

  if (!isAllowedImageHost(imageUrl)) {
    throw new Error("Product image URL must use an allowed public HTTPS host.");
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
  const response = await fetch(parsedUrl, {
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
  });

  if (response.status >= 300 && response.status < 400) {
    throw new Error("Product image redirects are not supported.");
  }
  if (!response.ok) {
    throw new Error(`Product image download failed with HTTP ${response.status}.`);
  }

  const contentType = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (!contentType?.startsWith("image/")) {
    throw new Error("Product image URL did not return an image.");
  }

  return readLimitedResponse(response);
}

export async function normalizeProductImage(imageSource) {
  const sourceBuffer = await loadProductImage(imageSource);
  const normalizedBuffer = await sharp(sourceBuffer, {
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
  const response = await fetch(OPENROUTER_EMBEDDINGS_ENDPOINT, {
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

  if (!response.ok) {
    if (response.status === 429) {
      const rateLimitError = new Error("OpenRouter embedding rate limit reached (HTTP 429).");
      rateLimitError.status = 429;
      rateLimitError.retryAfter = response.headers.get("retry-after");
      throw rateLimitError;
    }
    if (response.status >= 500) {
      const providerError = new Error(`OpenRouter embedding provider is temporarily unavailable (HTTP ${response.status}).`);
      providerError.status = response.status;
      throw providerError;
    }
    throw new Error(`OpenRouter embedding request failed with HTTP ${response.status}.`);
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error("OpenRouter returned an invalid embedding response.");
  }

  const embedding = payload?.data?.[0]?.embedding;
  if (
    !Array.isArray(embedding) ||
    embedding.length === 0 ||
    embedding.length !== PRODUCT_IMAGE_EMBEDDING_DIMENSIONS ||
    !embedding.every((value) => typeof value === "number" && Number.isFinite(value))
  ) {
    throw new Error("OpenRouter returned an embedding with an unexpected shape.");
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