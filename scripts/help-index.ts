// Builds site/help/index.json from the markdown guides and checks coverage.
// Run: node scripts/help-index.ts
// Fails if a guide references a missing screenshot, or if any main tab has no guide or no tour stop.
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const dir = join(root, "site/help");
const problems: string[] = [];

function meta(raw: string): Record<string, string> {
  const m = raw.match(/^---\n([\s\S]*?)\n---/);
  const out: Record<string, string> = {};
  if (!m) return out;
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

const guides = readdirSync(dir)
  .filter((f) => f.endsWith(".md"))
  .map((f) => {
    const raw = readFileSync(join(dir, f), "utf8");
    const m = meta(raw);
    const slug = f.replace(/\.md$/, "");
    if (!m.title || !m.summary) problems.push(`${f}: needs title and summary in the front matter`);
    const body = raw.replace(/^---[\s\S]*?---\s*/, "");
    const images = [...body.matchAll(/^!\[[^\]]*\]\(\/help-img\/([^)]+)\)\s*$/gm)].map((x) => x[1]);
    for (const img of images) if (!existsSync(join(root, "public/help-img", img))) problems.push(`${f}: missing screenshot ${img}`);
    const headings = [...body.matchAll(/^#{2,3}\s+(.*)$/gm)].map((x) => x[1]);
    return { slug, title: m.title || slug, summary: m.summary || "", tab: m.tab || "", order: Number(m.order) || 99, headings, images };
  });

const app = readFileSync(join(root, "src/App.jsx"), "utf8");
const tour = readFileSync(join(root, "src/lib/onboarding.ts"), "utf8");
const tabKeys = [...app.matchAll(/^\s+\["([a-z]+)", "[A-Za-z ]+", [A-Za-z]+\],?$/gm)].map((x) => x[1]);
for (const k of new Set(tabKeys)) {
  if (!guides.some((g) => g.tab === k)) problems.push(`tab "${k}" has no guide (add site/help/${k}.md with tab: ${k})`);
  if (!tour.includes(`"tab-${k}"`)) problems.push(`tab "${k}" has no tour stop in TOUR_STEPS`);
}

guides.sort((a, b) => a.order - b.order);
writeFileSync(join(dir, "index.json"), JSON.stringify({ guides }, null, 2) + "\n");
console.log(`Indexed ${guides.length} guides, ${guides.reduce((n, g) => n + g.images.length, 0)} screenshots.`);
if (problems.length) {
  console.error("\nHelp check failed:\n- " + problems.join("\n- "));
  process.exit(1);
}
