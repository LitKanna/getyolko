// CHROMIUM_PATH=/path/to/chromium node infra/farm-once-test.mjs : the front page art opens once.
// The real homepage (index.html, farm.js, styles) is served to Chromium as getyolko.com from this
// repo, with a pretend /api/settings. Nothing leaves the machine and no visit is recorded.
//
// Kanna, 1 Dec 2026: "When ever i scroll down and up the animation of coming up all the elements
// getting triggered of that art can u fix it to load only once per page load". On a tablet the
// browser's bars slide away as you scroll and back as you return. Each slide changed the height
// the page can see, the first screen followed it, and the art was built again from its opening,
// hens and eggs back at the start. This file holds three things:
//   1. the first screen keeps its size when only the height you can see changes (bars sliding, or
//      a pinch to zoom in), so the art is left alone;
//   2. when the window really changes (a tablet turned, a window dragged), the art is fitted
//      again with no opening, and the clock, the eggs and the hens carry on;
//   3. the art's own clock is driven by hand here, so "25 seconds of hens" takes no time to test.
import { existsSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { chromium } from "playwright";
import { shopView } from "./catalogue.mjs";

const ROOT = new URL("../", import.meta.url);
const ok = (cond, msg) => { if (!cond) { console.log("FAIL", msg); process.exitCode = 1; } };
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json" };
const s = { prices: { tray1: 13, tray2: 25, box: 72, "fr1000x18-1": 12, "fr1000x18-2": 22, "fr1000x18-3": 32, "fr1000x18-box": 90 }, traysAvailable: 30, stock: { fr1000x18: 18 }, mainOff: true, trayWeight: "1.75", pickup: { Saturday: { enabled: true, open: "06:00", close: "12:00" } } };
const SETTINGS = { ...s, shop: shopView(s) };

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});

async function open(width, height, path = "/") {
  const ctx = await browser.newContext({ viewport: { width, height }, isMobile: true, hasTouch: true, userAgent: "mr-yolko-check" });
  const page = await ctx.newPage();
  await page.route("**/*", async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== "getyolko.com") return route.abort();
    if (u.pathname === "/api/settings") return route.fulfill({ contentType: "application/json", body: JSON.stringify(SETTINGS) });
    if (u.pathname.startsWith("/api/")) return route.fulfill({ contentType: "application/json", body: '{"ok":true}' });
    const path = u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname.slice(1));
    const file = new URL(path, ROOT);
    if (!path.includes("..") && existsSync(file)) return route.fulfill({ contentType: TYPES[extname(path)] || "application/octet-stream", body: readFileSync(file) });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.addInitScript(() => {
    // the same dice every run, and the art's clock in our hands
    let sd = 7; Math.random = () => { sd = (sd + 0x6D2B79F5) | 0; let t = Math.imul(sd ^ (sd >>> 15), 1 | sd); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    let now = 1000, q = [];
    performance.now = () => now;
    window.requestAnimationFrame = (cb) => { q.push(cb); return q.length; };
    window.cancelAnimationFrame = () => {};
    window.__run = (seconds) => { for (let i = 0; i < seconds * 60; i++) { now += 1000 / 60; const run = q; q = []; for (const cb of run) cb(now); } };
    // what a phone or tablet does: the window keeps its size, the height you can see changes
    let extra = 0, zoom = 1;
    const ih = Object.getOwnPropertyDescriptor(window, "innerHeight").get, vh = Object.getOwnPropertyDescriptor(VisualViewport.prototype, "height").get;
    Object.defineProperty(window, "innerHeight", { get() { return ih.call(window) + extra; }, configurable: true });
    Object.defineProperty(visualViewport, "height", { get() { return (vh.call(visualViewport) + extra) / zoom; }, configurable: true });
    // (the page's own script takes the new height on the next frame; frames are in our hands here, so it is told at once)
    window.__bars = (px) => { extra = px; window.dispatchEvent(new Event("resize")); visualViewport.dispatchEvent(new Event("resize")); window.__yolkoFitViewport(); };
    window.__pinch = (z) => { zoom = z; visualViewport.dispatchEvent(new Event("resize")); window.__yolkoFitViewport(); };
    // every time the art is built, and every time a piece of the opening starts
    window.__builds = 0; window.__opens = 0;
    document.addEventListener("animationstart", (e) => { if (/^farm-(rise|pop)$/.test(e.animationName)) window.__opens++; }, true);
    document.addEventListener("DOMContentLoaded", () => {
      new MutationObserver((ms) => { if (ms.some((m) => [...m.addedNodes].some((n) => n.classList && n.classList.contains("farm-hill")))) window.__builds++; }).observe(document.querySelector("[data-farm]"), { childList: true });
    });
  });
  await page.goto("https://getyolko.com" + path);
  await page.waitForFunction(() => { const f = document.querySelector("[data-farm]"); return f && f.farm && f.querySelector(".farm-hill"); });
  await page.waitForTimeout(1600);      // the opening itself is drawn by the browser, on the real clock
  return { ctx, page };
}

const read = (page) => page.evaluate(() => {
  const f = document.querySelector("[data-farm]"), st = f.farm.state, g = f.farm.geo();
  return {
    hero: Math.round(document.querySelector(".hero-farm").getBoundingClientRect().height), title: Math.round(document.querySelector(".hero-farm h1").getBoundingClientRect().height),
    builds: window.__builds, opens: window.__opens, opening: f.classList.contains("is-in"),
    time: +st.time.toFixed(2), laid: st.laid, eggs: f.querySelectorAll(".farm-egg").length, leaving: st.leaving, hens: st.hens.length,
    off: st.hens.filter((h) => h.x < g.lo - 3 || h.x > g.hi + 3).length, rooster: st.roo.hopT > 0.5,
  };
});
const settle = (page) => page.waitForTimeout(450);      // farm.js waits 180 ms after a resize before it looks

// ----- a tablet on its side -----
{
  const { ctx, page } = await open(1366, 892);
  await page.evaluate(() => window.__run(25));
  const start = await read(page);
  ok(start.builds === 1 && start.opening, `the art is built once and opens: ${JSON.stringify(start)}`);
  ok(start.laid >= 2 && start.eggs === start.laid, `25 seconds in there are eggs in the row: laid ${start.laid}, on the page ${start.eggs}`);

  // 1. the bars slide away (scrolling down) and back (scrolling up), twice
  let slid = start;
  for (const px of [60, 0, 60, 0]) {
    await page.evaluate((p) => window.__bars(p), px); await settle(page); slid = await read(page);
    ok(slid.hero === start.hero && slid.title === start.title, `the first screen keeps its size with the bars ${px ? "away" : "back"}: ${start.hero} then ${slid.hero} tall, heading ${start.title} then ${slid.title}`);
  }
  ok(slid.builds === 1, `sliding bars do not build the art again: built ${slid.builds} times`);
  ok(slid.opens === start.opens, `sliding bars do not start the opening again: ${slid.opens - start.opens} pieces started`);

  // a pinch to zoom in halves the height you can see: the first screen must not shrink under the art
  await page.evaluate(() => window.__pinch(2)); await settle(page);
  const pinched = await read(page);
  ok(pinched.hero === start.hero && pinched.title === start.title, `a pinch to zoom leaves the first screen as it is: ${start.hero} then ${pinched.hero} tall, heading ${start.title} then ${pinched.title}`);
  await page.evaluate(() => window.__pinch(1)); await settle(page);

  // 2. the tablet is turned upright, and back: the art is fitted again and carries on
  for (const [w, h] of [[1024, 1366], [1366, 892]]) {
    const before = await read(page);
    await page.setViewportSize({ width: w, height: h }); await settle(page);
    const after = await read(page);
    ok(after.builds === before.builds + 1, `turned to ${w} by ${h} the art is fitted again: built ${after.builds - before.builds} times`);
    ok(!after.opening && after.opens === before.opens, `turned to ${w} by ${h} the opening does not play again: ${after.opens - before.opens} pieces started, opening class ${after.opening}`);
    ok(Math.abs(after.time - before.time) < 0.05, `turned to ${w} by ${h} the clock carries on: ${before.time} then ${after.time}`);
    ok(after.laid === before.laid && after.eggs === before.laid, `turned to ${w} by ${h} the eggs stay in the row: laid ${before.laid} then ${after.laid}, on the page ${after.eggs}`);
    ok(after.hens === 3 && after.off === 0 && after.rooster, `turned to ${w} by ${h} three hens are on the hill and the rooster on his post: ${JSON.stringify(after)}`);
    await page.evaluate(() => window.__run(6));
    const later = await read(page);
    ok(later.time > after.time + 5 && later.laid >= after.laid, `turned to ${w} by ${h} the hens carry on: ${JSON.stringify(later)}`);
  }

  // a full row: fitted again just as the row is leaving, the row is gone and a new one starts
  await page.evaluate(() => { const st = document.querySelector("[data-farm]").farm.state; for (let i = 0; i < 400 && !st.leaving; i++) window.__run(0.5); window.__run(0.3); });
  const full = await read(page);
  ok(full.leaving, `the row fills and sets off: ${JSON.stringify(full)}`);
  await page.setViewportSize({ width: 1366, height: 952 }); await settle(page);
  const gone = await read(page);
  ok(!gone.leaving && gone.laid === 0 && gone.eggs === 0 && !gone.opening, `fitted again while a full row leaves, the row is gone and nothing opens: ${JSON.stringify(gone)}`);
  await page.evaluate(() => window.__run(30));
  const again = await read(page);
  ok(again.laid >= 2 && again.eggs === again.laid, `and a new row starts: laid ${again.laid}, on the page ${again.eggs}`);
  await ctx.close();
}

// ----- a phone -----
{
  const { ctx, page } = await open(390, 844);
  await page.evaluate(() => window.__run(25));
  const start = await read(page);
  for (const px of [80, 0, 80, 0]) {
    await page.evaluate((p) => window.__bars(p), px); await settle(page); const slid = await read(page);
    ok(slid.hero === start.hero && slid.title === start.title && slid.builds === 1 && slid.opens === start.opens, `a phone's bars ${px ? "away" : "back"} leave the art alone: ${JSON.stringify(start)} then ${JSON.stringify(slid)}`);
  }
  await page.setViewportSize({ width: 844, height: 390 }); await settle(page);
  const turned = await read(page);
  ok(turned.builds === 2 && !turned.opening && turned.opens === start.opens && turned.laid === start.laid && Math.abs(turned.time - start.time) < 0.05, `a phone turned on its side: fitted again, no opening, same eggs: ${JSON.stringify(turned)}`);
  await ctx.close();
}

// ----- the YOLKO logo's "#top" link -----
// Kanna, 5 Dec 2026: the page loaded pushed down, the heading's first line under the header. The
// address ended in "#top" (the logo's link), and "#top" was <main>, below the announcement bar and
// the header. Opened at "/#top", the page must sit at its very top with the heading in full view.
for (const [w, h] of [[390, 844], [375, 667], [412, 915], [1366, 892], [1536, 734]]) {
  const { ctx, page } = await open(w, h, "/#top");
  const at = await page.evaluate(() => ({
    y: Math.round(scrollY), h1: Math.round(document.querySelector(".hero-farm h1").getBoundingClientRect().top),
    bar: Math.round(document.querySelector(".topbar").getBoundingClientRect().bottom),
  }));
  ok(at.y === 0 && at.h1 >= at.bar, `${w} by ${h} opened at /#top sits at the top with the heading below the header: ${JSON.stringify(at)}`);
  await ctx.close();
}

await browser.close();
if (!process.exitCode) console.log("farm once: the opening plays once; sliding bars and a pinch leave the art alone; a turned screen carries on (tablet and phone); /#top opens at the top");
