import fs from "node:fs";
import { execFileSync } from "node:child_process";

const routes = ["", "explore", "products", "history"];
fs.mkdirSync("reports/lighthouse", { recursive: true });

const executable = process.platform === "win32" ? "npx.cmd" : "npx";
const summary = {};

for (const route of routes) {
  const key = route || "home";
  const output = `reports/lighthouse/${key}-audit`;
  execFileSync(executable, [
    "lighthouse",
    `http://localhost:3000/${route}`,
    "--output=json",
    "--output=html",
    `--output-path=${output}`,
    "--chrome-flags=--headless --no-sandbox",
  ], { stdio: "inherit" });

  const report = JSON.parse(fs.readFileSync(`${output}.report.json`, "utf8"));
  summary[key] = {
    performance: Math.round(report.categories.performance.score * 100),
    accessibility: Math.round(report.categories.accessibility.score * 100),
    bestPractices: Math.round(report.categories["best-practices"].score * 100),
    seo: Math.round(report.categories.seo.score * 100),
  };
}

fs.writeFileSync("reports/lighthouse/summary.json", JSON.stringify(summary, null, 2));
console.log(JSON.stringify(summary, null, 2));
