// CHROMIUM_PATH=/path/to/chromium node infra/variety-link-test.mjs : the free range shop.
// The real homepage (index.html, app.js, styles) is served to Chromium as getyolko.com from this
// repo, with a pretend /api/settings. Nothing leaves the machine and no visit is recorded.
//
// Since 30 Nov 2026 YOLKO sells free range 18 packs only (Kanna): index.html leads with them
// (data-lead) and Admin takes the cage trays off the shop (settings.mainOff). Posts link to
// /?b=fr1000x18-2#order, and older posts and ads still link to the cage keys (?b=tray1). Every
// one of them must open on free range. SHOTS=dir also saves a phone and a computer picture.
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { chromium, devices } from "playwright";
import { shopView } from "./catalogue.mjs";

const ROOT = new URL("../", import.meta.url);
const ok = (cond, msg) => { if (!cond) { console.log("FAIL", msg); process.exitCode = 1; } };
const TYPES = { ".html": "text/html", ".js": "application/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon", ".json": "application/json", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };

function settingsWith(extra = {}) {
  const s = {
    prices: { tray1: 13, tray2: 25, box: 72, "fr1000x18-1": 12, "fr1000x18-2": 22, "fr1000x18-3": 32, "fr1000x18-box": 90, ...(extra.prices || {}) },
    traysAvailable: 30,
    stock: { fr1000x18: 18, ...(extra.stock || {}) },
    mainOff: extra.mainOff !== false,
    trayWeight: "1.75",
    pickup: { Saturday: { enabled: true, open: "06:00", close: "12:00" } },
  };
  return { ...s, shop: shopView(s) };
}
// The live shop: cage trays off, 18 packs of free range.
const LIVE = settingsWith();
// Fewer than 9 packs left: the full box of 9 can't be bought, so it isn't offered.
const LOW = settingsWith({ stock: { fr1000x18: 8 } });
// Every pack sold.
const SOLD_OUT = settingsWith({ stock: { fr1000x18: 0 } });
// Free range and cage both on sale (Kanna, 5 Dec 2026: "option for free range and cage ... on top of
// the packs"): two tabs above the sizes.
const BOTH = settingsWith({ mainOff: false });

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
  bundle: document.querySelector('input[name="bundle"]:checked')?.value || null,
  sizes: [...document.querySelectorAll("#tray-picker [data-opt]")].filter((l) => !l.hidden).map((l) => l.querySelector(".bo-name").textContent),
  price: document.getElementById("pick-price").textContent,
  kindLine: document.querySelector(".order-head p span").textContent,
  stock: document.getElementById("stock-note").hidden ? "" : document.getElementById("stock-note").textContent,
  often: !document.getElementById("often-picker").hidden,
  faq: document.getElementById("faq-eggs").textContent,
  buy: document.getElementById("buynow-btn").textContent.replace(/\s+/g, " ").trim(),
  eggs: document.getElementById("pick-eggs").textContent,
  heroPrice: document.querySelector(".hero-sub strong").textContent,
  bar: document.querySelector(".mobile-cta-text").textContent.replace(/\s+/g, " ").trim(),
  text: document.body.innerText,
}));

const LINK = "https://getyolko.com/?b=fr1000x18-2&utm_source=facebook&utm_medium=page&utm_campaign=free-range#order";
const shots = process.env.SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

try {
  // 1. A plain visit to the live shop: free range only, 2 packs to start.
  let { ctx, page } = await open("https://getyolko.com/", LIVE);
  let r = await read(page);
  ok(r.chips.length === 0, "one kind on sale, so no kind chips: " + r.chips.join("|"));
  ok(r.bundle === "fr1000x18-2", "the form starts on 2 free range packs: " + r.bundle);
  ok(r.sizes.join("|") === "2 packs|3 packs|Full box", "an 18 pack is sold as 2 packs, 3 packs or the full box (Kanna, 2 Dec 2026): " + r.sizes.join("|"));
  ok(r.price === "22" && r.eggs === "36 eggs", "the big price is the 2 packs price: " + r.price + " " + r.eggs);
  ok(r.kindLine === "Free range eggs.", "the line under the heading names free range: " + r.kindLine);
  ok(r.stock === "18 packs left this week", "the stock line counts packs: " + r.stock);
  ok(r.often, "the packs can be weekly or fortnightly (Kanna, 2 Dec 2026)");
  ok(/27/.test(r.buy), "Buy now shows $22 plus $5 delivery: " + r.buy);
  ok(r.heroPrice === "$22", "the hero says $22 for two packs: " + r.heroPrice);
  ok(r.bar === "36 free range eggs · $22 Saturday delivery", "the phone order bar keeps its price and says Saturday delivery once: " + r.bar);
  ok(!/\$12\b/.test(r.text), "a plain visit never sees the $12 pack");
  ok(/free range/i.test(r.faq) && !/Pace Farm|cage/i.test(r.faq), "the FAQ answer is about free range: " + r.faq);
  for (const word of [/Pace Farm/i, /Canobolas/i, /extra.large/i, /\$13\b/, /tray of 30/i, /Weekly orders/]) {
    ok(!word.test(r.text), "the page never says " + word);
  }
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/plain-visit-phone.png` });
  // Weekly on 2 packs: the $5 goes, the button says Subscribe, the note says what Thursday night takes.
  await page.locator('#often-picker label:has(input[value="1"])').click();
  r = await read(page);
  const note = await page.evaluate(() => (document.getElementById("repeat-note").hidden ? "" : document.getElementById("repeat-note").textContent.replace(/\s+/g, " ").trim()));
  ok(/Subscribe/.test(r.buy) && /22/.test(r.buy) && !/27/.test(r.buy), "Weekly on 2 packs: Subscribe for $22, delivery free: " + r.buy);
  ok(/^\$22 every Thursday night/.test(note) && /Skip or cancel any time/.test(note), "the note says $22 every Thursday night: " + note);
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/free-range-weekly-phone.png` });
  await page.locator('#often-picker label:has(input[value="0"])').click();
  // The weekly panel after "How Saturday delivery works" (Kanna's pick, 2 Dec 2026): it leads with
  // 2 packs, fortnightly (Kanna's main subscription): four real Saturdays a fortnight apart, and
  // its button picks Fortnightly on the form.
  const run = await page.evaluate(() => [...document.querySelectorAll("[data-run-week]")].map((e) => e.textContent));
  ok(run.length === 4 && run.every((t) => /^\d{1,2} [A-Z][a-z]{2}$/.test(t)), "the weekly panel shows four Saturdays: " + run.join("|"));
  const gaps = await page.evaluate(() => [...document.querySelectorAll("[data-run-week]")].map((e) => e.dataset.runWeek).join(","));
  ok(gaps === "0,2,4,6", "the panel's Saturdays are a fortnight apart: " + gaps);
  await page.locator(".weekly-run a[data-repeat]").click();
  r = await read(page);
  const picked = await page.evaluate(() => document.querySelector('input[name="repeat"]:checked')?.value);
  ok(/Subscribe/.test(r.buy) && picked === "2", "Order fortnightly on the panel picks Fortnightly: " + picked + " " + r.buy);
  await page.locator('#often-picker label:has(input[value="0"])').click();
  // The full box holds 9 packs: 162 eggs for $90 (Kanna's prices, 30 Nov 2026: $12, $22, $90).
  await page.locator('#tray-picker [data-opt="box"]').click();
  r = await read(page);
  ok(r.bundle === "fr1000x18-box" && r.price === "90" && r.eggs === "162 eggs", "the full box is 9 packs, 162 eggs, $90: " + r.bundle + " " + r.price + " " + r.eggs);
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/free-range-box-phone.png` });
  // 3 packs (Kanna, 2 Dec 2026): 54 eggs for $32, and it repeats with free delivery.
  await page.locator('#tray-picker [data-opt="three"]').click();
  r = await read(page);
  ok(r.bundle === "fr1000x18-3" && r.price === "32" && r.eggs === "54 eggs" && r.often && /37/.test(r.buy), "3 packs are 54 eggs, $32 plus $5 delivery: " + r.bundle + " " + r.price + " " + r.buy);
  await page.locator('#often-picker label:has(input[value="2"])').click();
  r = await read(page);
  ok(/Subscribe/.test(r.buy) && /32/.test(r.buy) && !/37/.test(r.buy), "3 packs fortnightly: Subscribe for $32, delivery free: " + r.buy);
  await ctx.close();

  // 1b. A $12 ad or post (they link to the 1 pack): the 1 pack is there for this visit, and only it
  // is one-off. The hero reads the ad's own line.
  ({ ctx, page } = await open("https://getyolko.com/?b=fr1000x18-1&utm_source=facebook&utm_medium=paid&utm_campaign=fr-homes&utm_content=fr-crew-kilo#order", LIVE));
  r = await read(page);
  ok(r.sizes.join("|") === "1 pack|2 packs|3 packs|Full box" && r.bundle === "fr1000x18-1", "a $12 ad opens on the 1 pack, beside the other sizes: " + r.sizes.join("|") + " " + r.bundle);
  ok(r.price === "12" && r.eggs === "18 eggs" && r.heroPrice === "$12" && /17/.test(r.buy), "18 eggs, $12, plus $5 delivery, and the hero says $12: " + r.price + " " + r.heroPrice + " " + r.buy);
  ok(!r.often, "one pack is never weekly: no How often switch");
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/one-pack-ad-phone.png` });
  await page.locator(".weekly-run a[data-repeat]").click();
  r = await read(page);
  ok(r.bundle === "fr1000x18-2" && r.often && /Subscribe/.test(r.buy), "Order fortnightly from the 1 pack moves to 2 packs and picks Fortnightly: " + r.bundle + " " + r.buy);
  await page.goto("https://getyolko.com/#faq");
  await page.waitForTimeout(600);
  r = await read(page);
  ok(r.sizes[0] === "1 pack" && r.bundle === "fr1000x18-2", "back on the homepage in the same visit, the 1 pack is still offered, 2 packs picked: " + r.sizes.join("|"));
  await page.goto("https://getyolko.com/?b=fr1000x18-1&repeat=1#order");
  await page.waitForTimeout(600);
  r = await read(page);
  ok(r.bundle === "fr1000x18-2" && /Subscribe/.test(r.buy), "a weekly link that names the 1 pack opens 2 packs weekly: " + r.bundle + " " + r.buy);
  await ctx.close();

  // 2. The free range post link, on a phone and on a computer.
  ({ ctx, page } = await open(LINK, LIVE));
  r = await read(page);
  ok(r.bundle === "fr1000x18-2" && r.price === "22", "the post link opens 2 packs: " + r.bundle);
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/free-range-link-phone.png` });
  await ctx.close();
  ({ ctx, page } = await open(LINK, LIVE, { viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 }));
  r = await read(page);
  ok(r.bundle === "fr1000x18-2", "on a computer too");
  if (shots) await page.locator("#order").screenshot({ path: `${shots}/free-range-link-computer.png` });
  await ctx.close();

  // 3. Old cage links from earlier posts and ads open the same size of free range.
  // The 1 tray has no free range match on the form any more, so it opens the 2 packs.
  for (const [b, want] of [["tray1", "fr1000x18-2"], ["tray2", "fr1000x18-2"], ["box", "fr1000x18-box"]]) {
    ({ ctx, page } = await open(`https://getyolko.com/?b=${b}#order`, LIVE));
    r = await read(page);
    ok(r.bundle === want && r.kindLine === "Free range eggs.", `an old ?b=${b} link opens ${want}: ` + r.bundle);
    await ctx.close();
  }

  // 4. Only 8 packs left: no full box, and a link to the box opens 2 packs.
  ({ ctx, page } = await open("https://getyolko.com/?b=fr1000x18-box#order", LOW));
  r = await read(page);
  ok(r.sizes.join("|") === "2 packs|3 packs", "with 8 packs left the box is not offered: " + r.sizes.join("|"));
  ok(r.bundle === "fr1000x18-2" && r.stock === "8 packs left this week", "a box link then opens 2 packs and says what is left: " + r.bundle + " / " + r.stock);
  await ctx.close();

  // 5. Every pack sold: the page keeps its free range words and says so, with no cage prices.
  ({ ctx, page } = await open("https://getyolko.com/", SOLD_OUT));
  r = await read(page);
  ok(r.stock === "Sold out this week. Check back Wednesday.", "sold out says so: " + r.stock);
  ok(r.kindLine === "Free range eggs." && !/\$13\b|\$25\b|\$72\b/.test(r.text), "and shows no cage tray or price");
  await ctx.close();

  // 6. Free range and cage both on sale: a Free range tab and a Cage tab above the sizes, free
  //    range first and picked; the Cage tab shows 1 tray, 2 trays and the full box at $13/$25/$72.
  ({ ctx, page } = await open("https://getyolko.com/", BOTH));
  r = await read(page);
  ok(r.bundle === "fr1000x18-2" && r.kindLine === "Free range eggs.", "free range leads while cage trays are on too: " + r.bundle);
  ok(JSON.stringify(r.chips) === '["Free range","Cage"]', "the tabs say Free range then Cage: " + JSON.stringify(r.chips));
  const tabs = await page.evaluate(() => {
    const k = document.getElementById("tray-kinds"), p = document.getElementById("tray-picker");
    return { above: Boolean(k.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING), picked: document.querySelector('#tray-kinds input:checked')?.value,
      line: getComputedStyle(document.querySelector(".order-head p span")).display };
  });
  ok(tabs.above && tabs.picked === "fr1000x18", "the tabs sit above the sizes with Free range picked: " + JSON.stringify(tabs));
  ok(tabs.line === "none", "with the tabs showing, the line under the heading does not say the kind again: " + tabs.line);
  await page.click('#tray-kinds input[value="cage1750"]', { force: true });
  await page.waitForTimeout(300);
  r = await read(page);
  ok(r.bundle === "tray2" && r.price === "25" && JSON.stringify(r.sizes) === '["1 tray","2 trays","Full box"]' && r.eggs === "60 eggs",
    "the Cage tab: 1 tray, 2 trays, Full box, 2 trays $25 picked: " + JSON.stringify({ b: r.bundle, p: r.price, s: r.sizes, e: r.eggs }));
  ok(r.stock === "30 trays left this week" && r.kindLine === "Cage eggs.", "the Cage tab's stock and line: " + r.stock + " / " + r.kindLine);
  const prices = await page.evaluate(() => ["tray1", "tray2", "box"].map((k) => document.getElementById("bp-" + k)?.textContent));
  ok(JSON.stringify(prices) === '["$13","$25","$72"]', "cage prices on the Cage tab: " + JSON.stringify(prices));
  await page.click('#tray-kinds input[value="fr1000x18"]', { force: true });
  await page.waitForTimeout(300);
  r = await read(page);
  ok(r.bundle === "fr1000x18-2" && r.price === "22" && r.stock === "18 packs left this week", "back on Free range: 2 packs $22: " + r.bundle + " " + r.price);
  await ctx.close();

  // 7. A link for a kind that doesn't exist changes nothing and says nothing odd.
  ({ ctx, page } = await open("https://getyolko.com/?b=nonsense#order", LIVE));
  r = await read(page);
  ok(r.bundle === "fr1000x18-2" && r.stock === "18 packs left this week", "an unknown b= is ignored: " + r.bundle + " / " + r.stock);
  await ctx.close();

  // 8. The cafés page (Kanna, 5 Dec 2026): no egg price on it, and a café's own link shows only its
  //    prices, takes the token out of the address bar, and orders through /api/buy-now with it.
  const TOK = "ab".repeat(16);
  const TRADE = {
    ok: true, business: "Bean There Café", active: true,
    contact: { name: "Ana Ruiz", phone: "0423456781", street: "Shop 2, 10 Crown Street", suburb: "Surry Hills", postcode: "2010" },
    items: [
      { key: "cage600case", name: "Cage 600g", kind: "Cage", grams: 600, eggs: 180, dozens: 15, price: 39 },
      { key: "cage700case", name: "Cage 700g", kind: "Cage", grams: 700, eggs: 180, dozens: 15, price: 47 },
    ],
    delivery: 5, max: 10, next: "12 Dec",
  };
  const sent = [];
  const seen = [];
  async function openCafe(url, device = devices["iPhone 13"]) {
    const c = await browser.newContext({ ...device });
    const pg = await c.newPage();
    pg.on("request", (req) => seen.push(req.url()));
    await pg.route("**/*", async (route) => {
      const u = new URL(route.request().url());
      if (u.hostname !== "getyolko.com") return route.abort();
      if (u.pathname === "/api/trade") return route.fulfill(u.searchParams.get("t") === TOK ? { contentType: "application/json", body: JSON.stringify(TRADE) } : { status: 404, contentType: "application/json", body: '{"ok":false}' });
      if (u.pathname.startsWith("/api/")) {
        sent.push({ path: u.pathname, body: route.request().postDataJSON?.() || null });
        return route.fulfill({ contentType: "application/json", body: u.pathname === "/api/buy-now" ? '{"ok":true,"url":"https://pay.test/cs_1"}' : '{"ok":true,"deliver":true,"matchedSuburb":"Surry Hills"}' });
      }
      let path = u.pathname === "/" ? "index.html" : decodeURIComponent(u.pathname.slice(1));
      if (!path.includes(".")) path += ".html";
      const file = new URL(path, ROOT);
      if (!path.includes("..") && existsSync(file)) return route.fulfill({ contentType: TYPES[extname(path)] || "application/octet-stream", body: readFileSync(file) });
      return route.fulfill({ status: 404, body: "" });
    });
    await pg.goto(url);
    await pg.waitForTimeout(500);
    return { ctx: c, page: pg };
  }
  ({ ctx, page } = await openCafe("https://getyolko.com/cafes"));
  let cafe = await page.evaluate(() => ({ yours: !document.getElementById("yours").hidden, text: document.body.innerText, ask: !document.getElementById("price").hidden && getComputedStyle(document.getElementById("price")).display !== "none" }));
  const dollars = (cafe.text.match(/\$\s?\d[\d,.]*/g) || []).filter((d) => d !== "$5");
  ok(!cafe.yours && cafe.ask && dollars.length === 0, "the cafés page shows no egg price and asks for details: " + JSON.stringify(dollars));
  await page.fill("#ask-business", "Crown Street Deli");
  await page.fill("#ask-name", "Jo Park");
  await page.fill("#ask-phone", "0412 999 888");
  await page.fill("#ask-suburb", "Darlinghurst");
  await page.click('#ask input[name="eggs"][value="cage700"]', { force: true });
  await page.click('#ask input[name="boxes"][value="3"]', { force: true });
  await page.click(".cafe-ask-go");
  await page.waitForTimeout(400);
  const asked = sent.filter((x) => x.path === "/api/trade/request").at(-1)?.body;
  const thanks = await page.evaluate(() => !document.getElementById("ask-thanks").hidden && document.getElementById("ask-thanks-text").textContent);
  ok(asked && asked.business === "Crown Street Deli" && asked.phone === "0412999888" && asked.eggs.join() === "cage700" && asked.boxes === "3" && /0412 999 888/.test(thanks || ""), "Get your price sends the request and says thanks: " + JSON.stringify(asked) + " " + thanks);
  if (shots) await page.screenshot({ path: `${shots}/cafes-phone.png`, fullPage: true });
  await ctx.close();

  ({ ctx, page } = await openCafe(`https://getyolko.com/cafes?c=${TOK}`));
  await page.waitForSelector("#cb:not([hidden])");
  cafe = await page.evaluate(() => ({
    search: location.search,
    name: document.getElementById("yours-name").textContent,
    rows: [...document.querySelectorAll("#cb-sizes .cb-card")].map((r) => r.innerText.replace(/\s+/g, " ").trim()),
    total: document.getElementById("cb-total").textContent,
    go: document.getElementById("cb-go").textContent,
    phone: document.getElementById("cb-phone").value,
    street: document.getElementById("cb-street").value,
    askHidden: getComputedStyle(document.getElementById("price")).display === "none",
    cta: document.querySelector(".hero-cta .btn-solid").getAttribute("href"),
  }));
  ok(cafe.search === "" && cafe.name === "Bean There Café" && cafe.rows.length === 2 && /Cage 700g.*\$47.*\$3\.13/.test(cafe.rows[1]) && cafe.askHidden && cafe.cta === "#yours",
    "a café's link: its own prices as cards to pick from, the token gone from the address bar, the request form hidden: " + JSON.stringify(cafe));
  ok(cafe.total === "39" && cafe.go === "Pay $39 and start weekly" && cafe.phone === "0423 456 781" && cafe.street === "Shop 2, 10 Crown Street", "its order form starts on one box weekly, with its details in: " + JSON.stringify(cafe));
  await page.click('#cb-sizes input[value="cage700case"]', { force: true });
  await page.click("#cb-plus");
  await page.waitForTimeout(200);
  ok(await page.textContent("#cb-total") === "94" && await page.textContent("#cb-per") === "a week", "two boxes of 700g: $94 a week");
  await page.click('#cb-often input[value="0"]', { force: true });
  await page.waitForTimeout(200);
  ok(await page.textContent("#cb-go") === "Pay $99" && await page.textContent("#cb-per") === "+ $5 delivery", "once: $94 and $5 delivery");
  await page.click('#cb-often input[value="1"]', { force: true });
  if (shots) await page.screenshot({ path: `${shots}/cafes-link-phone.png`, fullPage: true });
  await page.click("#cb-go");
  await page.waitForTimeout(400);
  const bought = sent.filter((x) => x.path === "/api/buy-now").at(-1)?.body;
  ok(bought && bought.trade === TOK && bought.bundle === "cage700case" && bought.quantity === 2 && bought.repeat === 1 && bought.phone === "0423456781" && bought.deliveryPostcode === "2010", "Pay sends the order with the café's link: " + JSON.stringify(bought));
  ok(!seen.some((u) => u.includes(TOK) && !/\/api\/trade\?t=/.test(u) && !/\/cafes\?c=/.test(u)), "the token goes nowhere but the café's own price request");
  await ctx.close();

  ({ ctx, page } = await openCafe(`https://getyolko.com/cafes?c=${"cd".repeat(16)}`));
  await page.waitForTimeout(300);
  cafe = await page.evaluate(() => ({ off: !document.getElementById("yours-off").hidden, form: !document.getElementById("cb").hidden, ask: getComputedStyle(document.getElementById("price")).display !== "none" }));
  ok(cafe.off && !cafe.form && cafe.ask, "a link that no longer works says so, and the page still asks for details: " + JSON.stringify(cafe));
  await ctx.close();
} finally {
  await browser.close();
}
console.log(process.exitCode ? "variety link checks FAILED" : "variety link checks passed");
