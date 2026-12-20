# Credential Security Audit

Audit date: 2026-12-20

## Files Inspected

- `.env.local`
- `.env.example`
- `.gitignore`
- Git-tracked environment files
- Git history for environment and credential patterns
- Server/client environment variable references in `src/`, `scripts/`, and `next.config.mjs`
- Vercel dashboard access: not available during this audit

## Secret-Handling Findings

- `.env.local` exists locally and contains populated configuration entries, but its values were not printed or copied into reports.
- `.env.local` is ignored by Git and is not tracked.
- `.gitignore` allows `.env.example` while ignoring `.env*` and explicitly ignoring `.env.local`.
- The only tracked environment file is `.env.example`.
- `.env.example` contains placeholders for OpenRouter, Pollinations, MongoDB, and Shopify values.
- OpenRouter, Pollinations, MongoDB, and Shopify credentials are referenced only by server-side code or scripts.
- No private credential variable was found under a `NEXT_PUBLIC_*` name.
- Public environment variables are limited to application URL, health URL, affiliate, and freshness configuration.
- Provider and session error handling includes secret redaction patterns.

## Credential Types Identified

- OpenRouter API key: private
- Pollinations API key: private
- MongoDB URI and credentials: private
- Shopify Storefront token: private
- Shopify domain/API version: potentially non-secret but server-side configuration

## Git Exposure Findings

- No secret-bearing environment file is currently tracked.
- Git history scans found environment variable names and provider references, but no verified real credential values in tracked source or committed `.env*` files.
- `.env.local` is currently ignored and should remain excluded from commits.

## Rotation Recommendations

Do not automatically rotate credentials. Confirmed or previously shared credentials should be rotated manually in each provider:

1. OpenRouter: revoke/replace `OPENROUTER_API_KEY` and update Vercel Production.
2. Pollinations: revoke/replace `POLLINATIONS_API_KEY` and update Vercel Production.
3. MongoDB: rotate the database user password or URI credentials and update Vercel Production.
4. Shopify: rotate the Storefront token if it was shared or exposed and update Vercel Production.

Rotation is necessary because `.env.local` contained real-looking populated values and production logs or screenshots could have exposed credentials in the past.

## Vercel Configuration Status

- Vercel dashboard access was not available to this audit.
- The production URL is documented, but configured variable names, scopes, and values could not be independently inspected.

Manual verification checklist:

- OpenVercel Project Settings > Environment Variables.
- Confirm `OPENROUTER_API_KEY`, `POLLINATIONS_API_KEY`, `MONGODB_URI`, and Shopify variables are set server-side.
- Confirm they are scoped to Production and, where appropriate, Preview/Development separately.
- Confirm no credential appears in a `NEXT_PUBLIC_*` variable.
- Confirm `NEXT_PUBLIC_APP_URL=https://capstone-flyrank-drab.vercel.app`.
- Redeploy after any credential rotation.

## Remaining Security Actions

- Rotate any credential actually shared outside the local machine.
- Inspect Vercel environment names and scopes manually.
- Audit Vercel deployment logs and provider dashboards for unexpected usage.
- Preserve `.env.local` as a local-only ignored file.
