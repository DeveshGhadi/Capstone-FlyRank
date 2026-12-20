# Production Smoke Test

## Production Target

- Production URL: https://capstone-flyrank-drab.vercel.app
- Verification date: 2026-12-20
- Browser: Playwright Chromium
- Desktop viewport: 1440 x 900
- Mobile-profile check: Playwright reported 488px inner viewport; document width 469px, with no horizontal overflow
- Testing mode: normal application workflows; no fake localStorage, embedding index, database migration, or destructive production action

## Workflow Results

| Workflow | Status | Evidence |
|---|---|---|
| Home loads | PASS | `/` returned AuraFit with Vibe Stylist and restored vibe state. |
| Vibe Stylist | PARTIAL | A normal prompt produced a provider follow-up question, but the prompt did not complete a new vibe during the restricted test. |
| Structured visual attributes | PASS | Aesthetic, mood, style, colors, garments, patterns, season, occasion, and silhouette rendered. |
| Concept generation | PARTIAL | Three existing concept cards were visible, but no new provider generation was repeated. |
| Concept images | PASS | Existing concept images loaded in the production page. |
| Individual concept regeneration | NOT RETESTED | Not retested to avoid repeated provider generation. |
| Product matching | PASS | “Find matching products” returned six curated attribute-matched products. |
| Attribute-match breakdown | PASS | Product cards showed Color, Pattern, Style, and Season match labels. |
| Attribute-only fallback | VERIFIED LOCALLY | Implementation/test coverage uses attribute-only fallback when embeddings are unavailable. |
| Explore category tiles | PASS | All six category tiles resolved to the expected Products category. |
| Products catalog | PASS | `/products?category=sweaters` loaded three sweater products. |
| Category filters | PASS | Sweaters category initialized and displayed as selected. |
| Clear filters | PASS | Clear filters returned `/products`. |
| Health | PASS | `/health` reported Healthy, production environment, Shopify source, catalog counts, and stale count. |
| History refresh | PARTIAL | `/history` loaded and showed “No generated vibes yet” in a fresh production browser profile. |
| History reopen | NOT VERIFIED | No new completed session was available to reopen. |
| Individual delete | NOT RETESTED | No test session was available and destructive testing was not performed. |
| Clear History | NOT RETESTED | No test session was available and destructive testing was not performed. |
| Desktop layout | PASS | Main route content and navigation were usable at 1440 x 900. |
| Mobile layout | PASS | Tested home layout had no document horizontal overflow at the available mobile profile. |

## Provider and State Observations

- Existing three concept images and visual attributes remained available in the browser session.
- A normal new chat prompt was accepted and produced a follow-up style-preference question.
- Provider generation was not repeated until every three-concept workflow was complete.
- Fresh production History showed no saved completed vibes, so save/reopen/delete/clear behavior remains only locally verified.
- No embedding index or database write was performed.

## Screenshots

- [Home](evidence/screenshots/production/home-mobile.png)
- [Explore](evidence/screenshots/production/explore-desktop.png)
- [Products category](evidence/screenshots/production/products-cozy-fall-desktop.png)
- [Products filters](evidence/screenshots/production/products-filter-desktop.png)
- [History](evidence/screenshots/production/history-after-match-desktop.png)
- [Health](evidence/screenshots/production/health-desktop.png)
- [Product matching](evidence/screenshots/production/home-product-match-desktop.png)

## Remaining Production Limitations

- Complete a new vibe and three concepts for a final production save/reopen test.
- Test individual delete and clear only with a session created during a controlled browser session.
- Independently verify Vercel secret configuration and credential rotation.
- Embedding persistence and real-data hybrid ranking remain unverified.
