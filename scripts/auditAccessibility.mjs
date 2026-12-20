import fs from "node:fs";
import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const routes = ["", "explore", "products", "history"];
const browser = await chromium.launch({ headless: true });
const report = {};

fs.mkdirSync("reports/axe", { recursive: true });

for (const route of routes) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`http://localhost:3000/${route}`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.waitForTimeout(1500);
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();

  const key = route || "home";
  report[key] = result.violations.map((violation) => ({
    id: violation.id,
    impact: violation.impact,
    help: violation.help,
    nodes: violation.nodes.slice(0, 10).map((node) => ({
      html: node.html,
      target: node.target,
      summary: node.failureSummary,
    })),
  }));

  await page.close();
}

await browser.close();
fs.writeFileSync("reports/axe/baseline-mobile.json", JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
