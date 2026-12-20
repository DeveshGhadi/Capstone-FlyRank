# Frontend Architecture Overview

This app is a small, route-based fashion discovery frontend centered on a persistent top navigation and a single main interactive home experience. The visible UI is intentionally simple: a brand-led navigation shell, a vibe-generation chat screen, and a handful of informational routes for exploration, products, history, and health status.

## Navigation

- Global layout
  - Sticky top navigation bar sits above every page.
  - Brand label: AuraFit, aligned left.
  - Desktop navigation order:
    - Home
    - Explore
    - Products
    - History
    - Health
  - Mobile navigation uses the same order, represented by icons instead of text.
  - Right side includes a disabled “Nice Mode” toggle on desktop and mobile.
  - No sidebar, footer, or secondary persistent nav is present.

- Route mapping
  - / -> Home
  - /explore -> Explore Vibes
  - /products -> Products
  - /history -> Your Vibes
  - /health -> AuraFit Health
  - /generate -> Redirects to /

- Screen-to-screen flow
  - The main movement between pages is via the top navigation links.
  - On the home screen, users can type a prompt or tap suggested vibe starters without leaving the page.
  - The /generate route does not render a separate interface; it immediately redirects to home.
  - The rest of the routes are standalone screens; there are no nested nav sections, modal-driven screens, or route transitions inside them.

## /

- Name: Home
- Path: /
- Purpose: Home landing screen for the AuraFit vibe styling experience.
- Page structure:
  - Top-level container
    - Brand label: AuraFit
    - Hero heading: “Wear your vibe.”
    - Supporting text: “Turn a mood, aesthetic, or feeling into visual inspiration.”
  - Main content panel: Chat interface
    - Conversation area with empty-state welcome messaging
    - Suggestion chips such as “Cozy fall weekend”, “Dark academia”, “Minimal summer”, “Y2K streetwear”, and similar options
    - Message list area for user and assistant conversation
    - Input area with textarea and send/stop action
    - Status row with “Prepare vibe” action
    - Structured result panel: “Vibe Ready” summary
    - Visual attributes panel: “Visual Attributes”
    - Visual concepts section: “Three visual directions”
    - Concept cards with image placeholders/loading states and regenerate buttons
- Screen flow:
  - Users can start on the same page by entering text or selecting a prompt chip.
  - After the vibe is prepared, the summary and attribute panels appear on the same screen.
  - The user can then generate visual concepts without navigation away from the home route.

## /explore

- Name: Explore Vibes
- Path: /explore
- Purpose: Browse popular aesthetic categories and trend-inspired vibe collections.
- Page structure:
  - Page container
    - Heading: “Explore Vibes”
    - Subtitle: “Discover popular aesthetic categories and community trends.”
    - Category grid
      - Cozy Fall
      - Dark Academia
      - Y2K
      - Minimal Streetwear
      - Coastal Summer
      - Old Money
      - Each category appears as a large card with a label and an “Explore Collection →” cue
- Screen flow:
  - This page is a static list view; there are no nested detail routes or additional navigation actions visible in the code.

## /products

- Name: Products
- Path: /products
- Purpose: Display a simple product catalog mockup for fashion items within the vibe ecosystem.
- Page structure:
  - Page header row
    - Heading: “Products”
    - Disabled filter button: “[ Filter ]”
  - Product grid
    - Card 1: Sweater, ₹1,499
    - Card 2: Jacket, ₹2,499
    - Each card includes a placeholder image tile, product name, and price
- Screen flow:
  - The page is a catalog-only view with no visible product detail route, cart flow, or functional filter behavior in the code.

## /history

- Name: Your Vibes
- Path: /history
- Purpose: Placeholder area for previously generated vibe concepts.
- Page structure:
  - Centered page container
    - Heading: “Your Vibes”
    - Subtitle: “No generated vibes yet.”
    - Empty-state panel with dashed border and text: “Your generated AuraFit concepts will appear here.”
- Screen flow:
  - There are no links or interactive actions on this page; it is an empty-state screen that indicates no generated items are present.

## /health

- Name: AuraFit Health
- Path: /health
- Purpose: Display a lightweight system status page with operational metadata.
- Page structure:
  - Centered status card
    - Title: “AuraFit Health”
    - Status row with green indicator and label: “Status: Healthy”
    - Service line: “Service: AuraFit”
    - Environment line: “Environment: …”
    - Timestamp line with a generated time value
  - The page is presented as a compact monospaced status panel
- Screen flow:
  - This is an informational page only; there are no navigation links or actions beyond the standard top nav.

## /generate

- Name: Generate
- Path: /generate
- Purpose: Unknown from the visible UI; the route immediately redirects away from the page.
- Page structure:
  - No visible screen structure is rendered.
  - The route behavior is a direct redirect to the home route.
- Screen flow:
  - Users arriving at /generate are sent to / immediately; no content or interaction is exposed on that route.

## External Catalog Sync

The catalog sync script is idempotent (upserts by `(source, externalId)`) and safe to run manually or on a schedule:

```bash
# Preview changes without writing to MongoDB
npm run sync:products -- --dry-run

# Sync using the configured PRODUCT_SOURCE (e.g. shopify, feed, mock)
npm run sync:products

# Sync a specific source or limit per run
npm run sync:products -- --source shopify --limit 20
```

- **Staleness policy**: External products older than `CATALOG_STALE_DAYS` (default `7` days) are automatically excluded from `/api/match-products` and `/products`, and counted on `/health`.
- **Embeddings**: After syncing new products, run `npm run index:product-embeddings -- --dry-run` to preview pending image embeddings before indexing.

## Operations Documentation

- Deployment checklist: [DEPLOYMENT_CHECKLIST.md](DEPLOYMENT_CHECKLIST.md)
- Environment, secrets, monitoring, rollback, backup, and embedding status: [OPERATIONS.md](OPERATIONS.md)
- Live production URL: https://capstone-flyrank-drab.vercel.app

## Task 5 Verified Build State

- `npm run build` completed successfully on 2026-12-20.
- The production route set compiled, including `/`, `/explore`, `/products`, `/history`, and `/health`.
- The 2026-12-19 controlled embedding test received HTTP 503 with content-safety screening unavailable and persisted no embedding.
- Real-data hybrid ranking is **not verified**; the app retains attribute-only fallback.
