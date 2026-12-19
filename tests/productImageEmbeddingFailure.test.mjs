import test, { afterEach, describe } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import {
  createProductImageEmbedding,
  getProductImageFailureStatus,
  isRetryableProductImageFailure,
  PRODUCT_IMAGE_EMBEDDING_DIMENSIONS,
  PRODUCT_IMAGE_EMBEDDING_MODEL,
} from "../src/lib/ai/productImageEmbedding.js";
import { isSourceAllowedForEmbedding } from "../src/lib/products/imageAllowlist.js";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

async function imageDataUrl() {
  const buffer = await sharp({
    create: { width: 2, height: 2, channels: 3, background: "red" },
  }).png().toBuffer();
  return `data:image/png;base64,${buffer.toString("base64")}`;
}

function embeddingResponse(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers });
}

describe("Product image embedding failure handling", () => {
  test("HTTP 503 keeps a valid image retryable and includes sanitized provider detail", async () => {
    const source = await imageDataUrl();
    globalThis.fetch = async () => embeddingResponse(503, {
      error: {
        code: 503,
        message: "Upstream unavailable; Bearer private-token",
        metadata: { provider_name: "Example Provider" },
      },
    });

    await assert.rejects(createProductImageEmbedding(source), (error) => {
      assert.equal(error.status, 503);
      assert.equal(error.stage, "provider");
      assert.equal(error.retryable, true);
      assert.equal(getProductImageFailureStatus(error), "retryable_error");
      assert.match(error.message, /Example Provider/);
      assert.match(error.message, /\[REDACTED\]/);
      assert.doesNotMatch(error.message, /private-token/);
      return true;
    });
  });

  test("HTTP 404 identifies a provider/model error without marking the image broken", async () => {
    const source = await imageDataUrl();
    globalThis.fetch = async () => embeddingResponse(404, {
      error: { code: 404, message: "Unknown model or no provider can serve the request" },
    });

    await assert.rejects(createProductImageEmbedding(source), (error) => {
      assert.equal(error.stage, "provider");
      assert.equal(error.retryable, false);
      assert.equal(getProductImageFailureStatus(error), "provider_error");
      assert.match(error.message, /Unknown model/);
      return true;
    });
  });

  test("provider timeout is retryable", async () => {
    const source = await imageDataUrl();
    globalThis.fetch = async () => {
      const error = new Error("timed out");
      error.name = "TimeoutError";
      throw error;
    };

    await assert.rejects(createProductImageEmbedding(source), (error) => {
      assert.equal(error.stage, "provider");
      assert.equal(error.retryable, true);
      assert.equal(getProductImageFailureStatus(error), "retryable_error");
      return true;
    });
  });

  test("invalid image URL is permanently broken before any provider request", async () => {
    let fetchCalled = false;
    globalThis.fetch = async () => {
      fetchCalled = true;
      throw new Error("Unexpected request");
    };

    await assert.rejects(createProductImageEmbedding("not-a-url"), (error) => {
      assert.equal(error.stage, "image");
      assert.equal(getProductImageFailureStatus(error), "broken");
      return true;
    });
    assert.equal(fetchCalled, false);
  });

  test("unsupported image sources remain excluded from third-party embedding", () => {
    assert.equal(isSourceAllowedForEmbedding("amazon-in"), false);
    assert.equal(isSourceAllowedForEmbedding("shopify"), true);
  });

  test("successful embedding request sends the supported image payload and expected dimensions", async () => {
    const source = await imageDataUrl();
    let requestBody;
    globalThis.fetch = async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return embeddingResponse(200, {
        data: [{ embedding: Array(PRODUCT_IMAGE_EMBEDDING_DIMENSIONS).fill(0.25) }],
      });
    };

    const result = await createProductImageEmbedding(source);
    assert.equal(requestBody.model, PRODUCT_IMAGE_EMBEDDING_MODEL);
    assert.equal(requestBody.encoding_format, "float");
    assert.match(requestBody.input[0].content[0].image_url.url, /^data:image\/jpeg;base64,/);
    assert.equal(result.embedding.length, 2048);
    assert.equal(result.embedding.length, PRODUCT_IMAGE_EMBEDDING_DIMENSIONS);
  });

  test("new and legacy provider failures are retry eligible while permanent statuses are excluded", () => {
    assert.equal(isRetryableProductImageFailure({ imageStatus: "retryable_error" }), true);
    assert.equal(isRetryableProductImageFailure({ imageStatus: "provider_error" }), true);
    assert.equal(isRetryableProductImageFailure({
      imageStatus: "broken",
      imageFailureReason: "OpenRouter embedding provider is temporarily unavailable (HTTP 503).",
    }), true);
    assert.equal(isRetryableProductImageFailure({
      imageStatus: "broken",
      imageFailureReason: "Product image URL did not return an image.",
    }), false);
    assert.equal(isRetryableProductImageFailure({ imageStatus: "unsupported_host" }), false);
    assert.equal(isRetryableProductImageFailure({ imageStatus: "terms_restricted" }), false);
  });
});