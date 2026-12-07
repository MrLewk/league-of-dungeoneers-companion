// Captures phone screenshots (and a few desktop ones) for the help guides.
// Run: npm run help:shots   (dev server must be running on port 5173)
// Set CHROME_PATH if Playwright's own browser isn't installed.
// Only new or visibly changed screens are written, so unchanged images don't churn in git.
import { chromium } from "playwright-core";
import sharp from "sharp";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = new URL("../../", import.meta.url).pathname;
const OUT = join(ROOT, "public/help-img");
const URL_BASE = process.env.HELP_URL || "http://127.0.0.1:5173/";
const VERSION = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version;
const FORCE = process.argv.includes("--force");
mkdirSync(OUT, { recursive: true });

// Every step that shows a screen in a guide has an entry here. `name` is the file name (no extension).
// Names containing "desktop" are captured at desktop size; everything else is a phone shot.
const click = (sel) => async (page) => {
  await page.evaluate((s) => {
    const el = [...document.querySelectorAll(s)].find((e) => e.getBoundingClientRect().width > 0);
    el?.click();
  }, sel);
  await page.waitForTimeout(350);
};
const clickText = (text) => async (page) => {
  await page.evaluate((t) => {
    const el = [...document.querySelectorAll("button")].find((b) => b.getBoundingClientRect().width > 0 && b.textContent.trim().startsWith(t));
    el?.click();
  }, text);
  await page.waitForTimeout(400);
};
const scrollTo = (text) => async (page) => {
  await page.evaluate((t) => {
    const el = [...document.querySelectorAll("div,h2,h3,span")].find((e) => e.children.length < 3 && e.textContent.trim().startsWith(t) && e.getBoundingClientRect().width > 0);
    el?.scrollIntoView({ block: "start" });
  }, text);
  await page.waitForTimeout(300);
};
const tab = (key) => async (page) => {
  await click(`[data-tour="tab-${key}"]`)(page);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(250);
};
const seq = (...fns) => async (page) => { for (const f of fns) await f(page); };

export const SHOTS = [
  { name: "tour-step", steps: seq(tab("reference"), clickText("Take the tour"), clickText("Next"), clickText("Next")) },
  { name: "party-overview", steps: tab("party") },
  { name: "party-optional-rules", steps: seq(tab("party"), scrollTo("Optional Rules")) },
  { name: "party-session-log", steps: seq(tab("party"), scrollTo("Session Log")) },
  { name: "turn-start-of-turn", steps: tab("turn") },
  { name: "turn-short-rest", steps: seq(tab("turn"), scrollTo("Short Rest")) },
  { name: "heroes-overview", steps: tab("heroes") },
  { name: "combat-overview", steps: tab("combat") },
  { name: "combat-resolve-hit", steps: seq(tab("combat"), scrollTo("Resolve a Hit")) },
  { name: "bestiary-overview", steps: tab("bestiary") },
  { name: "actions-overview", steps: tab("actions") },
  { name: "actions-door-chest", steps: seq(tab("actions"), scrollTo("Door / Chest Opener")) },
  { name: "alchemy-overview", steps: tab("alchemy") },
  { name: "alchemy-potion-guide", steps: seq(tab("alchemy"), scrollTo("Potion Guide")) },
  { name: "dice-overview", steps: tab("dice") },
  { name: "reference-tables", steps: seq(tab("reference"), scrollTo("Species & Classes")) },
  { name: "reference-help", steps: seq(tab("reference"), scrollTo("Help & FAQ")) },
  { name: "travel-overview", steps: tab("travel") },
  { name: "travel-camp", steps: seq(tab("travel"), scrollTo("Make Camp")) },
  { name: "settlement-overview", steps: tab("settlement") },
  { name: "settlement-buy-gear", steps: seq(tab("settlement"), scrollTo("Buy Gear")) },
  { name: "guilds-overview", steps: tab("guilds") },
  { name: "quest-overview", steps: tab("quest") },
  { name: "compendium-overview", steps: tab("compendium") },
  { name: "lore-overview", steps: tab("lore") },
  { name: "expansions-overview", steps: tab("expansions") },
  { name: "campaigns-overview", steps: tab("campaigns") },
  { name: "campaigns-backup", steps: seq(tab("campaigns"), scrollTo("Backup & Restore")) },
  { name: "tour-offer", pre: async (page) => { await page.evaluate(() => localStorage.removeItem("lod-tour-seen")); await page.reload(); await page.waitForTimeout(2500); }, steps: tab("party"), post: (page) => page.evaluate(() => localStorage.setItem("lod-tour-seen", "1")) },
  { name: "whatsnew-chip", steps: tab("party") },
  { name: "whatsnew-popup", pre: async (page) => { await page.evaluate(() => localStorage.setItem("lod-last-version", "1.87.0")); await page.reload(); await page.waitForTimeout(2500); }, steps: async () => {}, post: async (page) => { await clickText("Got it")(page); await page.evaluate((v) => localStorage.setItem("lod-last-version", v), VERSION); } },
  { name: "install-desktop-sidebar", steps: tab("party") },
];

async function seed(page) {
  await page.goto(URL_BASE);
  await page.waitForTimeout(2500);
  await page.evaluate((v) => {
    const KEY = "lod-companion-storage-v1";
    const d = JSON.parse(localStorage.getItem(KEY) || "{}");
    const id = d["lod-active-campaign"];
    const c = JSON.parse(d["lod-campaign-" + id]);
    const h = c.heroes[0];
    Object.assign(h, { name: "Aldric", species: "Human", profession: "Warrior", level: 3, xp: 40, stats: { STR: 12, CON: 11, DEX: 9, WIS: 7, RES: 8 }, hp: { cur: 14, max: 16 } });
    h.coins = 120;
    d["lod-campaign-" + id] = JSON.stringify(c);
    localStorage.setItem(KEY, JSON.stringify(d));
    localStorage.setItem("lod-tour-seen", "1");
    localStorage.setItem("lod-last-version", v);
  }, VERSION);
  await page.reload();
  await page.waitForTimeout(2500);
}

const diffRatio = async (a, b) => {
  const [x, y] = await Promise.all([sharp(a).resize(390).raw().toBuffer({ resolveWithObject: true }), sharp(b).resize(390).raw().toBuffer({ resolveWithObject: true })]);
  if (x.info.width !== y.info.width || x.info.height !== y.info.height) return 1;
  let n = 0;
  for (let i = 0; i < x.data.length; i += x.info.channels) if (Math.abs(x.data[i] - y.data[i]) + Math.abs(x.data[i + 1] - y.data[i + 1]) > 40) n++;
  return n / (x.data.length / x.info.channels);
};

const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
let written = 0, kept = 0;
for (const desktop of [false, true]) {
  const shots = SHOTS.filter((s) => s.name.includes("desktop") === desktop);
  if (!shots.length) continue;
  const ctx = await browser.newContext(desktop ? { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 } : { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => console.warn("page error:", e.message));
  await seed(page);
  for (const s of shots) {
    await page.evaluate(() => window.scrollTo(0, 0));
    if (s.pre) await s.pre(page);
    await s.steps(page);
    if (s.name === "tour-step") await page.waitForTimeout(500);
    await page.evaluate(() => document.querySelectorAll("[data-saving]").forEach((e) => e.remove()));
    const png = await page.screenshot({ type: "png" });
    if (s.name === "tour-step") { await page.keyboard.press("Escape"); await page.waitForTimeout(200); }
    const webp = await sharp(png).resize({ width: desktop ? 1280 : 780 }).webp({ quality: 80 }).toBuffer();
    if (s.post) await s.post(page);
    const file = join(OUT, `${s.name}.webp`);
    if (!FORCE && existsSync(file) && (await diffRatio(readFileSync(file), webp)) < 0.002) { kept++; continue; }
    writeFileSync(file, webp);
    written++;
    console.log("wrote", s.name);
  }
  await ctx.close();
}
await browser.close();
console.log(`Screenshots: ${written} written, ${kept} unchanged.`);
