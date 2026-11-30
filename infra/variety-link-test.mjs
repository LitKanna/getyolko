// CHROMIUM_PATH=/path/to/chromium node infra/variety-link-test.mjs : links to another kind of egg.
// The real homepage (index.html, app.js, styles) is served to Chromium as getyolko.com from this
// repo, with a pretend /api/settings. Nothing leaves the machine and no visit is recorded.
//
// A post for free range links to /?b=fr1000x18-2#order. The form must open on that kind and size
// once the shop says it is on sale, say so plainly when it is not, and leave everyone else's page
// exactly as before. SHOTS=dir also saves a phone and a computer picture of the order section.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { chromium, devices } from "playwright";
import { shopView } from "./catalogue.mjs";

const ROOT = new URL("../", import.meta.url);
const ok = (cond, msg) => { if (!cond) { console.log("FAIL", msg); process.exitCode = 1; } };
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };

function settingsWith(extra = {}) {
  const s = {
    prices: { tray1: 13, tray2: 25, box: 72, ...(extra.prices || {}) },
    traysAvailable: 30,
    stock: extra.stock || {},
    trayWeight: "1.75",
    pickup: { Saturday: { enabled: true, open: "06:00", close: "12:00" } },
  };
  return { ...s, shop: shopView(s) };
}
const FREE_RANGE = settingsWith({ prices: { "fr1000x18-1": 12, "fr1000x18-2": 22, "fr1000x18-box": 90 }, stock: { fr1000x18: 18 } });
// Fewer than 9 packs left: the full box of 9 can't be bought, so it isn't offered.
const FREE_RANGE_LOW = settingsWith({ prices: { "fr1000x18-1": 12, "fr1000x18-2": 22, "fr1000x18-box": 90 }, stock: { fr1000x18: 8 } });
const CAGE_ONLY = settingsWith();

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

async function open(url, settings, device = devices["iPhone 13"]) {
  const ctx = await browser.newContext({ ...device });
  const page = await ctx.newPage();
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== "getyolko.com") return route.abort();
    if (u.pathname === "/api/settings") return route.fulfill({ contentType: "application/json", body: JSON.stringify(settings) });
    if (u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "application/json", body: '{"ok":true}' });
    const path = u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname.slice(1));
    const file = new URL(path, ROOT);
    if (!path.includes("..") && existsSync(file)) return route.fulfill({ contentType: TYPES[extname(path)] || "application/octet-stream", body: readFileSync(file) });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto(url);
  await page.waitForFunction(() => document.querySelector("#pick-price") && document.querySelector("#tray-kinds"));
  await page.waitForTimeout(400);
  return { ctx, page };
}

const read = (page) => page.evaluate(() => ({
  chips: document.getElementById("tray-kinds").hidden ? [] : [...document.querySelectorAll("#tray-kinds .kind-chip")].map((c) => c.textContent.trim()),
  kind: document.querySelector('#tray-kinds input:checked')?.value || null,
  bundle: document.querySelector('input[name="bundle"]:checked')?.value || null,
  sizes: [...document.querySelectorAll("#tray-picker [data-opt]")].filter((l) => !l.hidden).map((l) => l.querySelector(".bo-name").textContent),
  price: document.getElementById("pick-price").textContent,
  kindLine: document.querySelector(".order-head p span").textContent,
  stock: document.getElementById("stock-note").hidden ? "" : document.getElementById("stock-note").textContent,
  often: !document.getElementById("often-picker").hidden,
  faq: document.getElementById("faq-eggs").textContent,
  buy: document.getElementById("buynow-btn").textContent.replace(/\s+/g, " ").trim(),
  eggs: document.getElementById("pick-eggs").textContent,
}));

const LINK = "https://getyolko.com/?b=fr1000x18-2&utm_source=facebook&utm_medium=page&utm_campaign=free-range#order";
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

try {
  // 1. The free range link, free range on sale: the form opens on 2 packs of free range.
  let { ctx, page } = await open(LINK, FREE_RANGE);
  let r = await read(page);
  ok(r.chips.join("|") === "Cage 1.75kg|Free range 1kg 18 pack", "both kinds are offered: " + r.chips.join("|"));
  ok(r.kind === "fr1000x18" && r.bundle === "fr1000x18-2", "the link picks free range, 2 packs: " + r.kind + " " + r.bundle);
  ok(r.sizes.join("|") === "1 pack|2 packs|Full box", "an 18 pack is sold as 1 pack, 2 packs or the full box: " + r.sizes.join("|"));
  ok(r.price === "22", "the big price is the 2 packs price: " + r.price);
  ok(r.kindLine === "Free range eggs.", "the line under the heading names free range, not extra-large: " + r.kindLine);
  ok(r.stock === "18 packs left this week", "the stock line counts packs: " + r.stock);
  ok(!r.often, "weekly is not offered on free range (only the main tray repeats)");
  ok(/27/.test(r.buy), "Buy now shows $22 plus $5 delivery: " + r.buy);
  ok(r.faq.endsWith(" Free range 18 packs this week too: 18 eggs, 1 kg a pack, $12 a pack."), "the FAQ answer adds the free range pack: " + r.faq);
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/free-range-link-phone.png` });
  // The full box holds 9 packs: 162 eggs for $90 (Kanna's prices, 30 Nov 2026: $12, $22, $90).
  await page.locator('#tray-picker [data-opt="box"]').click();
  r = await read(page);
  ok(r.bundle === "fr1000x18-box" && r.price === "90" && r.eggs === "162 eggs", "the full box is 9 packs, 162 eggs, $90: " + r.bundle + " " + r.price + " " + r.eggs);
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/free-range-box-phone.png` });
  await page.locator('#tray-picker [data-opt="two"]').click();
  // Back to the cage tray: everything about it is as before.
  await page.locator('#tray-kinds .kind-chip:has-text("Cage")').click();
  r = await read(page);
  ok(r.bundle === "tray2" && r.price === "25" && r.kindLine === "Extra-large eggs." && r.often && r.sizes.join("|") === "1 tray|2 trays|Full box", "switching back gives the cage trays, extra-large, weekly offered");
  await ctx.close();

  // 2. A computer, same link.
  ({ ctx, page } = await open(LINK, FREE_RANGE, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }));
  r = await read(page);
  ok(r.bundle === "fr1000x18-2", "on a computer too");
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/free-range-link-computer.png` });
  await ctx.close();

  // 3. The same link after the test week: free range is not on sale.
  ({ ctx, page } = await open(LINK, CAGE_ONLY));
  r = await read(page);
  ok(r.chips.length === 0 && r.bundle === "tray2" && r.price === "25", "the cage form is as usual");
  ok(r.stock === "Free range eggs aren't on sale this week", "the stock line says free range is off: " + r.stock);
  ok(!/Free range/.test(r.faq), "the FAQ says nothing about free range");
  await ctx.close();

  // 4. Everyone else, with free range on sale: the cage tray stays the start.
  ({ ctx, page } = await open("https://getyolko.com/", FREE_RANGE));
  r = await read(page);
  ok(r.kind === "cage1750" && r.bundle === "tray2" && r.kindLine === "Extra-large eggs." && r.stock === "30 trays left this week", "a plain visit starts on 2 cage trays: " + JSON.stringify(r));
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/plain-visit-phone.png` });
  await ctx.close();

  // 5. Only 8 packs left: no full box, and a link to the box opens free range on 2 packs.
  ({ ctx, page } = await open("https://getyolko.com/?b=fr1000x18-box#order", FREE_RANGE_LOW));
  r = await read(page);
  ok(r.sizes.join("|") === "1 pack|2 packs", "with 8 packs left the box is not offered: " + r.sizes.join("|"));
  ok(r.bundle === "fr1000x18-2" && r.stock === "8 packs left this week", "a box link then opens 2 packs and says what is left: " + r.bundle + " / " + r.stock);
  await ctx.close();

  // 6. A link for a kind that doesn't exist changes nothing and says nothing odd.
  ({ ctx, page } = await open("https://getyolko.com/?b=nonsense#order", FREE_RANGE));
  r = await read(page);
  ok(r.bundle === "tray2" && r.stock === "30 trays left this week", "an unknown b= is ignored");
  await ctx.close();
} finally {
  await browser.close();
}
console.log(process.exitCode ? "variety link checks FAILED" : "variety link checks passed");
