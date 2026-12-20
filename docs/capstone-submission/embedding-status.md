# Image Embedding Status

## Implementation Status

- Structured visual-attribute matching is operational and is used by the live product matching workflow.
- Hybrid ranking is implemented in `src/lib/ai/hybridRanking.js`.
- The ranking weights remain attribute 60% and embedding similarity 40%.
- Embedding similarity is added only when valid product embeddings are available.
- Per-product attribute-only fallback remains the working behavior for missing or invalid embeddings.
- The configured embedding model is `nvidia/nemotron-3.5-embed-1b:free` with an expected dimension of 2048.

## Current Product Data Status

- No valid current product embeddings are persisted according to the latest MongoDB verification.
- Previous embedding provider failures prevented successful catalog indexing.
- The latest controlled provider failure was HTTP 503 from OpenRouter content-safety screening while the request was otherwise processed.
- The indexer now distinguishes retryable provider failures from permanent image/configuration failures.
- No batch embedding indexing or provider-intensive live request was run for this sign-off.

## Verified and Unverified

Verified:

- Structured visual attributes are extracted and displayed.
- Hybrid ranking code preserves 60/40 weights.
- Invalid or missing embeddings trigger attribute-only scoring.
- Attribute-only product matching returns results in production.
- Automated tests cover ranking and fallback behavior.

Unverified:

- Real 2048-dimensional vectors persisted to MongoDB.
- MongoDB read-back of current product embeddings.
- Real-data 60/40 ranking with valid embeddings.
- Recovery of the OpenRouter content-safety screening provider state.

## Working Fallback

AuraFit continues to work with attribute-only matching. Product match results are based on visual attributes, styles, colors, patterns, season, and occasion without embedding similarity until valid current embeddings are present.

## Remaining Action

Approve a future controlled live test for one product. Verify all of the following before claiming real-data hybrid ranking:

1. A valid 2048-dimensional vector is generated.
2. Product metadata records model, dimensions, model version, and source hash.
3. The vector is persisted to MongoDB.
4. The vector is read back successfully.
5. Real-data matching exercises the 60/40 hybrid path.

Do not run batch indexing until provider recovery and controlled single-product verification are complete.
