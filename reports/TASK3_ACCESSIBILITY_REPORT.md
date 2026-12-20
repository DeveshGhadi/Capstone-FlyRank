# Task 3 Accessibility and Lighthouse Evidence

Audit date: 2026-12-19

## Environment

- App: `http://localhost:3000/`
- Routes: `/`, `/explore`, `/products`, `/history`
- Viewport: axe mobile 390 x 844
- Reproducible axe command: `npm run audit:accessibility`
- Reproducible Lighthouse command: `npm run audit:lighthouse`

## Lighthouse Before and After

| Route    | Metric         | Before | After |
| -------- | -------------- | -----: | ----: |
| Home     | Performance    |     78 |    93 |
| Home     | Accessibility  |     94 |   100 |
| Home     | Best Practices |    100 |   100 |
| Home     | SEO            |    100 |   100 |
| Explore  | Performance    |     97 |    92 |
| Explore  | Accessibility  |     93 |   100 |
| Explore  | Best Practices |    100 |   100 |
| Explore  | SEO            |    100 |   100 |
| Products | Performance    |     72 |    78 |
| Products | Accessibility  |     94 |   100 |
| Products | Best Practices |    100 |   100 |
| Products | SEO            |    100 |   100 |
| History  | Performance    |     97 |    95 |
| History  | Accessibility  |     93 |   100 |
| History  | Best Practices |    100 |   100 |
| History  | SEO            |    100 |   100 |

## Axe Before and After

Before fixes:

- Home: critical `label` violation from the unlabeled disabled Nice Mode checkbox.
- Explore: serious `label-content-name-mismatch` violations on six category links, plus the shared `label` checkbox violation.
- Products: shared `label` checkbox violation.
- History: shared `label` checkbox violation.

After fixes:

- Home: 0 violations.
- Explore: 0 violations.
- Products: 0 violations.
- History: 0 violations.

## Fixes

1. Added `aria-label="Nice Mode disabled"` to both desktop and mobile Nice Mode checkboxes in `src/app/components/Navbar.jsx`.
2. Removed the mismatched Explore link `aria-label` values in `src/app/explore/page.jsx`, preserving visible text in the accessible name.

## Measurable Improvement

The shared fix raised all four route Lighthouse accessibility scores from 93-94 to 100, and the mobile axe WCAG scan changed from multiple violations to zero violations across all four routes.

## Raw Reports

- Lighthouse: `reports/lighthouse/`
- Axe: `reports/axe/baseline-mobile.json`
