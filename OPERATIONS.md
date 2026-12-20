# AuraFit Operations Guide

## Deployment and Verification

Production URL:

- https://capstone-flyrank-drab.vercel.app

Verified 2026-12-20:

- `npm run build` completed successfully.
- Routes `/`, `/explore`, `/products`, `/history`, and `/health` compiled.
- Full test suite result: 126 passed, 0 failed.
- Component-facing coverage: 92.24% lines.
- Overall project coverage: 84.49% lines.
- Mobile axe scan: zero violations across `/`, `/explore`, `/products`, and `/history` after the Task 3 fixes.

The live deployment URL was already separate from local verification. No live embedding indexing was performed for this documentation.

## Environment Variables

Server-only variables:

- `OPENROUTER_API_KEY`: OpenRouter credentials for chat and image embedding routes.
- `POLLINATIONS_API_KEY`: image concept generation credential.
- `MONGODB_URI`: MongoDB connection string.
- `SHOPIFY_STORE_DOMAIN`: Shopify storefront domain.
- `SHOPIFY_STOREFRONT_TOKEN`: Shopify Storefront API credential.
- `SHOPIFY_STOREFRONT_API_VERSION`: Shopify API version.
- `OPENROUTER_EMBEDDING_MODEL`: model identifier.
- `OPENROUTER_EMBEDDING_DIMENSIONS`: expected embedding dimensions.
- `OPENROUTER_EMBEDDING_DELAY_MS`: indexing throttle delay.
- `PRODUCT_SOURCE`, `FEED_DATA_PATH`, catalog sync limits, and stale thresholds.

Public variables:

- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_HEALTH_API_URL`
- `NEXT_PUBLIC_AFFILIATE_ACTIVE`
- `NEXT_PUBLIC_PRICE_FRESHNESS_DAYS`

Do not use `NEXT_PUBLIC_*` for API keys, database credentials, Shopify tokens, or private provider values.

## Secret Handling

- `.env.local` must remain untracked and must not be pasted into issues, README files, screenshots, or chat.
- Configure production secrets in Vercel Project Settings under Environment Variables.
- Use separate Development, Preview, and Production values where possible.
- Rotate credentials after a value has been exposed.
- Before every commit, check the diff for credential-like strings and `.env.local` additions.
- Recommended providers: OpenRouter, Pollinations, MongoDB, and Shopify.

## Monitoring and Error Handling

Available application safeguards:

- `/health` reports service status, environment, product source, catalog counts, latest sync, and stale product count.
- Provider adapters sanitize secrets and support structured provider errors.
- The matching API falls back to attribute-only scoring when concept or product embeddings are unavailable.
- Product and history localStorage failures are caught rather than blocking the UI.
- Catalog and provider routes return explicit 4xx/5xx-style JSON errors where applicable.

Recommended production monitoring:

- Enable Vercel deployment, runtime, and function log monitoring.
- Monitor `/health` with an external uptime check.
- Add alerts for sustained 5xx responses or degraded provider calls.
- Monitor MongoDB connection failures and stale catalog counts.
- Review failed OpenRouter calls and 429/503/404 status patterns.
- Do not run live embedding indexing on a schedule until provider screening recovery is confirmed.

## Backup and Recovery

Product catalog backup:

- Use MongoDB backups or export snapshots before catalog sync, schema, or data migrations.
- Sync scripts are idempotent and should use a dry run before live writes.
- Do not delete seed products or external catalog records during recovery.

Browser history:

- Vibe History is stored in browser `localStorage` under `aurafit-vibe-history`.
- The active vibe session remains stored under `aurafit-vibe-session`.
- Clearing browser storage removes history; do not treat localStorage as a server backup.

Rollback:

1. Promote the last known-good Vercel deployment.
2. Verify the production URL and `/health`.
3. Restore the previous environment values if configuration caused the failure.
4. If code caused the failure, revert the Git commit and redeploy.
5. Do not reset MongoDB or delete product records as a routine rollback.

## Current Embedding Limitation

Configured model:

- `nvidia/nemotron-3.5-embed-1b:free`
- Expected dimensions: 2048
- Version: 2

Verification status:

- Controlled 2026-12-19 live test returned HTTP 503: content safety screening temporarily unavailable.
- Image download and normalization completed before the provider request.
- No embedding was generated and no MongoDB embedding metadata was persisted.
- Public status indicators showed embeddings operational, but did not separately confirm recovery of content-safety screening.
- Real-data hybrid ranking is **not verified** until a valid 2048-dimensional vector is persisted for a real product and read back.
- Attribute-only matching remains the verified fallback.

Do not run batch indexing or repeated live embedding requests until a future controlled test is approved.

## 2026-12-20 Capstone Sign-Off Record

- Production URL smoke-tested: https://capstone-flyrank-drab.vercel.app
- Existing concept cards, structured attributes, product matching, Explore, Products, and `/health` passed production checks.
- Fresh production History loaded but no completed test session was available; full save/reopen/delete/clear remains partial verification.
- Credential values were not printed or committed; manual Vercel configuration and rotation remain required.
- Full local validation remains 126 tests passed, lint passed, build passed, and component/overall coverage documented in `reports/`.
- See `docs/capstone-submission/FINAL-READINESS-REPORT.md` for the complete status.
