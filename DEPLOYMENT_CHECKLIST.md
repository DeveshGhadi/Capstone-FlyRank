# AuraFit Deployment Checklist

## Deployment Target

- Production URL: https://capstone-flyrank-drab.vercel.app
- Source: GitHub `main` branch
- Framework: Next.js 16 / React 19
- Last local production build: 2026-12-20, passed

## Pre-Deployment

- [ ] Rotate all exposed API keys and database credentials before deployment.
- [ ] Replace local `.env.local` values with Vercel environment variables.
- [ ] Set `OPENROUTER_API_KEY` in Vercel only.
- [ ] Set `POLLINATIONS_API_KEY` in Vercel only.
- [ ] Set `MONGODB_URI` in Vercel only.
- [ ] Set `SHOPIFY_STOREFRONT_TOKEN` in Vercel only if Shopify sync is enabled.
- [ ] Set `OPENROUTER_EMBEDDING_MODEL=nvidia/nemotron-3.5-embed-1b:free`.
- [ ] Set `OPENROUTER_EMBEDDING_DIMENSIONS=2048`.
- [ ] Set `PRODUCT_SOURCE` to the intended provider.
- [ ] Set `NEXT_PUBLIC_APP_URL` to the production URL.
- [ ] Confirm no secrets appear in `NEXT_PUBLIC_*` variables.
- [ ] Run `npm run lint`.
- [ ] Run `npm test` and record pass/fail totals.
- [ ] Run `npm run build`.
- [ ] Run `npm run audit:accessibility` and `npm run audit:lighthouse` when the app is available locally or in preview.

## Deploy

- [ ] Commit and push the reviewed source changes to `main`.
- [ ] Confirm Vercel starts the correct GitHub commit.
- [ ] Confirm Vercel environment variables are scoped to Production.
- [ ] Confirm the deployment completes successfully.
- [ ] Open the production URL and verify `/`, `/explore`, `/products`, `/history`, and `/health`.
- [ ] Verify AI chat and vibe preparation with a controlled manual request.
- [ ] Verify concept generation with a controlled manual request.
- [ ] Verify product catalog loading and filtering.
- [ ] Verify History save, refresh, reopen, delete, and clear behavior.
- [ ] Verify mobile and desktop layouts.

## Post-Deployment Verification

- [ ] Confirm `/health` responds without leaking secrets.
- [ ] Confirm Vercel logs show no startup or missing-environment-variable errors.
- [ ] Confirm MongoDB can be reached from the deployed server.
- [ ] Confirm provider failure states remain attribute-only and user-visible.
- [ ] Confirm no 2048-dimension real embedding is claimed until persistence is verified.

## Rollback

- Open the Vercel deployment list.
- Select the last known-good production deployment.
- Promote it to Production.
- Confirm the production URL and `/health`.
- If the rollback is code-only, revert the Git commit and redeploy.
- If an environment variable caused the failure, restore the previous Vercel value and redeploy.

## Sign-Off

- Deployer:
- Date: 2026-12-20
- Commit SHA: 5155d2d (capstone submission commit)
- Previous known-good deployment: Not recorded in repository; Vercel dashboard access unavailable
- Rollback confirmed: No; rollback procedure is documented but no rollback target was validated
- Production smoke test: `docs/capstone-submission/production-smoke-test.md`
- Credential audit: `docs/capstone-submission/credential-security-audit.md`
- Embedding limitation: `docs/capstone-submission/embedding-status.md`
- Final readiness: `docs/capstone-submission/FINAL-READINESS-REPORT.md`
