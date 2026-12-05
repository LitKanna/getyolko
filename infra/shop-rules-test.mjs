// Kanna's shop rules, checked on every pull request and every push to main.
//
// Each rule here is something Kanna has had to correct by hand at least once. A rule kept only in
// notes gets forgotten; a rule kept here stops the change before it goes live. When Kanna corrects
// something new about the shop that a script can see, add it here.
//
// Run: node infra/shop-rules-test.mjs   (or npm run test:rules)
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (f) => readFileSync(join(ROOT, f), "utf8");

// What a customer, a search engine or a shared link can read.
const PAGES = readdirSync(ROOT).filter((f) => f.endsWith(".html"));
const SHOP = [...PAGES, "app.js", "config.js", "track.js"];
// What also reaches customers by email, Stripe or the admin.
const SENT = ["infra/cloudflare-worker.mjs", "infra/build-pages.mjs", "infra/admin.html", "infra/brand.mjs"];

const failures = [];
const fail = (rule, where, detail) => failures.push(`${rule}\n    ${where}: ${detail}`);

/** Code comments are notes for us, not words a customer reads. */
const isCode = (file) => /\.(mjs|js)$/.test(file);
function stripComment(line) {
  const t = line.trim();
  if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*")) return "";
  return line.replace(/\s\/\/\s.*$/, "");
}

/** Every match of `re` in `files`, with the line number and a short excerpt. */
function find(files, re) {
  const hits = [];
  for (const file of files) {
    const lines = read(file).split("\n");
    lines.forEach((raw, i) => {
      const line = isCode(file) ? stripComment(raw) : raw;
      for (const m of line.matchAll(new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g"))) {
        const at = Math.max(0, m.index - 40);
        hits.push({ where: `${file}:${i + 1}`, text: line.slice(at, m.index + m[0].length + 40).trim(), match: m[0] });
      }
    });
  }
  return hits;
}

// 1. Prices are fixed (Kanna). Free range, the only eggs on the shop since 30 Nov 2026: $22 for two
//    packs of 18, $32 for three (2 Dec 2026), $90 a full box of 9 packs, $5 delivery. The 1 pack
//    stays $12 for visitors from the ads and posts that sell it. The cage trays are off the shop,
//    and their saved prices stay $13 a tray, $25 for two, $72 a box (3 Nov 2026). Prices never
//    follow cost, competitors or a ratio, and a box is never quoted with the delivery added
//    ($77 for cage, $95 for free range: a box plus the $5 delivery on a one-off order).
{
  const rule = "PRICES ARE FIXED: free range $22 two packs, $32 three, $90 a box ($12 a pack from an ad); cage $13/$25/$72; $5 delivery";
  const app = read("app.js");
  for (const [key, price] of [["tray1", 13], ["tray2", 25], ["box", 72]]) {
    const m = app.match(new RegExp(`\\b${key}:\\s*\\{[^}]*price:\\s*(\\d+)`));
    if (!m || Number(m[1]) !== price) fail(rule, "app.js", `BUNDLES.${key} is $${m ? m[1] : "?"}, must be $${price}`);
  }
  for (const [key, price] of [["fr1000x18-1", 12], ["fr1000x18-2", 22], ["fr1000x18-3", 32], ["fr1000x18-box", 90]]) {
    const m = app.match(new RegExp(`"${key}":\\s*\\{[^}]*price:\\s*(\\d+)`));
    if (!m || Number(m[1]) !== price) fail(rule, "app.js", `BUNDLES["${key}"] is $${m ? m[1] : "?"}, must be $${price}`);
  }
  const pages = read("infra/build-pages.mjs").match(/const PRICE = \{([^}]*)\}/);
  const want = { pack2: 22, pack3: 32, box: 90, delivery: 5 };
  for (const [k, v] of Object.entries(want)) {
    const m = pages && pages[1].match(new RegExp(`${k}:\\s*(\\d+)`));
    if (!m || Number(m[1]) !== v) fail(rule, "infra/build-pages.mjs", `PRICE.${k} is ${m ? m[1] : "missing"}, must be ${v}`);
  }
  const worker = read("infra/cloudflare-worker.mjs").match(/prices:\s*\{\s*tray1:\s*(\d+),\s*tray2:\s*(\d+),\s*box:\s*(\d+)/);
  if (!worker || worker.slice(1).join("/") !== "13/25/72") {
    fail(rule, "infra/cloudflare-worker.mjs", `default prices are ${worker ? worker.slice(1).join("/") : "missing"}, must be 13/25/72`);
  }
  for (const h of find([...SHOP, ...SENT], /box[^.$\n]{0,40}\$(77|95)\b|\$(77|95)\b[^.\n]{0,25}\bbox\b/i)) {
    if (!/deliver/i.test(h.text)) fail(rule, h.where, `a box is $72 (cage) or $90 (free range), never with delivery added: "${h.text}"`);
  }
}

// 2. Kanna's personal mobile never appears anywhere (Kanna, 13 Nov 2026). The shop's only
//    number is the line 0480 093 935.
{
  const rule = "NEVER SHOW KANNA'S PRIVATE MOBILE; the public number is 0480 093 935";
  for (const h of find([...SHOP, ...SENT, "README.md", "AGENTS.md"], /0433[ -]?975[ -]?055|61[ -]?433[ -]?975[ -]?055/)) {
    fail(rule, h.where, "the private mobile is back");
  }
}

// 3. YOLKO is a home-based, service-area business: never the Sydney Markets address or 2129.
{
  const rule = "NO ADDRESS: never the Sydney Markets address or its 2129 postcode";
  for (const h of find([...SHOP, ...SENT], /\b2129\b|Sydney Markets|Paddy'?s Markets/i)) {
    if (!/HIDDEN_POSTCODES/.test(h.text)) fail(rule, h.where, `"${h.text}"`);
  }
}

// 4. No pop-ups on the shop (Kanna, 26 Oct 2026: "Dont want the toast"). Messages go in the line
//    above Buy now. The admin is not the shop and may keep its own toasts and sheets.
{
  const rule = "NO POP-UPS ON THE SHOP: no toasts, modals, popups, alert/confirm/prompt or <dialog>";
  const re = /\b(alert|confirm|prompt)\s*\(|<dialog\b|class(Name)?\s*=\s*["'`][^"'`]*\b(toast|toasts|modal|popup|pop-up|lightbox)\b|Notification\.requestPermission/;
  for (const h of find(SHOP, re)) fail(rule, h.where, `"${h.text}"`);
}

// 5. No "cheapest", "beats" or "best price" claims (egg prices page rule, Nov 2026). The one FAQ
//    question "What is the cheapest way to buy eggs?" is allowed: its answer is "buy a bigger pack".
{
  const rule = "NO CHEAPEST CLAIMS: never cheapest, beats, best price, lowest price, unbeatable";
  const allowed = /What is the cheapest way to buy eggs\?/;
  for (const h of find(SHOP, /\b(cheapest|beats|best price|best value|lowest price|unbeatable|cheaper than)\b/i)) {
    if (!allowed.test(h.text)) fail(rule, h.where, `"${h.text}"`);
  }
}

// 6. Plain words (Kanna, 15 Nov 2026: "wtf is this real person"). No reassurance filler, and
//    delivery is to homes AND businesses (Kanna, 13 Nov 2026), never "homes only".
{
  const rule = "PLAIN WORDS: no reassurance filler, and never 'homes only'";
  const re = /\b(a real person|real humans?|no bots|we promise|100% guaranteed|homes only|home delivery only|residential only)\b/i;
  for (const h of find([...SHOP, ...SENT], re)) fail(rule, h.where, `"${h.text}"`);
}

// 7. Copy style (AGENTS.md hard rule): no em dashes on the site or in the admin.
{
  const rule = "NO EM DASHES in site or admin copy";
  for (const h of find([...SHOP, "infra/admin.html"], /—/)) fail(rule, h.where, `"${h.text}"`);
}

// 8. Delivery is Saturday only, 6am to 12pm (Kanna, 26 Oct 2026).
{
  const rule = "DELIVERY IS SATURDAY 6AM TO 12PM";
  const home = read("index.html");
  if (!/Saturday[^<]{0,40}6am (to|and) 12pm|6am (to|and) 12pm/.test(home)) fail(rule, "index.html", "the 6am to 12pm Saturday window is gone");
  for (const h of find(SHOP, /\b(Sunday|Friday) (delivery|deliveries|mornings? delivery)\b/i)) fail(rule, h.where, `"${h.text}"`);
}

// 9. All mail goes from and to orders@getyolko.com (Kanna, 25 Oct 2026). The getyolkonow Gmail
//    is only for Google sign-in and never a sender or reply-to address.
{
  const rule = "EMAIL ONLY FROM orders@getyolko.com, never the getyolkonow Gmail";
  for (const h of find([...SHOP, ...SENT], /getyolkonow@gmail\.com/i)) fail(rule, h.where, `"${h.text}"`);
}

// 10. A full box is 6 trays of 30, except the free range 18 pack box, which holds 9 packs (Kanna,
//     30 Nov 2026: "Full box has 9 packs"). Admin counts boxes with its own copy, so it must match.
{
  const rule = "A FULL BOX IS 6 TRAYS, OR 9 FREE RANGE 18 PACKS";
  const { VARIETIES } = await import("./catalogue.mjs");
  const sizes = Object.fromEntries(VARIETIES.filter((v) => v.format === "tray").map((v) => [v.id, v.perBox]));
  if (sizes.cage1750 !== 6) fail(rule, "infra/catalogue.mjs", `the main box holds ${sizes.cage1750} trays`);
  if (sizes.fr1000x18 !== 9) fail(rule, "infra/catalogue.mjs", `the free range 18 pack box holds ${sizes.fr1000x18} packs`);
  const m = /const BOX_OF = (\{[^}]*\});/.exec(read("infra/admin.html"));
  const admin = m ? Function(`return ${m[1]}`)() : null;
  if (!admin) fail(rule, "infra/admin.html", "BOX_OF is gone");
  else for (const [id, n] of Object.entries(sizes)) {
    if ((admin[id] || 6) !== n) fail(rule, "infra/admin.html", `BOX_OF says ${admin[id] || 6} for ${id}, the catalogue says ${n}`);
  }
}

// 11. The art on the home page's first screen never carries a price (Kanna, 1 Dec 2026: "I dont
//     likee the price tag on that art never do that"). The price lives in the words. The art is
//     decoration: farm.js builds it from the drawings in assets/farm/, with no words in it at all,
//     no caption, hidden from screen readers, and never described as YOLKO's own hens or farm.
{
  const rule = "NO PRICE MARK ON THE FRONT PAGE ART: no price, sticker or words on the hens, farm or eggs";
  const home = read("index.html");
  const first = (/<section class="hero[^"]*hero-farm"[\s\S]*?<\/section>/.exec(home) || [""])[0];
  if (!first) fail(rule, "index.html", "the first screen (section.hero.hero-farm) is gone: point this rule at the new one");
  const art = /<div class="farm"([^>]*)>([\s\S]*?)<\/div>/.exec(first);
  if (first && !art) fail(rule, "index.html", "the art's own box (div.farm) is gone from the first screen");
  if (art) {
    if (!/aria-hidden="true"/.test(art[1])) fail(rule, "index.html", "the art must be aria-hidden (decoration only)");
    if (art[2].replace(/<!--[\s\S]*?-->/g, "").trim()) fail(rule, "index.html", `the art's box must start empty (farm.js fills it): "${art[2].trim().slice(0, 60)}"`);
  }
  if (/hero-showcase|showcase-tag|st-price/.test(first)) fail(rule, "index.html", "the price tag is back on the first screen");
  // Nothing the styles or the motion script draw on the art may be words either.
  for (const m of read("styles-modern.css").matchAll(/([^{}]*(?:\.farm\b|\.fa-|\.fa\b)[^{}]*)\{([^{}]*)\}/g)) {
    const content = /content:\s*("[^"]*"|'[^']*')/.exec(m[2]);
    if (content && content[1].length > 2) fail(rule, "styles-modern.css", `${m[1].trim()} draws ${content[1]} on the art`);
  }
  for (const h of find(["farm.js"], /textContent|innerHTML|innerText|createTextNode|insertAdjacent|\$\d/)) fail(rule, h.where, `the motion script writes words: "${h.text}"`);
  for (const h of find(["farm.js"], /\.alt\s*=\s*["'][^"']/)) fail(rule, h.where, `a picture in the art has a caption: "${h.text}"`);
}

// 12. The site leads with free range (Kanna, 30 Nov 2026), so no page may carry a cage tray price
//     in its HTML (Kanna, 1 Dec 2026: "I still see some links for getyolko for pricings of old tray
//     eggs why"). Since 5 Dec 2026 cage trays sell again as a Cage tab on the order card (Kanna:
//     "option for free range and cage ... on top of the packs"); the tab gets its prices from the
//     live settings when it opens, so the HTML still holds none. Words hidden on the screen count: a search engine reads the page's HTML, and the home
//     page had kept "$25" in a hidden note. The egg prices page gets other shops' prices from the
//     Worker as it is served, so the file here has none of its own.
{
  const rule = "NO CAGE TRAY PRICE IN A PAGE'S HTML: the site leads with free range; the Cage tab reads $13, $25 and $72 from live settings";
  if (/data-lead="fr1000x18"/.test(read("index.html"))) {
    for (const h of find(PAGES, /\$(13|25|72)\b(?![.,]\d)/)) fail(rule, h.where, `"${h.text}"`);
  }
}

// 13. The page opens at its top (Kanna, 5 Dec 2026: "When i load the page it loads but pushing the page
//     to top so that i cant see whats qn the top of the page"). The YOLKO logo links to "#top". When
//     id="top" sat on <main>, below the announcement bar and the sticky header, opening or reloading
//     getyolko.com/#top scrolled the page down and tucked the heading's first line under the header.
//     So id="top" belongs on <body>, the real top of the page.
{
  const rule = 'TOP MEANS THE TOP: a page that links to "#top" carries id="top" on <body>, not on anything below the header';
  for (const file of PAGES) {
    const html = read(file);
    if (!html.includes('href="#top"')) continue;
    const tags = [...html.matchAll(/<([a-z0-9-]+)\b[^>]*\bid="top"/gi)].map((m) => m[1].toLowerCase());
    if (tags.length !== 1 || tags[0] !== "body") fail(rule, file, `id="top" is on ${tags.length ? tags.map((t) => `<${t}>`).join(", ") : "nothing"}`);
  }
}

// 14. The cafés page names no egg price (Kanna, 5 Dec 2026: "dont reveal any prices to anybody ...
//     put the prices for each customer seperately"). A café sees its own prices only through its own
//     link (/cafes?c=...), which the page reads from /api/trade. The $5 is the shop's delivery fee.
{
  const rule = "NO PRICE ON THE CAFÉS PAGE: a café sees its prices only through its own link";
  for (const h of find(["cafes.html"], /\$\s?\d[\d,.]*/)) {
    if (h.match === "$5" && /delivery|one-off/.test(h.text)) continue;
    fail(rule, h.where, `"${h.text}"`);
  }
  for (const h of find(["cafes.html"], /"(priceRange|price|lowPrice|highPrice)"\s*:/)) fail(rule, h.where, `"${h.text}"`);
  if (/\/api\/settings/.test(read("cafes.html"))) fail(rule, "cafes.html", "reads the shop's prices from /api/settings");
}

if (failures.length) {
  console.error(`shop rules: ${failures.length} broken\n\n  ${failures.join("\n\n  ")}\n`);
  console.error("These are Kanna's standing rules. Fix the change, not the rule. See AGENTS.md \"Shop rules\".");
  process.exit(1);
}
console.log(`shop rules: all 14 rules hold across ${SHOP.length + SENT.length} files`);
