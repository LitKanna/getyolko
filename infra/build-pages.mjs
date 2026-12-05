#!/usr/bin/env node
/**
 * Build the secondary storefront pages from one template, so every page shares
 * the same header, footer, meta tags and structured data.
 *
 *   egg-delivery-<suburb>.html  (one per entry in SUBURB_PAGES)
 *   egg-delivery-sydney.html, cafes.html, egg-delivery-areas.html, 404.html
 *   egg-prices-sydney.html (tables left empty between markers; the Worker fills them, see prices-page.mjs)
 *   assets/coverage-map.svg (the delivery map, from the same zone data checkout uses)
 *   sitemap.xml
 *   index.html: only the JSON-LD block, the FAQ list, the map, the
 *   next-delivery script, the icon links and the header and footer logo (each between markers)
 *
 * Usage: node infra/build-pages.mjs && node infra/build-areas-page.mjs
 * (the areas page keeps its generated suburb list; build-areas-page refills it).
 *
 * Copy rules: no em dashes, never name Sydney Markets or a street address.
 * YOLKO is a home-based service-area business; only "Sydney NSW" is public.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { SUBURBS, quoteDelivery, haversineKm } from "./delivery-zones.mjs";
import { buildCoverageMap } from "./coverage-map.mjs";
import { pricesBlocks, slot, PRICES_PATH, POSTER_SLOT, KINDS_SLOT } from "./prices-page.mjs";
import { logoMaster, logoReuse, LOGO_MOTION, iconLinks } from "./brand.mjs";
import { shareImage, SHARE_IMG_PX } from "./share-preview.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://getyolko.com";
const TODAY = new Date().toISOString().slice(0, 10);

// Bump when the files change so browsers fetch fresh copies.
const CSS_V = "178";
const FONTS_V = "77";
const MAP_V = "1";

// YOLKO's own line, 0480 093 935 (a Telnyx number, see phone-line.mjs). Kanna's own mobile
// must never show on a page (Kanna, 13 Nov 2026).
const PHONE = "+61480093935";
// WhatsApp Business is live on the line (13 Nov 2026), so the pages offer WhatsApp beside the
// email. Only ever the shop's own line here. Set this to "" and rebuild to take the links off.
const WHATSAPP = "https://wa.me/61480093935";
const EMAIL = "orders@getyolko.com";
/** A link that asks people to get in touch: WhatsApp when it is live, email until then. */
const contactLink = (onWhatsApp, byEmail) => (WHATSAPP
  ? `<a href="${WHATSAPP}" target="_blank" rel="noopener noreferrer">${onWhatsApp}</a>`
  : `<a href="mailto:${EMAIL}">${byEmail}</a>`);
const CONTACT_WORDS = WHATSAPP ? "message us on WhatsApp" : "email us";
/** The same ask as a second button: [label, link]. */
const CONTACT_BUTTON = WHATSAPP ? ["WhatsApp us", WHATSAPP] : ["Email us", `mailto:${EMAIL}`];
// Public directory listings of this same business, for JSON-LD sameAs. Add a
// listing only once it shows publicly, and never one that shows a street address.
const SAME_AS = [
  "https://www.yellowpages.com.au/homebush-west-nsw/bpp/yolko-583161274",
  "https://www.truelocal.com.au/homebush-west-nsw/tlp/yolko-583161274",
  "https://www.facebook.com/getyolko",
];
// Since 30 Nov 2026 YOLKO sells free range eggs only (Kanna): 18 eggs, 1 kg a pack. Since 2 Dec
// 2026 the sizes are 2 packs, 3 packs or a full box of 9 packs (Kanna: "2 packs, 3 packs and the
// full box"); the 1 pack is only for visitors from an ad or post that sells it, so the pages never
// offer it. The pages are written with these prices and app.js swaps in the live Admin prices on
// the homepage. The cage trays ($13 / $25 / $72) are off the shop (settings.mainOff) and the pages
// never mention them. Never call the packs extra large: 1 kg over 18 eggs is about 56 g an egg,
// which is a large egg.
const PRICE = { pack2: 22, pack3: 32, box: 90, delivery: 5 };
const PACKS = {
  pack2: { key: "fr1000x18-2", name: "2 packs", eggs: 36, price: PRICE.pack2 },
  pack3: { key: "fr1000x18-3", name: "3 packs", eggs: 54, price: PRICE.pack3 },
  box: { key: "fr1000x18-box", name: "Full box", eggs: 162, price: PRICE.box },
};
const BOX_PACKS = 9;
// Weekly and fortnightly orders: every size on the pages repeats (2 packs and up, isSubBundle in
// the Worker), with free delivery, so the pages offer them (Kanna, 2 Dec 2026).
const WEEKLY = true;
const MAP = buildCoverageMap();

// The free range photo: brown eggs in a wooden bowl on linen, a CC0 photo from rawpixel (see
// /mnt/project-files/brand/shop-picture/real-photos/SOURCES.txt). It is not a photo of YOLKO's
// own eggs, so no page says it is. Swap it for a photo of an open pack (label out of shot) when
// Kanna sends one, and bump FR_PIC_V here and SHARE_IMG_V in share-preview.mjs (the same number).
const FR_PIC_V = "1";
const FR_PIC_PX = 1120;
const HERO_IMG = `${SITE}/assets/pictures/free-range-${FR_PIC_PX}.jpg?v=${FR_PIC_V}`;
// The picture a shared link shows: the same photo, small enough for WhatsApp (share-preview.mjs).
const SHARE_IMG = shareImage();
const HERO_ALT = "Brown eggs in a wooden bowl on a grey linen cloth";
const LOGO = `${SITE}/assets/yolko-app-icon-1024.png`;

// The logo in the header draws itself once per visit (see LOGO_MOTION in brand.mjs); the script
// sits right after it so the first frame is set before the page paints. The footer reuses the
// header's shapes in white.
const BRAND_HEADER = (href) => `      <a class="brand" href="${href}" aria-label="YOLKO home">
        ${logoMaster()}
      </a>
      <script>${LOGO_MOTION}</script>`;
const BRAND_FOOTER = (href, label) => `          <a class="foot-brand" href="${href}" aria-label="${label}">
            ${logoReuse()}
          </a>`;

// Suburb landing pages. `local`, `nearby` and `faq` keep each page specific to its area.
const SUBURB_PAGES = [
  {
    slug: "strathfield", name: "Strathfield", postcode: "2135", region: "Inner west",
    nearby: ["Homebush", "North Strathfield", "Strathfield South", "Enfield", "Burwood"],
    faq: ["Is North Strathfield covered?", "Yes. North Strathfield, Strathfield South and Enfield are all inside the Saturday delivery area."],
    local: `Strathfield has apartment blocks around the station and family homes on the quieter streets further out. The Korean restaurants and grocers near the station can order full boxes of free range eggs for the week. In the blocks, neighbours who order for the same Saturday share one trip, so every order after the first ships free.`,
  },
  {
    slug: "homebush", name: "Homebush", postcode: "2140", region: "Inner west",
    nearby: ["Homebush West", "North Strathfield", "Strathfield", "Sydney Olympic Park", "Liberty Grove"],
    faq: ["Can Olympic Park or Homebush West order?", "Yes. Both are inside the Saturday delivery area. For an apartment, put your unit number in the street address."],
    local: `Many homes around Homebush station and in Sydney Olympic Park are apartments, often several towers to one address. Put your unit and building in the street address. When two or more people in the same building order for the same Saturday, every order after the first ships free, so it is worth sharing in your building chat.`,
  },
  {
    slug: "lidcombe", name: "Lidcombe", postcode: "2141", region: "Cumberland",
    nearby: ["Berala", "Rookwood", "Lidcombe North", "Regents Park", "Auburn"],
    faq: ["Is Berala or Regents Park covered?", "Yes. Both are next to Lidcombe and inside the Saturday delivery area."],
    local: `Lidcombe has apartments close to the station and houses towards Berala and Regents Park. The restaurants around the station can order full boxes, up to 10 at a time, and families who bake can take two packs for $${PRICE.pack2}.`,
  },
  {
    slug: "burwood", name: "Burwood", postcode: "2134", region: "Inner west",
    nearby: ["Burwood Heights", "Croydon", "Enfield", "Strathfield", "Ashfield"],
    faq: ["Can bakers in Burwood order more eggs?", `Yes. Two packs are $${PRICE.pack2} and a full box of ${BOX_PACKS} packs (${PACKS.box.eggs} eggs) is $${PRICE.box}. You can order up to 10 boxes at once.`],
    local: `Burwood's apartment towers sit around the station and Westfield, with houses on the streets further out. Burwood Chinatown on Deane Street and the restaurants along Burwood Road go through a lot of eggs: a full box of ${PACKS.box.eggs} free range eggs is $${PRICE.box}, and you can order up to 10 at once.`,
  },
  {
    slug: "concord", name: "Concord", postcode: "2137", region: "Canada Bay",
    nearby: ["Mortlake", "Breakfast Point", "Cabarita", "Concord West", "North Strathfield"],
    faq: ["Can a café on Majors Bay Road order a box?", `Yes. A full box is ${BOX_PACKS} packs, ${PACKS.box.eggs} free range eggs, for $${PRICE.box}. Order by Thursday night for Saturday morning.`],
    local: `Concord is mostly houses, with a strip of cafés along Majors Bay Road. A café can order a full box of free range eggs for Saturday morning. Homes in Breakfast Point and Cabarita get the same Saturday delivery and the same $${PRICE.delivery} fee.`,
  },
  {
    slug: "auburn", name: "Auburn", postcode: "2144", region: "Cumberland",
    nearby: ["Lidcombe", "Silverwater", "Berala", "Clyde", "Newington"],
    faq: ["Can I order from Lidcombe or Silverwater?", "Yes. Both are next to Auburn and inside the Saturday delivery area."],
    local: `Auburn has apartment blocks near the station and houses on the streets around them. The Turkish and Lebanese bakeries and sweet shops along Auburn Road can order full boxes of free range eggs for $${PRICE.box} each. Apartments in Newington and Silverwater are covered too: put your unit number in the street address.`,
  },
  {
    slug: "rhodes", name: "Rhodes", postcode: "2138", region: "Canada Bay",
    nearby: ["Liberty Grove", "Concord West", "Wentworth Point", "Meadowbank", "Putney"],
    faq: ["Can you deliver to my apartment building?", "Yes. Put your unit number in the street address. If we need access on the day, we message you."],
    local: `Rhodes is almost all apartment towers, and so is Wentworth Point across the Bennelong Bridge. Put your unit number in the street address, and we message you if we need access on the day. When neighbours in the same building order for the same Saturday, every order after the first ships free.`,
  },
  {
    slug: "ashfield", name: "Ashfield", postcode: "2131", region: "Inner west",
    nearby: ["Summer Hill", "Croydon", "Haberfield", "Ashbury", "Dulwich Hill"],
    faq: ["Can restaurants in Ashfield order boxes?", `Yes. A full box is ${BOX_PACKS} packs, ${PACKS.box.eggs} eggs, for $${PRICE.box}, up to 10 boxes an order.`],
    local: `Ashfield mixes apartment blocks near the station with older houses on the side streets. The Shanghainese and other Chinese restaurants along Liverpool Road can order full boxes of free range eggs, up to 10 at a time.`,
  },
  {
    slug: "ryde", name: "Ryde", postcode: "2112", region: "Northern Sydney",
    nearby: ["West Ryde", "Putney", "Meadowbank", "Denistone", "Tennyson Point"],
    faq: ["Do you charge more to cross the river?", `No. Delivery is a flat $${PRICE.delivery} anywhere in the delivery area, Ryde included.`],
    local: `Ryde is mostly houses, with apartments around Top Ryde and the stations at West Ryde and Meadowbank. Ryde is across the Parramatta River from most of our area, and delivery is still a flat $${PRICE.delivery}. In an apartment, put your unit number in the street address.`,
  },
  {
    slug: "bankstown", name: "Bankstown", postcode: "2200", region: "South-west",
    nearby: ["Yagoona", "Punchbowl", "Condell Park", "Bass Hill", "Greenacre"],
    faq: ["Can bakeries and sweet shops order in bulk?", `Yes. Order up to 10 full boxes of ${PACKS.box.eggs} free range eggs, $${PRICE.box} each.`],
    local: `Bankstown has apartments around the station and plenty of family homes in Yagoona, Condell Park and Greenacre. The Vietnamese bakeries and Lebanese sweet shops in Bankstown can order full boxes of free range eggs for $${PRICE.box} each, up to 10 at a time.`,
  },
  {
    slug: "parramatta", name: "Parramatta", postcode: "2150", region: "Western Sydney",
    nearby: ["Harris Park", "Westmead", "North Parramatta", "Rosehill", "Granville"],
    faq: ["Is Harris Park or Westmead covered?", "Yes. Both are inside the Saturday delivery area, and there is no extra charge for Parramatta."],
    local: `Central Parramatta is mostly apartment towers, and North Parramatta and Rosehill have more houses. In a tower, add your unit number, and we message you if the building needs letting in. Harris Park, Sydney's Little India, is next door, and its sweet shops and restaurants can order full boxes of free range eggs.`,
  },
];

// Covered suburbs closest to a suburb page, with postcodes, from the same zone data checkout uses.
// 2129 (Sydney Markets) is never shown, and neither is Flemington.
const HIDDEN_POSTCODES = new Set(["2129"]);
const NOT_A_SUBURB = /\b(dc|bc|mc|milpo|lpo|centre|university|westfield|square|plaza|mall|aerodrome|metro)\b/i;
const NEARBY_SKIP = new Set(["Flemington", "Wentworth Port", "Sydney South"]);

function nearestCovered(s, count = 12) {
  const home = SUBURBS.find((x) => x.name === s.name);
  if (!home) throw new Error(`No zone data for ${s.name}`);
  return SUBURBS
    .filter((x) => x.name !== s.name && !NEARBY_SKIP.has(x.name) && !NOT_A_SUBURB.test(x.name))
    .map((x) => ({ ...x, postcodes: (x.postcodes || []).filter((p) => !HIDDEN_POSTCODES.has(p)) }))
    .filter((x) => x.postcodes.length && quoteDelivery({ lat: x.lat, lng: x.lng, name: x.name, crossing: x.crossing }).deliver)
    .map((x) => ({ ...x, km: haversineKm(home.lat, home.lng, x.lat, x.lng) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, count);
}

// Matches the Google Business Profile service areas (Google allows 20).
const SERVICE_AREAS = [
  "Ryde", "Auburn", "Rhodes", "Burwood", "Concord", "Ashfield", "Homebush", "Lidcombe",
  "Bankstown", "Five Dock", "Granville", "Parramatta", "Strathfield", "Blacktown",
  "Liverpool", "Fairfield", "Hornsby", "Chatswood", "Hurstville",
];

const pageUrl = (path) => (path === "/" ? `${SITE}/` : `${SITE}${path}`);
const suburbPath = (s) => `/egg-delivery-${s.slug}`;

function esc(s) {
  return String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

// Visible FAQ answers may hold links; structured data gets the plain text.
function plain(html) {
  return String(html)
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim();
}

/* ---------- Structured data ---------- */

const SHIPPING = {
  "@type": "OfferShippingDetails",
  shippingRate: { "@type": "MonetaryAmount", value: PRICE.delivery.toFixed(2), currency: "AUD" },
  shippingDestination: { "@type": "DefinedRegion", addressCountry: "AU", addressRegion: ["NSW"] },
  deliveryTime: {
    "@type": "ShippingDeliveryTime",
    // Orders close Thursday night and wait for the next Saturday run (up to 7 days
    // for a Friday order), then arrive that morning.
    handlingTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 7, unitCode: "DAY" },
    transitTime: { "@type": "QuantitativeValue", minValue: 0, maxValue: 1, unitCode: "DAY" },
  },
};

function product({ id, sku, name, description, price, maxQty }) {
  const offer = {
    "@type": "Offer",
    price: price.toFixed(2),
    priceCurrency: "AUD",
    availability: "https://schema.org/InStock",
    itemCondition: "https://schema.org/NewCondition",
    url: `${SITE}/#order`,
    // Google's merchant listings report asks for both ends of the price window.
    validFrom: "2026-07-01",
    priceValidUntil: "2027-06-30",
    seller: { "@id": `${SITE}/#business` },
    shippingDetails: SHIPPING,
    hasMerchantReturnPolicy: { "@id": `${SITE}/#returns` },
  };
  if (maxQty) {
    offer.eligibleQuantity = { "@type": "QuantitativeValue", minValue: 1, maxValue: maxQty, unitText: "box" };
  }
  return {
    "@type": "Product",
    "@id": id,
    sku,
    name,
    description,
    image: [HERO_IMG],
    category: "Eggs",
    offers: offer,
  };
}

// Each @id ends in the shop's own key, so app.js can set the live price and stock on it.
const PRODUCT_PACK2 = product({
  id: `${SITE}/#product-${PACKS.pack2.key}`, sku: "YOLKO-FR-36", name: "Two Packs of Free Range Eggs (36 eggs)",
  description: `Two 1 kg packs of 18 free range eggs for $${PRICE.pack2}. Delivered Saturday mornings in Sydney.`,
  price: PRICE.pack2,
});
const PRODUCT_PACK3 = product({
  id: `${SITE}/#product-${PACKS.pack3.key}`, sku: "YOLKO-FR-54", name: "Three Packs of Free Range Eggs (54 eggs)",
  description: `Three 1 kg packs of 18 free range eggs for $${PRICE.pack3}. Delivered Saturday mornings in Sydney.`,
  price: PRICE.pack3,
});
const PRODUCT_BOX = product({
  id: `${SITE}/#product-${PACKS.box.key}`, sku: "YOLKO-FR-BOX-162", name: `Full Box of Free Range Eggs (${PACKS.box.eggs} eggs)`,
  description: `${BOX_PACKS} packs of 18 free range eggs, ${PACKS.box.eggs} eggs, for $${PRICE.box}. Saturday delivery across Sydney.`,
  price: PRICE.box, maxQty: 10,
});

const RETURNS = {
  "@type": "MerchantReturnPolicy",
  "@id": `${SITE}/#returns`,
  applicableCountry: "AU",
  returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
  merchantReturnLink: `${SITE}/terms`,
};

const BUSINESS = {
  "@type": ["GroceryStore", "OnlineStore"],
  "@id": `${SITE}/#business`,
  name: "YOLKO",
  alternateName: ["YOLKO Eggs", "YOLKO Sydney"],
  description: `Free range eggs delivered to homes and cafés across Sydney on Saturday mornings. Two 1 kg packs (36 eggs) for $${PRICE.pack2}, flat $${PRICE.delivery} delivery within 45 km.`,
  url: `${SITE}/`,
  telephone: PHONE,
  email: EMAIL,
  sameAs: SAME_AS,
  logo: { "@type": "ImageObject", url: LOGO, width: 1024, height: 1024 },
  image: [HERO_IMG],
  priceRange: `$${PRICE.pack2}-$${PRICE.box}`,
  currenciesAccepted: "AUD",
  paymentAccepted: "Credit Card, Debit Card",
  address: { "@type": "PostalAddress", addressLocality: "Sydney", addressRegion: "NSW", addressCountry: "AU" },
  areaServed: [
    { "@type": "City", name: "Sydney", containedInPlace: { "@type": "State", name: "New South Wales" } },
    ...SERVICE_AREAS.map((name) => ({ "@type": "Place", name: `${name} NSW` })),
  ],
  contactPoint: {
    "@type": "ContactPoint",
    contactType: "customer service",
    telephone: PHONE,
    email: EMAIL,
    areaServed: "AU",
    availableLanguage: ["en"],
  },
  openingHoursSpecification: [
    { "@type": "OpeningHoursSpecification", dayOfWeek: "Saturday", opens: "06:00", closes: "12:00" },
  ],
  hasMerchantReturnPolicy: { "@id": `${SITE}/#returns` },
  hasOfferCatalog: {
    "@type": "OfferCatalog",
    name: "Free range eggs",
    itemListElement: [PRODUCT_PACK2, PRODUCT_PACK3, PRODUCT_BOX].map((p) => ({
      "@type": "Offer",
      itemOffered: { "@id": p["@id"] },
    })),
  },
};

// Other pages repeat only the essentials and point at the full node by @id.
const BUSINESS_REF = {
  "@type": BUSINESS["@type"],
  "@id": BUSINESS["@id"],
  name: BUSINESS.name,
  url: BUSINESS.url,
  telephone: PHONE,
  logo: BUSINESS.logo,
  image: BUSINESS.image,
  priceRange: BUSINESS.priceRange,
  address: BUSINESS.address,
};

const WEBSITE = {
  "@type": "WebSite",
  "@id": `${SITE}/#website`,
  url: `${SITE}/`,
  name: "YOLKO",
  alternateName: "YOLKO Eggs",
  description: "Free range eggs, delivered in Sydney.",
  publisher: { "@id": `${SITE}/#business` },
  inLanguage: "en-AU",
};

function webPage(path, name, description) {
  return {
    "@type": "WebPage",
    "@id": `${pageUrl(path)}#page`,
    url: pageUrl(path),
    name,
    description,
    isPartOf: { "@id": `${SITE}/#website` },
    about: { "@id": `${SITE}/#business` },
    primaryImageOfPage: { "@type": "ImageObject", url: HERO_IMG, width: FR_PIC_PX, height: FR_PIC_PX },
    inLanguage: "en-AU",
    ...(path === "/" ? {} : { breadcrumb: { "@id": `${pageUrl(path)}#crumbs` } }),
  };
}

function breadcrumbs(path, trail) {
  return {
    "@type": "BreadcrumbList",
    "@id": `${pageUrl(path)}#crumbs`,
    itemListElement: trail.map(([name, p], i) => ({
      "@type": "ListItem",
      position: i + 1,
      name,
      item: pageUrl(p),
    })),
  };
}

function faqPage(path, faqs) {
  return {
    "@type": "FAQPage",
    "@id": `${pageUrl(path)}#faq`,
    mainEntity: faqs.map(([q, a]) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: plain(a) },
    })),
  };
}

function jsonLd(graph, indent = "  ") {
  const body = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }, null, 2)
    .split("\n")
    .map((line) => indent + line)
    .join("\n");
  return body;
}

/* ---------- Shared markup ---------- */

const HERO_SIZES = "(max-width: 900px) calc(100vw - 40px), (min-width: 1600px) 35vw, 560px";

// Hero photographs, one per kind of page, in place of the chalk photo (the homepage and the
// egg prices page keep the photo). The files come from infra/build-page-pictures.py; bump PIC_V
// when one changes. Pages without one show the free range photo.
const PIC_V = "1";
const PICTURES = {
  delivery: "Brown eggs in a paper tray, seen up close in soft daylight",
  suburbs: "Sydney suburbs seen from above at dusk",
  bulk: "A café table seen from above with two omelettes, bread and coffee",
};
const pictureSrcset = (name, ext) =>
  [640, 928, 1536].map((w) => `assets/pictures/${name}-${w}.${ext}?v=${PIC_V} ${w}w`).join(", ");
const heroSrcset = (ext) =>
  [640, 928, FR_PIC_PX].map((w) => `assets/pictures/free-range-${w}.${ext}?v=${FR_PIC_V} ${w}w`).join(", ");
const perEgg = (price, eggs) => Math.round((price / eggs) * 100);

const META_PIXEL = `  <script>
  !function(f,b,e,v,n,t,s)
  {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
  n.callMethod.apply(n,arguments):n.queue.push(arguments)};
  if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
  n.queue=[];t=b.createElement(e);t.async=!0;
  t.src=v;s=b.getElementsByTagName(e)[0];
  s.parentNode.insertBefore(t,s)}(window,document,'script',
  'https://connect.facebook.net/en_US/fbevents.js');
  fbq('init', '2008953469766472');
  fbq('track', 'PageView');
  </script>
  <noscript><img height="1" width="1" style="display:none"
  src="https://www.facebook.com/tr?id=2008953469766472&ev=PageView&noscript=1"
  alt="" /></noscript>`;

function head({ path, title, description, graph, index = true, hero = true, early = "" }) {
  const url = pageUrl(path);
  const robots = index
    ? "index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1"
    : "noindex, follow";
  // 404.html is served at any missing path, so its assets need absolute URLs.
  const a = (p) => (index ? p : `/${p}`);
  return `<!doctype html>
<html lang="en-AU">
<head>
  <meta charset="utf-8">${early ? `\n${early}` : ""}
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <meta name="format-detection" content="telephone=no">
  <title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="${robots}">
  <meta name="theme-color" content="#faf7f0">
  <meta name="geo.region" content="AU-NSW">
  <meta name="geo.placename" content="Sydney">

  <meta property="og:type" content="website">
  <meta property="og:site_name" content="YOLKO">
  <meta property="og:locale" content="en_AU">
  <meta property="og:title" content="${esc(title)}">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:image" content="${SHARE_IMG}">
  <meta property="og:image:type" content="image/jpeg">
  <meta property="og:image:width" content="${SHARE_IMG_PX}">
  <meta property="og:image:height" content="${SHARE_IMG_PX}">
  <meta property="og:image:alt" content="${esc(HERO_ALT)}">
  <meta property="og:url" content="${url}">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(title)}">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${SHARE_IMG}">
  <meta name="twitter:image:alt" content="${esc(HERO_ALT)}">
${index ? `\n  <link rel="canonical" href="${url}">` : ""}
  <link rel="sitemap" type="application/xml" href="/sitemap.xml">
${iconLinks(a).map((l) => `  ${l}`).join("\n")}
  <link rel="preload" as="font" type="font/woff2" href="${a("assets/fonts/LDIoaomQNQcsA88c7O9yZ4KMCoOg4Ko20yw.woff2")}" crossorigin>${PICTURES[hero] ? `
  <link rel="preload" as="image" type="image/webp" imagesrcset="${pictureSrcset(hero, "webp")}" imagesizes="${HERO_SIZES}" fetchpriority="high">` : hero ? `
  <link rel="preload" as="image" type="image/webp" imagesrcset="${heroSrcset("webp")}" imagesizes="${HERO_SIZES}" fetchpriority="high">` : ""}
  <link rel="stylesheet" href="${a(`assets/fonts.css?v=${FONTS_V}`)}">
  <link rel="stylesheet" href="${a(`styles-modern.css?v=${CSS_V}`)}">

  <script type="application/ld+json">
${jsonLd(graph)}
  </script>

${META_PIXEL}
</head>`;
}

// Fills in the Saturday a new order goes to (Sydney time): this week until Thursday night,
// then the week after. Without JS the bar still says "Saturday delivery".
const NEXT_RUN_SCRIPT = `  <script>
  (function () {
    var el = document.querySelector("[data-next-run]");
    if (!el || !window.Intl) return;
    try {
      var parts = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", year: "numeric", month: "numeric", day: "numeric", weekday: "short" }).formatToParts(new Date());
      var get = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; };
      var dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
      // Orders close Thursday night, so from Friday the next run is the Saturday after.
      var ahead = 6 - dow + (dow >= 5 ? 7 : 0);
      var d = new Date(Date.UTC(+get("year"), +get("month") - 1, +get("day")) + ahead * 864e5);
      var mon = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()];
      el.innerHTML = "Next delivery <b>Saturday " + d.getUTCDate() + " " + mon + ", 6am to 12pm</b>.";
    } catch (e) {}
  })();
  </script>`;

const ANNOUNCE = `  <div class="announce">
    <p><span class="announce-dot" aria-hidden="true"></span><span data-next-run>Saturday delivery, <b>6am to 12pm</b>.</span><span class="announce-more"> Order by Thursday night.</span></p>
  </div>
${NEXT_RUN_SCRIPT}`;

const NAV = [
  ["Delivery", "/egg-delivery-sydney"],
  ["Suburbs", "/egg-delivery-areas"],
  ["Cafés", "/cafes"],
  ["Questions", "#faq"],
];

const NO_FAQ = new Set(["/404", "/privacy", "/terms", "/data-deletion", "/egg-delivery-sydney", "/egg-delivery-areas"]);

function navLinks(path, indent) {
  return NAV.map(([label, href]) => {
    // The 404 page, the three plain pages and the Delivery and Suburbs pages have no FAQ of
    // their own (on those two every answer is already on the page).
    if (href === "#faq" && NO_FAQ.has(path)) href = "/#faq";
    const current = href === path ? ' aria-current="page"' : "";
    return `${indent}<a href="${href}"${current}>${label}</a>`;
  }).join("\n");
}

// Phones and tablets hide the row of links (under 901px), so the same links sit behind a round
// button beside Order now. It is a <details>, so it opens before any script has loaded; the
// script only closes it again: on a tap outside (the dimmed page is the <details> itself, so a
// click whose target is the <details> counts as outside), on Escape, after a link, on a wide screen.
function menu(path) {
  return `        <details class="menu">
          <summary aria-label="Menu"><span class="menu-icon" aria-hidden="true"></span></summary>
          <nav class="menu-panel" aria-label="Menu">
${navLinks(path, "            ")}
          </nav>
        </details>
        <script>(function(){var m=document.currentScript.previousElementSibling;if(!m||m.tagName!=="DETAILS")return;var shut=function(){m.open=false};document.addEventListener("click",function(e){if(m.open&&(e.target===m||!m.contains(e.target)))shut()});document.addEventListener("keydown",function(e){if(e.key==="Escape"&&m.open){shut();m.querySelector("summary").focus()}});m.addEventListener("click",function(e){if(e.target.closest&&e.target.closest("a"))shut()});if(window.matchMedia){var q=matchMedia("(min-width: 901px)");var f=function(){if(q.matches)shut()};if(q.addEventListener)q.addEventListener("change",f);else if(q.addListener)q.addListener(f)}})();</script>`;
}

function header(path) {
  return `${ANNOUNCE}

  <header class="topbar">
    <div class="wrap topbar-inner">
${BRAND_HEADER("/")}
      <nav class="topnav" aria-label="Main navigation">
${navLinks(path, "        ")}
      </nav>
      <div class="topbar-actions">
        <a class="btn btn-solid btn-small" href="/#order">Order now</a>
${menu(path)}
      </div>
    </div>
  </header>`;
}

// The third fact is the weekly order, which makes delivery free (free range packs repeat since
// 2 Dec 2026). Without weekly orders it is the room the hens have, as printed on the pack.
const HERO_FACTS = `          <ul class="hero-facts">
            <li><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>Saturday 6am to 12pm</li>
            <li><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 6.5h11v10h-11zM13.5 10h4l3.5 3.5v3h-7.5z"/><circle cx="6.5" cy="17.5" r="2"/><circle cx="17" cy="17.5" r="2"/></svg>$${PRICE.delivery} delivery</li>
            <li><svg viewBox="0 0 24 24" aria-hidden="true">${WEEKLY
    ? '<path d="M17 2.5 20.5 6 17 9.5M3.5 11.5V10a4 4 0 0 1 4-4h13M7 21.5 3.5 18 7 14.5M20.5 12.5V14a4 4 0 0 1-4 4h-13"/></svg>Free on weekly orders'
    : '<path d="M4.5 20.5c0-9 6-15.5 15-16 .5 9.5-6 16-15 16zM4.5 20.5 13 12"/></svg>1,500 hens a hectare'}</li>
          </ul>`;

// No trail of links above the heading: Kanna found "Home / Egg delivery Sydney / Delivery areas"
// confusing beside the menu's own names. Search engines still get it as BreadcrumbList data.
function heroSection({ h1, sub, cta = "Order now", ctaHref = "/#order", secondary, alt, picture }) {
  // `picture` names a page picture in PICTURES; without one the hero shows the free range photo.
  const shown = picture
    ? `<picture class="showcase-photo is-active">
              <source type="image/webp" srcset="${pictureSrcset(picture, "webp")}" sizes="${HERO_SIZES}">
              <img src="assets/pictures/${picture}-1536.jpg?v=${PIC_V}" srcset="${pictureSrcset(picture, "jpg")}" sizes="${HERO_SIZES}" width="1536" height="1536" fetchpriority="high" decoding="async" alt="${esc(alt || PICTURES[picture])}">
            </picture>`
    : `<picture class="showcase-photo is-active">
              <source type="image/webp" srcset="${heroSrcset("webp")}" sizes="${HERO_SIZES}">
              <img src="assets/pictures/free-range-928.jpg?v=${FR_PIC_V}" srcset="${heroSrcset("jpg")}" sizes="${HERO_SIZES}" width="${FR_PIC_PX}" height="${FR_PIC_PX}" fetchpriority="high" decoding="async" alt="${esc(alt || HERO_ALT)}">
            </picture>`;
  return `    <section class="hero">
      <div class="wrap hero-grid">
        <div class="hero-copy">
          <h1>${h1}</h1>
          <p class="hero-sub">${sub}</p>
          <div class="hero-cta">
            <a class="btn btn-solid btn-lg" href="${ctaHref}">${cta}</a>${secondary ? `
            <a class="btn btn-ghost btn-lg" href="${secondary[1]}"${secondary[1].startsWith("http") ? ' target="_blank" rel="noopener noreferrer"' : ""}>${secondary[0]}</a>` : ""}
          </div>
${HERO_FACTS}
        </div>
        <div class="hero-showcase">
          <div class="showcase-card">
            ${shown}
          </div>
        </div>
      </div>
    </section>`;
}

function sectionHead(title, sub, id) {
  return `        <header class="section-head">
          <h2${id ? ` id="${id}"` : ""}>${title}</h2>${sub ? `
          <p>${sub}</p>` : ""}
        </header>`;
}

// Suburb pages leave this out: the hero facts say the same, and less shared text keeps each page its own.
function timeline(title, steps, sub = "One delivery run a week keeps the price low. Here is how it goes.") {
  return `    <section id="how" class="how" aria-labelledby="how-title">
      <div class="wrap">
${sectionHead(title, sub, "how-title")}
        <ol class="timeline">
${steps.map(([when, t, d]) => `          <li>
            <span class="tl-when">${when}</span>
            <h3>${t}</h3>
            <p>${d}</p>
          </li>`).join("\n")}
        </ol>
      </div>
    </section>`;
}

// The homepage's three steps, in the homepage's words: this is the page about delivery, so it
// says how to change an order and what happens at an apartment.
const DELIVERY_STEPS = [
  ["By Thursday night", "Order online", "Pick two packs, three packs or a full box of nine, and pay by card."],
  ["Straight away", "Get your receipt", `We email your order and receipt as soon as you pay. Need a change? Reply to that email or ${CONTACT_WORDS}.`],
  ["Saturday, 6am to 12pm", "Eggs at your door", "We bring your eggs to your door. Live in an apartment? Add your unit number and we will message you if we need to be let in."],
];

// The weekly order in the Prices section: the order form's own switch (Once, Weekly,
// Fortnightly) sits in the section's head, and it says what delivery costs, so the line under
// the heading does not. Picking Weekly or Fortnightly turns each Order button into Subscribe,
// the word the order form's own button uses, and sends it to the form with that pick
// (/?b=tray2&repeat=1#order, see app.js). PRICE_OFTEN_SCRIPT does that; without it every
// button orders once. The footer's "Weekly orders" link opens the form with Weekly picked.
const WEEKLY_ORDER_HREF = "/?repeat=1#order";
const PRICE_OFTEN = [["Once", `$${PRICE.delivery} delivery`], ["Weekly", "Free delivery"], ["Fortnightly", "Free delivery"]];

function priceCards(title, sub = "18 free range eggs in every pack.") {
  const cards = ["pack2", "pack3", "box"].map((k) => {
    const p = PACKS[k];
    return `          <li>
            <h3>${p.name}</h3>
            <p class="pc-meta">${p.eggs} eggs · ${perEgg(p.price, p.eggs)}¢ an egg</p>
            <div class="pc-row">
              <span class="pc-price">$${p.price}</span>
              <a class="btn btn-solid btn-small" href="/?b=${p.key}#order" data-pack="${p.key}" data-pack-name="${p.name.toLowerCase()}" aria-label="Order ${p.name.toLowerCase()}">Order</a>
            </div>
          </li>`;
  }).join("\n");
  const often = PRICE_OFTEN.map(([name, what], i) => `            <label class="bundle-opt">
              <input type="radio" name="often" value="${i}" autocomplete="off"${i ? "" : " checked"}>
              <span class="bo-name">${name}</span>
              <span class="bo-sub">${what}</span>
            </label>`).join("\n");
  // Without weekly orders the head says what delivery costs, which the switch said before.
  return `    <section class="band" aria-labelledby="prices-title">
      <div class="wrap">
        <header class="section-head price-head">
          <div>
            <h2 id="prices-title">${title}</h2>
            <p>${WEEKLY ? sub : `${sub} Delivery is $${PRICE.delivery}.`}</p>
          </div>${WEEKLY ? `
          <fieldset class="picker price-often" data-price-often>
            <legend class="sr-only">How often</legend>
${often}
          </fieldset>` : ""}
        </header>
        <ul class="price-cards">
${cards}
        </ul>
      </div>
    </section>`;
}

// The switch in the Prices head. It runs again when a page comes back from the back button,
// where the browser may have kept the last pick.
const PRICE_OFTEN_SCRIPT = `  <script>
  (function () {
    var often = document.querySelector("[data-price-often]");
    if (!often) return;
    function sync() {
      var on = often.querySelector("input:checked");
      var n = on ? Number(on.value) : 0;
      often.querySelectorAll(".bundle-opt").forEach(function (o) {
        o.classList.toggle("is-picked", o.querySelector("input") === on);
      });
      document.querySelectorAll(".price-cards [data-pack]").forEach(function (a) {
        var name = a.getAttribute("data-pack-name");
        a.href = "/?b=" + a.getAttribute("data-pack") + (n ? "&repeat=" + n : "") + "#order";
        a.textContent = n ? "Subscribe" : "Order";
        a.setAttribute("aria-label", n ? "Subscribe to " + name + (n === 1 ? " weekly" : " fortnightly") : "Order " + name);
      });
    }
    often.addEventListener("change", sync);
    window.addEventListener("pageshow", sync);
    sync();
  })();
  </script>
`;

function mapFigure() {
  const labels = MAP.labels
    .map((l) => `              <span class="map-label" style="left:${l.x}%;top:${l.y}%">${l.name}</span>`)
    .join("\n");
  return `          <figure class="coverage-map">
            <div class="map-frame" aria-hidden="true">
              <img src="/assets/coverage-map.svg?v=${MAP_V}" width="${MAP.width}" height="${MAP.height}" loading="lazy" decoding="async" alt="">
${labels}
            </div>
            <figcaption><span class="map-key">We deliver</span><span class="map-key off">Too far for now</span></figcaption>
          </figure>`;
}

function suburbCheck(id) {
  return `            <form class="suburb-check" action="/egg-delivery-areas" method="get" role="search">
              <label class="sr-only" for="${id}">Suburb or postcode</label>
              <input id="${id}" name="q" type="search" inputmode="search" autocomplete="off" placeholder="Suburb or postcode">
              <button class="btn btn-ink" type="submit">Check</button>
            </form>`;
}

// The suburbs page writes its own card (the search and its matches beside the map), with the
// A to Z fold under it.
function mapPanel(title, text, extra = "") {
  return `    <section class="areas" aria-labelledby="map-title">
      <div class="wrap">
        <div class="areas-panel">
          <div class="areas-copy">
            <h2 id="map-title">${title}</h2>
            <p>${text}</p>
${extra}
          </div>
${mapFigure()}
        </div>
      </div>
    </section>`;
}

const CONTACT_ROW = `          <div class="contact-row">${WHATSAPP ? `
            <a class="btn btn-ink btn-small" href="${WHATSAPP}" target="_blank" rel="noopener noreferrer">WhatsApp us</a>
            <a class="btn btn-ghost btn-small" href="mailto:${EMAIL}">Email</a>` : `
            <a class="btn btn-ink btn-small" href="mailto:${EMAIL}">Email us</a>`}
          </div>`;

function faqSection(title, faqs) {
  const items = faqs.map(([q, a], i) => `          <details${i === 0 ? " open" : ""}>
            <summary>${q}</summary>
            <p>${a}</p>
          </details>`);
  return `    <section id="faq" class="faq" aria-labelledby="faq-title">
      <div class="wrap faq-layout">
        <div class="faq-intro">
          <h2 id="faq-title">${title}</h2>
          <p>Can't find your answer? Message us.</p>
${CONTACT_ROW}
        </div>
        <div class="faq-grid">
${items.join("\n")}
        </div>
      </div>
    </section>`;
}

// "Thursday night" stays on one line: the lede wraps into even lines, and it must not end one
// on "Thursday".
function ctaBand(title, text, secondary, primary = ["Order now", "/#order"]) {
  return `    <section class="cta-band">
      <div class="wrap">
        <div class="cta-panel">
          <div>
            <h2>${title.replace("Saturday", '<span class="brush">Saturday</span>')}</h2>
            <p>${text.replace("Thursday night", "Thursday&nbsp;night")}</p>
          </div>
          <div class="hero-cta">
            <a class="btn btn-ink btn-lg" href="${primary[1]}">${primary[0]}</a>${secondary ? `
            <a class="btn btn-ghost btn-lg" href="${secondary[1]}"${secondary[1].startsWith("http") ? ' target="_blank" rel="noopener noreferrer"' : ""}>${secondary[0]}</a>` : ""}
          </div>
        </div>
      </div>
    </section>`;
}

function chips(items, current) {
  return items
    .map(([label, href, cls]) => {
      const c = cls ? ` class="${cls}"` : "";
      if (!href) return `          <li${c}>${label}</li>`;
      const cur = href === current ? ' aria-current="page"' : "";
      return `          <li${c}><a href="${href}"${cur}>${label}</a></li>`;
    })
    .join("\n");
}

const DELIVERY_PAGES = [
  ...SUBURB_PAGES.map((s) => [s.name, suburbPath(s)]),
  ["All suburbs", "/egg-delivery-areas"],
];

function footer(path) {
  const cur = (href) => (href === path ? ' aria-current="page"' : "");
  return `  <footer class="foot">
    <div class="wrap">
      <div class="foot-grid">
        <div class="foot-brand-col">
${BRAND_FOOTER("/", "YOLKO home")}
          <p class="foot-tag">Free range eggs, delivered across Sydney every Saturday morning.</p>
        </div>
        <nav class="foot-col" aria-label="Shop">
          <p class="foot-h">Shop</p>
          <a href="/#order">Order eggs</a>
${WEEKLY ? `          <a href="${WEEKLY_ORDER_HREF}">Weekly orders</a>
` : ""}          <a href="/cafes"${cur("/cafes")}>Cafés and restaurants</a>
          <a href="${PRICES_PATH}"${cur(PRICES_PATH)}>Egg prices</a>
        </nav>
        <nav class="foot-col" aria-label="Delivery">
          <p class="foot-h">Delivery</p>
          <a href="/egg-delivery-sydney"${cur("/egg-delivery-sydney")}>Egg delivery Sydney</a>
          <a href="/egg-delivery-areas"${cur("/egg-delivery-areas")}>All suburbs</a>
        </nav>
        <nav class="foot-col" aria-label="Help">
          <p class="foot-h">Help</p>
          <a href="${NO_FAQ.has(path) ? "/#faq" : "#faq"}">Questions</a>
          <a href="mailto:${EMAIL}">${EMAIL}</a>${WHATSAPP ? `
          <a href="${WHATSAPP}" target="_blank" rel="noopener noreferrer">WhatsApp</a>` : ""}
        </nav>
      </div>
      <div class="foot-bottom">
        <p>&copy; 2026 YOLKO · Sydney NSW</p>
        <nav class="foot-legal" aria-label="Legal">
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </nav>
      </div>
    </div>
  </footer>`;
}

function mobileCta(line, pack = "pack2") {
  const p = PACKS[pack];
  return `  <div class="mobile-cta show">
    <div class="mobile-cta-text">
      <strong>${p.eggs} free range eggs · $${p.price}</strong>
      <span>${line}</span>
    </div>
    <a class="btn btn-solid btn-small" href="/?b=${p.key}#order">Order</a>
  </div>`;
}

// Shades the header once the page scrolls, and slides the phone order bar in
// after the hero's own Order button has scrolled away (without JS it always shows).
// It tucks away again at the closing band, which has its own Order button, so it
// never sits over the footer. A page without that button (the egg prices page) marks the
// block the bar waits for with data-order-bar-after.
const TOPBAR_SCRIPT = `  <script>
  (function () {
    var bar = document.querySelector(".topbar");
    var cta = document.querySelector(".mobile-cta");
    var heroCta = document.querySelector(".hero .hero-cta, [data-order-bar-after]");
    var end = document.querySelector(".cta-band, .foot");
    function sync() {
      if (bar) bar.classList.toggle("scrolled", window.scrollY > 8);
      if (cta && heroCta) {
        var show = heroCta.getBoundingClientRect().bottom < 0 && !(end && end.getBoundingClientRect().top < window.innerHeight);
        cta.classList.toggle("show", show);
        cta.inert = !show;
      }
    }
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    window.addEventListener("resize", sync);
  })();
  </script>`;

// The visit log (track.js): every page a person can land on loads it, so a second page shows up
// against the same visit. The 404 page does not, since robots probing for old addresses land there.
const TRACK_SCRIPT = `
  <script src="track.js?v=4" defer></script>`;

function page({ path, title, description, graph, index, hero, body, mobile, pack, scripts = "", early = "" }) {
  return `${head({ path, title, description, graph, index, hero, early })}
<body class="local">
${header(path)}
${body}

${mobile ? mobileCta(mobile, pack) + "\n\n" : ""}${footer(path)}

${scripts}${body.includes("data-price-often") ? PRICE_OFTEN_SCRIPT : ""}${TOPBAR_SCRIPT}${index === false ? "" : TRACK_SCRIPT}
</body>
</html>
`;
}

/* ---------- Pages ---------- */

const PRICE_FAQ = `<strong>$${PRICE.pack2}</strong> for two packs of 18, <strong>$${PRICE.pack3}</strong> for three packs, <strong>$${PRICE.box}</strong> for a full box of ${BOX_PACKS} packs (${PACKS.box.eggs} eggs). Delivery is <strong>$${PRICE.delivery}</strong> flat${WEEKLY ? ", or free on weekly and fortnightly orders" : ""}.`;
const EGGS_FAQ = "We source our free range eggs from a family farm in the NSW Central West that keeps 1,500 hens per hectare. Each pack holds 18 eggs and weighs 1&nbsp;kg.";

function suburbPage(s) {
  const path = suburbPath(s);
  const title = `Egg Delivery ${s.name} ${s.postcode} | 36 Free Range Eggs $${PRICE.pack2} | YOLKO`;
  const description = `Free range eggs delivered to ${s.name} ${s.postcode} every Saturday morning. Two 1 kg packs (36 eggs) $${PRICE.pack2}, flat $${PRICE.delivery} delivery. Order by Thursday night.`;
  const trail = [["Home", "/"], ["Egg delivery Sydney", "/egg-delivery-sydney"], [s.name, path]];
  const near = nearestCovered(s);
  const faqs = [
    [`Do you deliver eggs to ${s.name}?`, `Yes. ${s.name} ${s.postcode} is in our Saturday delivery area, and so are ${s.nearby[0]} and ${s.nearby[1]}. We check your address before you pay.`],
    ["When will my eggs arrive?", "Saturday, between 6am and 12pm. Order by Thursday night."],
    ["How much does it cost?", PRICE_FAQ],
    s.faq,
    ["What eggs are they?", EGGS_FAQ],
  ];
  const service = {
    "@type": "Service",
    "@id": `${pageUrl(path)}#service`,
    name: `Egg delivery in ${s.name}`,
    serviceType: "Egg delivery",
    provider: { "@id": `${SITE}/#business` },
    areaServed: {
      "@type": "Place",
      name: `${s.name} NSW ${s.postcode}`,
      address: { "@type": "PostalAddress", addressLocality: s.name, postalCode: s.postcode, addressRegion: "NSW", addressCountry: "AU" },
    },
    offers: { "@type": "Offer", price: PRICE.delivery.toFixed(2), priceCurrency: "AUD", description: "Flat Saturday delivery fee" },
  };
  const graph = [
    webPage(path, `Egg delivery in ${s.name}`, description),
    breadcrumbs(path, trail),
    service,
    faqPage(path, faqs),
    BUSINESS_REF,
  ];
  const nearList = near.map((x) => {
    const own = SUBURB_PAGES.find((o) => o.name === x.name);
    const label = `${x.name} <small>${x.postcodes.join(", ")}</small>`;
    return `            <li>${own ? `<a href="${suburbPath(own)}">${label}</a>` : label}</li>`;
  }).join("\n");
  const body = `  <main>
${heroSection({
    h1: `Egg delivery in ${s.name}`,
    sub: `36 free range eggs in two 1&nbsp;kg packs for <strong>$${PRICE.pack2}</strong>, at your door in ${s.name} on Saturday morning. Delivery is $${PRICE.delivery} flat.`,
    secondary: [`Suburbs near ${s.name}`, "#nearby"],
    picture: "suburbs",
    alt: `${PICTURES.suburbs}: we deliver to ${s.name}`,
  })}

    <section class="band band-first">
      <div class="wrap local-row local-near">
        <div class="panel">
          <h2>Delivering in ${s.name}</h2>
          <p>${s.local}</p>
        </div>
        <div class="panel" id="nearby">
          <h2>Suburbs near ${s.name}</h2>
          <p>The ${near.length} closest suburbs we cover. Same Saturday delivery, same $${PRICE.delivery} fee.</p>
          <ul class="areas-list">
${nearList}
            <li class="chip-strong"><a href="/egg-delivery-areas">All suburbs</a></li>
          </ul>
        </div>
      </div>
      <div class="wrap">
        <p class="local-nearby-label">More delivery pages</p>
        <ul class="local-siblings">
${chips([["Sydney", "/egg-delivery-sydney"], ...DELIVERY_PAGES.slice(0, -1).filter(([, h]) => h !== path)])}
        </ul>
      </div>
    </section>

${priceCards(`Egg prices in ${s.name}`, `18 free range eggs in every pack, delivered to ${s.name}.`)}

${faqSection(`${s.name} delivery questions`, faqs)}

${ctaBand(`Eggs in ${s.name} this Saturday`, `Order by Thursday night. Delivery is $${PRICE.delivery} flat.`)}
  </main>`;
  return page({ path, title, description, graph, hero: "suburbs", body, mobile: `Saturday delivery to ${s.name}` });
}

function sydneyPage() {
  const path = "/egg-delivery-sydney";
  const title = `Egg Delivery Sydney | 36 Free Range Eggs $${PRICE.pack2} | YOLKO`;
  const description = `Free range eggs delivered across Sydney every Saturday morning. Two 1 kg packs (36 eggs) $${PRICE.pack2}, flat $${PRICE.delivery} delivery within 45 km. Order online with YOLKO.`;
  const trail = [["Home", "/"], ["Egg delivery Sydney", path]];
  const list = {
    "@type": "ItemList",
    "@id": `${pageUrl(path)}#suburbs`,
    name: "Suburb egg delivery pages",
    itemListElement: SUBURB_PAGES.map((s, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: `Egg delivery ${s.name}`,
      url: pageUrl(suburbPath(s)),
    })),
  };
  // No Questions section here: when, where, how much and how to order are each said once, in
  // the steps, the map card and the prices, so a list of questions only repeated the page.
  const graph = [webPage(path, "Egg delivery in Sydney", description), breadcrumbs(path, trail), list, BUSINESS_REF];
  // The suburb pages are linked from the map card, under the search, as chips: the same card
  // the homepage has.
  const popular = `            <ul class="chips" id="suburbs">
${SUBURB_PAGES.map((s) => `              <li><a href="${suburbPath(s)}">${s.name}</a></li>`).join("\n")}
              <li class="chip-strong"><a href="/egg-delivery-areas">See all suburbs</a></li>
            </ul>`;
  const body = `  <main>
${heroSection({
    h1: "Egg delivery across Sydney",
    sub: `36 free range eggs in two 1&nbsp;kg packs for <strong>$${PRICE.pack2}</strong>, delivered on Saturday morning to nearly 700 suburbs.`,
    secondary: ["Check your suburb", "#map-title"],
    picture: "delivery",
  })}

${timeline("How Saturday delivery works", DELIVERY_STEPS, "One delivery run a week keeps the price low.")}

${mapPanel("We deliver to nearly 700 Sydney suburbs", "From Parramatta and Liverpool to Hornsby, Chatswood, Bondi and Cronulla.", `${suburbCheck("map-q")}\n${popular}`)}

${priceCards("Prices")}

${ctaBand("Free range eggs this Saturday", `Order by Thursday night. Delivery is $${PRICE.delivery} flat.`)}
  </main>`;
  return page({ path, title, description, graph, hero: "delivery", body, mobile: `Saturday delivery · $${PRICE.delivery}` });
}

// The cafés page replaced the bulk eggs page on 5 Dec 2026 (Kanna: "redesign this page for cafe's
// and restaurants seperate page instead of this bulk egg page ... dont reveal any prices to
// anybody ... put the prices for each customer seperately"). The page itself names no egg price:
// it says what we deliver, how weekly orders work and asks each café for its details ("Get your
// price"). A café's own link, /cafes?c=<token>, made in Admin > Cafés, opens the same page with
// that café's prices and an order form fetched from /api/trade, and its orders go through
// /api/buy-now at those prices. Delivery is the shop's: $5 once, free on weekly orders.
const CAFE_PATH = "/cafes";
const CAFE_MAX = 10;
// What a café can order, as the page describes it: one card and one photo for each kind, its two
// sizes under it. The prices exist only behind each café's link. Every photo is a real
// photograph of brown eggs on 30-egg cardboard trays, what a café box holds (Kanna: "dozen eggs /
// cardboard tray eggs"; she turned down a bowl, a tight side view and trays seen flat from
// above). They are not photos of YOLKO's own eggs, so nothing may caption them as such.
// - cafe-box (the first screen): six trays of 30 stacked on a carton, "UP" arrows on the boxes.
//   Pexels 11750605 by Yuen Tou Zan; the carton was blue and is recoloured to plain cardboard.
// - cafe-cage, cafe-free-range: two crops of one market stall in Melbourne, kraft trays for cage
//   and grey trays for free range. Pexels 38912506 by Joolsmagools.
// Pexels licence: free for a shop to use and change, no credit needed. Sources and masters:
// /mnt/project-files/site/cafes-redesign/photos/SOURCES.txt. Bump CAFE_PIC_V when one changes.
const CAFE_PIC_V = "3";
const CAFE_PIC_SIZES = "(min-width: 1240px) 560px, (min-width: 760px) calc(50vw - 60px), calc(100vw - 40px)";
const cafePicSrcset = (name, ext, widths = [640, 1120]) => widths.map((w) => `assets/pictures/${name}-${w}.${ext}?v=${CAFE_PIC_V} ${w}w`).join(", ");
const CAFE_BOX_WIDTHS = [640, 1120, 1600];
const CAFE_BOX_SIZES = "(min-width: 1600px) 36vw, (min-width: 900px) 46vw, calc(100vw - 3rem)";
const CAFE_BOX_ALT = "Six cardboard trays of brown eggs stacked on a carton";
const CAFE_EGGS = [
  {
    pic: "cafe-cage",
    title: "Cage eggs",
    alt: "Brown eggs on kraft cardboard trays of 30",
    sizes: [["600g", "For breakfasts, baking and batters."], ["700g", "Bigger eggs for poached, fried and eggs on the plate."]],
  },
  {
    pic: "cafe-free-range",
    title: "Free range eggs",
    alt: "Brown eggs on grey cardboard trays of 30",
    sizes: [["600g", "For baking and breakfasts on a free range menu."], ["700g", "The big free range egg for the plate."]],
  },
];
const cafeEggCard = (k) => `          <li class="cafe-kind">
            <picture>
              <source type="image/webp" srcset="${cafePicSrcset(k.pic, "webp")}" sizes="${CAFE_PIC_SIZES}">
              <img src="assets/pictures/${k.pic}-1120.jpg?v=${CAFE_PIC_V}" srcset="${cafePicSrcset(k.pic, "jpg")}" sizes="${CAFE_PIC_SIZES}" width="1120" height="840" loading="lazy" decoding="async" alt="${k.alt}">
            </picture>
            <div class="cafe-kind-body">
              <h3>${k.title}</h3>
              <dl class="cafe-sizes">
${k.sizes.map(([g, d]) => `                <div><dt>${g} <small>a dozen</small></dt><dd>${d}</dd></div>`).join("\n")}
              </dl>
            </div>
          </li>`;
const CAFE_ASK_EGGS = [["cage600", "Cage 600g"], ["cage700", "Cage 700g"], ["fr600", "Free range 600g"], ["fr700", "Free range 700g"], ["other", "Other sizes"]];
const CAFE_ASK_BOXES = ["1", "2", "3", "4", "5+"];

// Before anything else in <head>: a café's link token comes out of the address bar at once, so the
// Meta pixel and the visit log never see it. The page script reads it back from here. The first
// screen's photo is preloaded here too, since it is not one of the PICTURES heroes.
const CAFE_EARLY = `  <script>
  (function () {
    var m = /[?&]c=([a-f0-9]{32})(?:&|$)/.exec(location.search);
    if (!m) return;
    window.YOLKO_CAFE = m[1];
    try { sessionStorage.setItem("yolko-cafe", m[1]); } catch (e) {}
    try { history.replaceState(null, "", location.pathname + location.hash); } catch (e) {}
  })();
  </script>
  <link rel="preload" as="image" type="image/webp" imagesrcset="${cafePicSrcset("cafe-box", "webp", CAFE_BOX_WIDTHS)}" imagesizes="${CAFE_BOX_SIZES}" fetchpriority="high">`;

function cafesPage() {
  const path = CAFE_PATH;
  const title = "Wholesale Eggs for Cafés & Restaurants Sydney | YOLKO";
  const description = "Cage and free range eggs by the box of 15 dozen for Sydney cafés and restaurants. Your own price, delivery on Saturday morning, and weekly orders you can skip, pause or cancel.";
  const trail = [["Home", "/"], ["Eggs for cafés", path]];
  // Questions the page does not already answer: the hero, the eggs, the steps and the form say
  // when, what, how weekly orders work and how to get a price.
  const faqs = [
    ["Why is there no price on this page?", "Every café gets its own price. Ask with Get your price above and we text you your prices and a link to order at them."],
    ["Can I get other sizes?", "Yes. Ask us on WhatsApp or by email for 500g or 800g eggs, or cage free."],
    ["How many boxes can I order?", `Up to ${CAFE_MAX} boxes an order, once or every week. For more, ${contactLink("message us on WhatsApp", "email us")}.`],
    ["Do I need a trade account?", "No account and no contract. You pay by card when you order."],
  ];
  // No price anywhere on this page, the shop's own price range included.
  const { priceRange: _retail, ...business } = BUSINESS_REF;
  const graph = [webPage(path, "Eggs for cafés and restaurants in Sydney", description), breadcrumbs(path, trail), faqPage(path, faqs), business];
  const manage = [
    ["Order confirmation", "An email as soon as you order, and another for every delivery after that."],
    ["Thursday heads up", "Each Thursday we email what is coming on Saturday and what we will charge, with a button to skip that week."],
    ["Pause or change", "Closed for a week or busier than usual? Pause the order, or change the eggs, how many and how often."],
    ["Cancel", "Cancel from your order page whenever you like. There is no contract and no fee."],
  ];
  const steps = [
    ["Tell us what you use", "The eggs, and about how many boxes a week."],
    ["We text you your prices", "With a link to your own order page. Nobody else sees them."],
    ["Order when it suits you", "Once, weekly or fortnightly. Pay by card, no contract."],
  ];
  const often = [[1, "Weekly"], [2, "Fortnightly"], [0, "Once"]]
    .map(([n, name], i) => `                  <label class="bundle-opt"><input type="radio" name="cbOften" value="${n}"${i ? "" : " checked"}><span class="bo-name">${name}</span></label>`).join("\n");
  const askEggs = CAFE_ASK_EGGS
    .map(([v, name]) => `                <label class="bundle-opt"><input type="checkbox" name="eggs" value="${v}"><span class="bo-name">${name}</span></label>`).join("\n");
  const askBoxes = CAFE_ASK_BOXES
    .map((v) => `                <label class="bundle-opt"><input type="radio" name="boxes" value="${v}"><span class="bo-name">${v}</span></label>`).join("\n");
  const field = (id, name, label, attrs = "") => `                <div class="field">
                  <label for="${id}">${label}</label>
                  <input id="${id}" name="${name}" type="text" ${attrs}>
                </div>`;
  const body = `  <main>
    <section class="cafe-hero" aria-labelledby="cafe-title">
      <div class="wrap">
        <div class="ch-panel">
          <div class="ch-copy">
            <h1 id="cafe-title">Eggs for cafés and restaurants</h1>
            <p class="ch-sub">Boxes of 15 dozen, cage or free range, at a price set for your café. Order once, or every week.</p>
            <div class="hero-cta">
              <a class="btn btn-solid btn-lg" href="#price">Get your price</a>
              <a class="btn btn-light btn-lg" href="#manage">How weekly works</a>
            </div>
${HERO_FACTS.replace(/^ {10}/gm, "            ")}
          </div>
          <figure class="ch-photo">
            <picture>
              <source type="image/webp" srcset="${cafePicSrcset("cafe-box", "webp", CAFE_BOX_WIDTHS)}" sizes="${CAFE_BOX_SIZES}">
              <img src="assets/pictures/cafe-box-1120.jpg?v=${CAFE_PIC_V}" srcset="${cafePicSrcset("cafe-box", "jpg", CAFE_BOX_WIDTHS)}" sizes="${CAFE_BOX_SIZES}" width="1120" height="1184" fetchpriority="high" decoding="async" alt="${CAFE_BOX_ALT}">
            </picture>
          </figure>
        </div>
      </div>
    </section>

    <section class="band cafe-yours" id="yours" aria-labelledby="yours-title" hidden>
      <div class="wrap">
        <div class="cafe-off" id="yours-off" hidden>
          <h2 id="yours-off-title">This price link has changed</h2>
          <p id="yours-off-text">Message us and we will send you a new one.</p>
          <a class="btn btn-ink" href="${WHATSAPP}" target="_blank" rel="noopener noreferrer">Message us on WhatsApp</a>
        </div>
        <header class="section-head yours-head" id="yours-on" hidden>
          <h2 id="yours-title">Prices for <span id="yours-name">your café</span></h2>
          <p>Only you see these prices, through this link. Delivery is free on weekly and fortnightly orders, and $${PRICE.delivery} on a one-off order.</p>
        </header>
        <form class="cafe-order" id="cb" hidden novalidate>
          <fieldset class="cb-cards" id="cb-sizes">
            <legend class="sr-only">Eggs</legend>
          </fieldset>
          <div class="co-grid">
            <div class="co-pick">
              <div class="co-row">
                <div class="co-q">
                  <p class="co-h" id="cb-qty-h">Boxes</p>
                  <div class="stepper co-qty" role="group" aria-labelledby="cb-qty-h">
                    <button type="button" class="step-btn" id="cb-minus" aria-label="One box fewer" disabled>−</button>
                    <output class="step-value" id="cb-qty">1</output>
                    <button type="button" class="step-btn" id="cb-plus" aria-label="One box more">+</button>
                  </div>
                </div>
                <fieldset class="co-q">
                  <legend class="co-h">How often</legend>
                  <div class="picker co-often" id="cb-often">
${often}
                  </div>
                </fieldset>
              </div>
              <div class="cb-details">
                <p class="co-h">Deliver to</p>
                <div class="order-fields">
${field("cb-name", "name", "Your name", 'autocomplete="name" placeholder="Full name" required').replace(/^ {16}/gm, "                  ")}
${field("cb-phone", "phone", "Mobile number", 'inputmode="numeric" autocomplete="tel" placeholder="0412 345 678" required').replace('type="text"', 'type="tel"').replace(/^ {16}/gm, "                  ")}
${field("cb-street", "deliveryStreet", "Street address", 'autocomplete="address-line1" placeholder="Shop 2, 10 Crown Street" required').replace(/^ {16}/gm, "                  ")}
                  <div class="field field-city">
                    <label for="cb-suburb">Suburb</label>
                    <input id="cb-suburb" name="deliverySuburb" type="text" autocomplete="address-level2" placeholder="Surry Hills" required>
                  </div>
                  <div class="field field-postcode">
                    <label for="cb-postcode">Postcode</label>
                    <input id="cb-postcode" name="deliveryPostcode" type="text" inputmode="numeric" maxlength="4" autocomplete="postal-code" placeholder="2010" required>
                  </div>
                  <div class="hp-field" aria-hidden="true">
                    <label for="cb-hp">Leave blank</label>
                    <input id="cb-hp" name="yolko_hp" type="text" tabindex="-1" autocomplete="off" inputmode="none">
                  </div>
                </div>
              </div>
            </div>
            <div class="co-sum">
              <p class="co-what" id="cb-what">1 box, every Saturday</p>
              <p class="co-price"><span class="bb-num"><span class="bb-cur">$</span><span id="cb-total">0</span></span><span class="co-per" id="cb-per">a week</span></p>
              <p class="co-eggs" id="cb-eggs">180 eggs · 15 dozen</p>
              <p class="co-when" id="cb-when">Free delivery. You pay for the first Saturday now, then we charge your card the Thursday night before each delivery.</p>
              <p class="cb-error" id="cb-error" role="alert" hidden></p>
              <button class="btn btn-ink btn-lg co-go" id="cb-go" type="submit">Pay and start weekly</button>
              <p class="cb-secure">You pay on Stripe's secure page.</p>
            </div>
          </div>
        </form>
      </div>
    </section>

    <section class="band cafe-eggs" id="eggs" aria-labelledby="eggs-title" data-public>
      <div class="wrap">
        <div class="cafe-intro">
${sectionHead("What we deliver", "Cage or free range, 600g or 700g a dozen. Every box is packed the same way.", "eggs-title")}
          <dl class="cafe-stats">
            <div><dt>In a box</dt><dd>15 dozen</dd></div>
            <div><dt>Trays of 30 eggs</dt><dd>6 trays</dd></div>
            <div><dt>Boxes an order</dt><dd>1 to ${CAFE_MAX}</dd></div>
          </dl>
        </div>
        <ul class="cafe-cards">
${CAFE_EGGS.map(cafeEggCard).join("\n")}
        </ul>
        <div class="cafe-area">
          <h3>Do we deliver to you?</h3>
          <div class="cafe-area-check">
            <form class="suburb-check" id="area-check" action="/egg-delivery-areas" method="get" role="search">
              <label class="sr-only" for="area-q">Suburb or postcode</label>
              <input id="area-q" name="q" type="search" inputmode="search" autocomplete="off" placeholder="Suburb or postcode">
              <button class="btn btn-ink" type="submit">Check</button>
            </form>
            <p class="area-status" id="area-status" role="status" aria-live="polite"></p>
          </div>
          <dl class="cafe-when">
            <div><dt>Next delivery</dt><dd data-next-sat>Saturday</dd></div>
            <div><dt>Orders close</dt><dd>Thursday night</dd></div>
          </dl>
        </div>
      </div>
    </section>

    <section class="band cafe-ask" id="price" aria-labelledby="price-title" data-public>
      <div class="wrap">
        <div class="ask-panel">
          <div class="ask-copy">
            <h2 id="price-title">Get your price</h2>
            <p>Every café pays its own price. Tell us what you use and we text it to you.</p>
            <ol class="ask-steps">
${steps.map(([t, d]) => `              <li><b>${t}</b><span>${d}</span></li>`).join("\n")}
            </ol>
          </div>
          <div class="ask-card">
            <form class="cafe-ask-form" id="ask" novalidate>
              <div class="order-fields">
${field("ask-business", "business", "Café or restaurant", 'autocomplete="organization" placeholder="Name of your business" required')}
${field("ask-name", "name", "Your name", 'autocomplete="name" placeholder="Full name" required')}
${field("ask-phone", "phone", "Mobile number", 'inputmode="numeric" autocomplete="tel" placeholder="0412 345 678" required').replace('type="text"', 'type="tel"')}
${field("ask-suburb", "suburb", "Suburb", 'autocomplete="address-level2" placeholder="Darlinghurst" required')}
                <div class="hp-field" aria-hidden="true">
                  <label for="ask-hp">Leave blank</label>
                  <input id="ask-hp" name="website" type="text" tabindex="-1" autocomplete="off" inputmode="none">
                </div>
              </div>
              <fieldset class="cafe-pick">
                <legend>Eggs you use</legend>
${askEggs}
              </fieldset>
              <fieldset class="cafe-pick cafe-pick-5">
                <legend>Boxes a week</legend>
${askBoxes}
              </fieldset>
              <div class="field field-area">
                <label for="ask-message">Anything else (optional)</label>
                <textarea id="ask-message" name="message" rows="3" maxlength="600" placeholder="Delivery times, other sizes"></textarea>
              </div>
              <p class="cb-error" id="ask-error" role="alert" hidden></p>
              <button class="btn btn-ink btn-lg cafe-ask-go" type="submit">Get my price</button>
            </form>
            <div class="cafe-thanks" id="ask-thanks" role="status" hidden>
              <h3>Thanks, we have it</h3>
              <p id="ask-thanks-text">We will text you your prices and your order link.</p>
            </div>
          </div>
        </div>
      </div>
    </section>

    <section class="band" id="manage" aria-labelledby="manage-title">
      <div class="wrap manage-grid">
        <div class="manage-copy">
${sectionHead("Skip, pause or cancel any time", "Every weekly order has its own page. The link is in each email we send you.", "manage-title")}
          <ol class="manage-list">
${manage.map(([t, d]) => `            <li><h3>${t}</h3><p>${d}</p></li>`).join("\n")}
          </ol>
        </div>
        <figure class="peek">
          <div class="peek-card" aria-hidden="true">
            ${logoReuse("peek-logo")}
            <div class="peek-sheet">
              <p class="peek-kicker" id="peek-kicker">Weekly order</p>
              <p class="peek-h">Next eggs <span data-next-sat>Saturday</span></p>
              <dl class="peek-facts">
                <div><dt>Your order</dt><dd><span id="peek-order">3 boxes of cage eggs, 700g</span><span id="peek-every">Every Saturday</span></dd></div>
                <div><dt>Card</dt><dd><span>Charged Thursday night<span data-next-thu></span></span><span>Free delivery</span></dd></div>
              </dl>
              <span class="peek-btn"><span>Skip <span data-next-sat>Saturday</span></span></span>
              <span class="peek-pair"><span class="peek-btn is-soft">Pause</span><span class="peek-btn is-soft">Change</span></span>
              <span class="peek-quiet">Cancel this order</span>
            </div>
          </div>
          <figcaption>Your order page: skip, pause, change or cancel in one tap.</figcaption>
        </figure>
      </div>
    </section>

${faqSection("Café and restaurant questions", faqs)}

${ctaBand("Eggs this Saturday", "Order by Thursday night for Saturday morning.", null, ["Get your price", "#price"])}
  </main>`;
  return page({ path, title, description, graph, hero: false, body, early: CAFE_EARLY, scripts: cafesScript() });
}

/**
 * The cafés page's own script: the next Saturday in its dates and the delivery check (the order
 * form's /api/delivery-check, which never gives a distance), the "Get your price" form
 * (/api/trade/request), and, behind a café's own link, its prices and its order form, which pays
 * through /api/buy-now with the link's token. Without the script the page still reads in full.
 */
function cafesScript() {
  return `  <script>
  (function () {
    var WA = ${JSON.stringify(WHATSAPP)};
    var MAX = ${CAFE_MAX};
    var $ = function (id) { return document.getElementById(id); };
    var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    var day = function (d) { return d.getUTCDate() + " " + MON[d.getUTCMonth()]; };
    // The Saturday a new order goes to, Sydney time: orders close Thursday night.
    var sat = null;
    try {
      var parts = new Intl.DateTimeFormat("en-AU", { timeZone: "Australia/Sydney", year: "numeric", month: "numeric", day: "numeric", weekday: "short" }).formatToParts(new Date());
      var get = function (t) { for (var i = 0; i < parts.length; i++) if (parts[i].type === t) return parts[i].value; };
      var dow = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(get("weekday"));
      sat = new Date(Date.UTC(+get("year"), +get("month") - 1, +get("day")) + (6 - dow + (dow >= 5 ? 7 : 0)) * 864e5);
    } catch (e) {}
    var SAT = sat ? "Saturday " + day(sat) : "Saturday";
    document.querySelectorAll("[data-next-sat]").forEach(function (el) { el.textContent = SAT; });
    if (sat) document.querySelectorAll("[data-next-thu]").forEach(function (el) { el.textContent = ", " + day(new Date(sat.getTime() - 2 * 864e5)); });
    var money = function (n) { return "$" + (Math.round(n * 100) % 100 ? n.toFixed(2) : String(Math.round(n))).replace(/\\B(?=(\\d{3})+(?!\\d))/g, ","); };
    var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); };
    var phoneOf = function (v) { return String(v || "").replace(/\\D/g, "").replace(/^61(?=4)/, "0"); };
    var spaced = function (p) { return p.length === 10 ? p.slice(0, 4) + " " + p.slice(4, 7) + " " + p.slice(7) : p; };
    function shout(el, text) {
      el.textContent = text || "";
      el.hidden = !text;
    }

    /* ---------- Do we deliver to you? ---------- */
    var check = $("area-check"), status = $("area-status"), q = $("area-q");
    function say(text, cls) {
      status.textContent = text;
      status.className = "area-status" + (cls ? " " + cls : "");
    }
    check.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = q.value.trim();
      if (!v) { say("Type a suburb or postcode.", "is-no"); q.focus(); return; }
      var pc = /^\\d{4}$/.test(v);
      say("Checking…", "");
      fetch("/api/delivery-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ street: "Address check", suburb: pc ? "" : v, postcode: pc ? v : "", city: "Sydney" }),
      })
        .then(function (r) { return r.json(); })
        .then(function (d) {
          if (d && d.ok && d.deliver) say("Yes, we deliver to " + (d.matchedSuburb || v) + ".", "is-yes");
          else say(d && d.code === "out_of_range"
            ? (d.matchedSuburb || v) + " is outside our delivery area for now."
            : "We couldn't find that suburb. Try its postcode.", "is-no");
        })
        .catch(function () { say("We couldn't check just now. Try again in a moment.", "is-no"); });
    });

    /* ---------- Get your price ---------- */
    var ask = $("ask"), askErr = $("ask-error");
    ask.addEventListener("submit", function (e) {
      e.preventDefault();
      var f = ask.elements;
      var data = {
        business: f.business.value.trim(),
        name: f.name.value.trim(),
        phone: phoneOf(f.phone.value),
        suburb: f.suburb.value.trim(),
        eggs: [].slice.call(ask.querySelectorAll('input[name="eggs"]:checked')).map(function (x) { return x.value; }),
        boxes: (ask.querySelector('input[name="boxes"]:checked') || {}).value || "",
        message: f.message.value.trim(),
        website: f.website.value,
      };
      var miss = data.business.length < 2 ? [f.business, "Add your café or restaurant's name."]
        : data.name.length < 2 ? [f.name, "Add your name."]
        : !/^0\\d{9}$/.test(data.phone) ? [f.phone, "Add a phone number we can text, like 0412 345 678."]
        : data.suburb.length < 2 ? [f.suburb, "Add your suburb."] : null;
      if (miss) { shout(askErr, miss[1]); miss[0].focus(); return; }
      shout(askErr, "");
      var go = ask.querySelector(".cafe-ask-go");
      go.disabled = true;
      fetch("/api/trade/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
        .then(function (res) {
          go.disabled = false;
          if (!res.ok) { shout(askErr, (res.d && res.d.error) || "That didn't go through. Try again, or message us on WhatsApp."); return; }
          $("ask-thanks-text").textContent = "We will text " + spaced(data.phone) + " your prices and your order link.";
          ask.hidden = true;
          $("ask-thanks").hidden = false;
        })
        .catch(function () { go.disabled = false; shout(askErr, "That didn't go through. Try again, or message us on WhatsApp."); });
    });

    /* ---------- A café's own link: its prices and its order ---------- */
    var tok = window.YOLKO_CAFE || null;
    if (!tok) { try { tok = sessionStorage.getItem("yolko-cafe"); } catch (e) {} }
    if (!tok || !/^[a-f0-9]{32}$/.test(tok)) return;
    var yours = $("yours");
    fetch("/api/trade?t=" + tok, { headers: { Accept: "application/json" } })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        yours.hidden = false;
        if (!d || !d.ok || !d.items || !d.items.length) {
          if (d && d.ok) {
            $("yours-off-title").textContent = "Ordering is paused for " + d.business;
            $("yours-off-text").textContent = "Message us and we will sort it out.";
          }
          $("yours-off").hidden = false;
          return;
        }
        show(d);
      })
      .catch(function () {});

    function show(d) {
      document.body.classList.add("is-cafe");
      $("yours-on").hidden = false;
      $("cb").hidden = false;
      $("yours-name").textContent = d.business;
      var items = d.items;
      // The page's buttons now lead to the order form, and the question about prices has its answer.
      document.querySelectorAll('a[href="#price"]').forEach(function (a) { a.href = "#yours"; a.textContent = "Order now"; });
      var why = document.querySelector("#faq details");
      if (why && /no price/.test(why.textContent)) {
        why.hidden = true;
        if (why.nextElementSibling) why.nextElementSibling.open = true;
      }
      var state = { key: items[0].key, qty: 1, often: 1 };
      var sizes = $("cb-sizes");
      // The café's prices are its egg picker: one card for each, with the photo of its kind.
      sizes.innerHTML = '<legend class="sr-only">Eggs</legend>' + items.map(function (it, i) {
        var pic = "/assets/pictures/" + (it.kind === "Free range" ? "cafe-free-range" : "cafe-cage") + "-sq-320.";
        return '<label class="cb-card"><input type="radio" name="cbSize" value="' + it.key + '"' + (i ? "" : " checked") + '>'
          + '<picture><source type="image/webp" srcset="' + pic + 'webp?v=${CAFE_PIC_V}"><img src="' + pic + 'jpg?v=${CAFE_PIC_V}" width="320" height="320" alt="" decoding="async"></picture>'
          + '<span class="cb-card-name">' + esc(it.name) + "<small>" + it.dozens + " dozen a box</small></span>"
          + '<span class="cb-card-price">' + money(it.price) + "<small>" + money(it.price / it.dozens) + " a dozen</small></span></label>";
      }).join("");
      var f = $("cb").elements, c = d.contact || {};
      if (c.name) f.name.value = c.name;
      if (c.phone && /^04/.test(c.phone)) f.phone.value = spaced(c.phone);
      if (c.street) f.deliveryStreet.value = c.street;
      if (c.suburb) f.deliverySuburb.value = c.suburb;
      if (c.postcode) f.deliveryPostcode.value = c.postcode;
      var item = function () { return items.filter(function (it) { return it.key === state.key; })[0] || items[0]; };
      function render() {
        var it = item(), n = state.qty, often = state.often;
        var words = n + " box" + (n === 1 ? "" : "es") + " of " + it.kind.toLowerCase() + " eggs, " + it.grams + "g";
        var total = it.price * n;
        $("cb-qty").textContent = n;
        $("cb-minus").disabled = n <= 1;
        $("cb-plus").disabled = n >= MAX;
        $("cb-what").textContent = words + ", " + (often === 1 ? "every Saturday" : often === 2 ? "every second Saturday" : SAT);
        $("cb-total").textContent = money(total).slice(1);
        $("cb-total").parentNode.classList.toggle("is-long", total >= 1000);
        $("cb-per").textContent = often === 1 ? "a week" : often === 2 ? "a fortnight" : "+ $" + d.delivery + " delivery";
        $("cb-eggs").textContent = (it.eggs * n).toLocaleString("en-AU") + " eggs · " + it.dozens * n + " dozen";
        $("cb-when").textContent = often
          ? "Free delivery. You pay for " + SAT + " now, then we charge your card the Thursday night before each delivery."
          : "One delivery, " + SAT + ".";
        $("cb-go").textContent = often ? "Pay " + money(total) + " and start " + (often === 2 ? "fortnightly" : "weekly") : "Pay " + money(total + d.delivery);
        $("peek-kicker").textContent = often === 2 ? "Fortnightly order" : "Weekly order";
        $("peek-order").textContent = words.charAt(0).toUpperCase() + words.slice(1);
        $("peek-every").textContent = often === 2 ? "Every second Saturday" : "Every Saturday";
      }
      sizes.addEventListener("change", function (e) { if (e.target.name === "cbSize") { state.key = e.target.value; render(); } });
      $("cb-often").addEventListener("change", function (e) { if (e.target.name === "cbOften") { state.often = Number(e.target.value) || 0; render(); } });
      $("cb-minus").addEventListener("click", function () { state.qty = Math.max(1, state.qty - 1); render(); });
      $("cb-plus").addEventListener("click", function () { state.qty = Math.min(MAX, state.qty + 1); render(); });
      render();

      var err = $("cb-error"), go = $("cb-go");
      $("cb").addEventListener("submit", function (e) {
        e.preventDefault();
        var body = {
          name: f.name.value.trim(),
          phone: phoneOf(f.phone.value),
          bundle: state.key,
          quantity: state.qty,
          repeat: state.often,
          fulfillment: "delivery",
          deliveryStreet: f.deliveryStreet.value.trim(),
          deliverySuburb: f.deliverySuburb.value.trim(),
          deliveryCity: "Sydney",
          deliveryPostcode: f.deliveryPostcode.value.replace(/\\D/g, ""),
          trade: tok,
          yolko_hp: f.yolko_hp.value,
        };
        var miss = body.name.length < 2 ? [f.name, "Add your name."]
          : !/^04\\d{8}$/.test(body.phone) ? [f.phone, "Add a mobile number, like 0412 345 678."]
          : body.deliveryStreet.length < 3 ? [f.deliveryStreet, "Add the street address."]
          : body.deliverySuburb.length < 2 ? [f.deliverySuburb, "Add the suburb."]
          : !/^\\d{4}$/.test(body.deliveryPostcode) ? [f.deliveryPostcode, "Add the postcode."] : null;
        if (miss) { shout(err, miss[1]); miss[0].focus(); return; }
        shout(err, "");
        go.disabled = true;
        fetch("/api/buy-now", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
          .then(function (r) { return r.json(); })
          .then(function (res) {
            if (res && res.url) { location.href = res.url; return; }
            go.disabled = false;
            var code = res && res.code;
            shout(err, code === "delivery_range" ? "That address is outside our delivery area."
              : code === "delivery_address" ? "Check the street, suburb and postcode."
              : code === "trade" ? res.error
              : "That didn't go through. Try again, or message us on WhatsApp.");
          })
          .catch(function () { go.disabled = false; shout(err, "That didn't go through. Try again, or message us on WhatsApp."); });
      });
      // Back from Stripe without paying: the button works again.
      window.addEventListener("pageshow", function () { go.disabled = false; });
    }
  })();
  </script>

`;
}

/**
 * A guide to what eggs cost in Sydney today. The two slots are filled by the Worker on every
 * request (infra/prices-page.mjs) from the prices Admin > Competitors reads every 6 hours; what
 * is written here is only what shows if that read fails. Everything else on the page is fixed.
 *
 * Kanna, 15 Nov 2026: rebuild it "without us sounding or looking like creeps". So the page is
 * about eggs, not about other shops. The first screen is the order section's yolk poster with a
 * real photograph of a tray, one switch and one giant price; under it a card for each kind of
 * egg. YOLKO's own prices come after all that, in their own section. Keep it this spare.
 */
// The photograph on the poster: "Eggs Chicken" by safaritravelplus, Wikimedia Commons, CC0
// (https://commons.wikimedia.org/wiki/File:Eggs_Chicken.jpg). A real photograph of a tray of
// brown eggs. It is not a picture of YOLKO's eggs, so the page never says it is.
const GUIDE_PHOTO_V = "1";
const GUIDE_PHOTO_WIDTHS = [720, 1200, 1800];
const guidePhotoSet = (ext) => GUIDE_PHOTO_WIDTHS.map((w) => `/assets/price-guide/tray-${w}.${ext}?v=${GUIDE_PHOTO_V} ${w}w`).join(", ");
// Phones show the photo full width, 16 to 10. From 700px it fills a square half of the poster,
// and the picture is 3 to 2, so it is drawn one and a half times as wide as that square.
const GUIDE_PHOTO_SIZES = "(max-width: 699px) calc(100vw - 40px), (min-width: 1600px) 56vw, (min-width: 1296px) 900px, 70vw";

function pricesPage() {
  const path = PRICES_PATH;
  const title = "Egg Prices in Sydney Today | Coles, Aldi and IGA | YOLKO";
  const description = "What a dozen, an 18 pack and a tray of 30 eggs cost in Sydney today at Coles, Aldi and IGA, for cage, cage free and free range, with the price per egg.";
  const trail = [["Home", "/"], ["Egg prices Sydney", path]];
  const faqs = [
    ["How much is a dozen eggs in Sydney?", "It depends on the kind and the size. Cage eggs cost the least, then cage free (barn laid), then free range, and bigger eggs cost more. The top of this page shows today's prices."],
    ["How much is a tray of 30 eggs in Sydney?", "Pick Tray of 30 at the top of this page for today's prices at the shops."],
    ["How much are free range eggs in Sydney?", `Pick Free range at the top of this page for today's prices at the shops. YOLKO's free range eggs are <strong>$${PRICE.pack2}</strong> for two 1&nbsp;kg packs of 18, delivered on Saturday.`],
    ["What is the cheapest way to buy eggs?", `Buy a bigger pack. A tray of 30 usually costs less per egg than a dozen. At YOLKO a full box of ${BOX_PACKS} free range packs works out at $${PRICE.box / BOX_PACKS} a pack, about ${perEgg(PRICE.box, PACKS.box.eggs)}¢ an egg.`],
    ["What do egg sizes mean?", "Eggs are sold by weight. A dozen large eggs weighs 600&nbsp;g and a dozen extra-large eggs weighs 700&nbsp;g, which is about 17% more egg for the same count."],
    ["Are these prices the same in every store?", "Not always. They are the prices each shop lists on its website. A store near you can charge a little more or less, and specials come and go."],
    ["Which shops are in this guide?", "Coles, Aldi, IGA and Umall, which list their egg prices online. The guide is updated a few times a day, and a price more than a day old comes off."],
    ["Does YOLKO deliver?", `Yes. Saturday morning, 6am to 12pm, to nearly 700 Sydney suburbs. Delivery is $${PRICE.delivery} an order. Order by Thursday night.`],
  ];
  const graph = [webPage(path, "Egg prices in Sydney", description), breadcrumbs(path, trail), faqPage(path, faqs), BUSINESS_REF];
  // Until the Worker fills them: a line saying today's prices are on their way.
  const blank = pricesBlocks({ latest: null });
  const body = `  <main>
    <section class="guide" aria-labelledby="guide-title">
      <div class="wrap">
        <div class="order-stage guide-poster" data-order-bar-after>
          <div class="order-photo">
            <div class="order-tray-rotator">
              <picture class="order-tray-photo is-active">
                <source type="image/webp" srcset="${guidePhotoSet("webp")}" sizes="${GUIDE_PHOTO_SIZES}">
                <img src="/assets/price-guide/tray-1200.jpg?v=${GUIDE_PHOTO_V}" srcset="${guidePhotoSet("jpg")}" sizes="${GUIDE_PHOTO_SIZES}" width="1200" height="800" fetchpriority="high" decoding="async" alt="Brown eggs in a paper tray">
              </picture>
            </div>
          </div>
          <div class="order-pick">
            <header class="order-head">
              <h1 id="guide-title">Egg prices in Sydney</h1>
              <p>What a pack costs at the shops today.</p>
            </header>
          ${slot(POSTER_SLOT, blank[POSTER_SLOT])}
          </div>
        </div>
          ${slot(KINDS_SLOT, blank[KINDS_SLOT])}
        <p class="guide-note">These are the prices each shop lists on its own website, so a store near you can differ. Coles and Aldi sell more eggs than this: the guide shows their lowest-priced pack of each size and kind. Shop and brand names belong to their owners, and YOLKO is not connected to any of them. Seen a price that looks wrong? Email <a href="mailto:${EMAIL}">${EMAIL}</a>.</p>
      </div>
    </section>

${priceCards("YOLKO prices", "18 free range eggs in every 1&nbsp;kg pack, delivered on Saturday morning.")}

${faqSection("Egg price questions", faqs)}

${ctaBand("Eggs to your door this Saturday", `36 free range eggs are $${PRICE.pack2}. Order by Thursday night.`)}
  </main>`;
  return page({ path, title, description, graph, hero: false, body, mobile: `Saturday delivery · $${PRICE.delivery}` });
}

function areasPage(existingHtml) {
  const path = "/egg-delivery-areas";
  const title = "Egg Delivery Areas Sydney | Nearly 700 Suburbs We Cover | YOLKO";
  const description = `Every Sydney suburb YOLKO delivers eggs to, with postcodes. Nearly 700 suburbs within about 45 km get Saturday morning delivery for a flat $${PRICE.delivery}.`;
  const trail = [["Home", "/"], ["Egg delivery Sydney", "/egg-delivery-sydney"], ["Delivery areas", path]];
  // No Questions section here: the search answers "is my suburb covered", its no-match line
  // says what to do when a suburb does not come up, and the day and the fee are in the heading.
  const service = {
    "@type": "Service",
    "@id": `${pageUrl(path)}#service`,
    name: "Egg delivery in Sydney",
    serviceType: "Egg delivery",
    provider: { "@id": `${SITE}/#business` },
    areaServed: { "@type": "City", name: "Sydney", containedInPlace: { "@type": "State", name: "New South Wales" } },
    offers: { "@type": "Offer", price: PRICE.delivery.toFixed(2), priceCurrency: "AUD", description: "Flat Saturday delivery fee" },
  };
  const graph = [webPage(path, "Egg delivery areas in Sydney", description), breadcrumbs(path, trail), service, BUSINESS_REF];

  // Keep the suburb list that build-areas-page.mjs generated.
  const start = existingHtml.indexOf("        <!-- areas:start");
  const endMarker = "<!-- areas:end -->";
  const end = existingHtml.indexOf(endMarker);
  if (start === -1 || end === -1) throw new Error("areas markers not found in egg-delivery-areas.html");
  const list = existingHtml.slice(start, end + endMarker.length);

  const body = `  <main>
${heroSection({
    h1: "Every suburb we deliver to",
    sub: `Saturday morning egg delivery to nearly 700 Sydney suburbs. Type yours below to check.`,
    secondary: ["Find your suburb", "#suburbs"],
    picture: "suburbs",
  })}

    <section id="suburbs" class="areas areas-finder" aria-labelledby="finder-title">
      <div class="wrap">
        <div class="areas-panel">
          <div class="areas-copy">
            <h2 id="finder-title">Find your suburb</h2>
            <p>Type a suburb or postcode. We deliver from Hornsby to Campbelltown and from Blacktown to Bondi.</p>
            <div class="suburb-check" role="search">
              <label class="sr-only" for="area-q">Suburb or postcode</label>
              <input id="area-q" type="search" inputmode="search" autocomplete="off" placeholder="e.g. Marrickville or 2204">
            </div>
            <p class="area-status" id="area-status" aria-live="polite"></p>
            <ul class="areas-list area-results" id="area-results" hidden></ul>
          </div>
${mapFigure()}
        </div>
        <details class="az-all">
          <summary>All suburbs, A to Z</summary>
          <div class="az-list">
${list}
          </div>
        </details>
      </div>
    </section>

${ctaBand("Found your suburb?", `Two packs of 18 free range eggs are $${PRICE.pack2}, three packs $${PRICE.pack3}, and a full box is $${PRICE.box}. Delivery is $${PRICE.delivery} anywhere on this page.`)}
  </main>`;
  // The search reads the A to Z list further down the page and shows matches under the box.
  const scripts = `  <script>
  (function () {
    var q = document.getElementById("area-q");
    var status = document.getElementById("area-status");
    var results = document.getElementById("area-results");
    var all = Array.prototype.slice.call(document.querySelectorAll(".az-list li"));
    if (!q || !results || !all.length) return;
    function norm(s) { return String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }
    var items = all.map(function (li) { return { li: li, text: norm(li.textContent), name: norm((li.firstChild && li.firstChild.textContent) || li.textContent) }; });
    var MAX = 40;
    function run() {
      var term = norm(q.value);
      results.innerHTML = "";
      if (!term) { results.hidden = true; status.textContent = ""; return; }
      var hits = items.filter(function (it) { return it.text.indexOf(term) !== -1; });
      // Suburbs whose name starts with what was typed come first.
      hits.sort(function (a, b) { return (b.name.indexOf(term) === 0) - (a.name.indexOf(term) === 0); });
      hits.slice(0, MAX).forEach(function (it) { results.appendChild(it.li.cloneNode(true)); });
      results.hidden = !hits.length;
      if (!hits.length) {
        status.innerHTML = 'No match. <a href="/#order">Try the order form</a> or ${contactLink("WhatsApp us", "email us")} to check.';
      } else if (hits.length === 1) {
        status.textContent = "Yes, we deliver there.";
      } else {
        status.textContent = hits.length + " matches. We deliver to all of them." + (hits.length > MAX ? " Keep typing to narrow it down." : "");
      }
    }
    q.addEventListener("input", run);
    // The suburb check on other pages sends people here with ?q=
    var start = new URLSearchParams(location.search).get("q");
    if (start) {
      q.value = start;
      run();
      document.getElementById("suburbs").scrollIntoView();
    }
  })();
  </script>

`;
  return page({ path, title, description, graph, hero: "suburbs", body, mobile: `Saturday delivery · $${PRICE.delivery}`, scripts });
}

function notFoundPage() {
  const path = "/404";
  const body = `  <main>
    <section class="notfound">
      <div class="wrap">
        <h1>Page not found</h1>
        <p>The link may be old or mistyped. Here are some good places to start.</p>
        <div class="hero-cta">
          <a class="btn btn-solid btn-lg" href="/#order">Order eggs</a>
          <a class="btn btn-ghost btn-lg" href="/">Home</a>
        </div>
        <p class="local-nearby-label">Delivery pages</p>
        <ul class="local-siblings">
${chips([["Sydney", "/egg-delivery-sydney"], ...DELIVERY_PAGES, ["Cafés", "/cafes"]])}
        </ul>
      </div>
    </section>
  </main>`;
  return page({
    path,
    title: "Page not found | YOLKO",
    description: "This page does not exist. Order free range eggs for Saturday delivery in Sydney.",
    graph: [WEBSITE],
    index: false,
    hero: false,
    body,
  });
}

/* ---------- Homepage: structured data, FAQ, map and next delivery date ---------- */

const HOME_FAQ = [
  ["When do you deliver?", `Saturday, between 6am and 12pm. Order by Thursday night. Delivery is $${PRICE.delivery} flat.`],
  ["Which suburbs do you cover?", `Nearly 700 suburbs across Sydney, from Parramatta and Liverpool to Hornsby, Chatswood, Bondi and Cronulla. <a href="/egg-delivery-areas">Find your suburb</a>. We check your address before you pay.`],
  ["How much are the eggs?", `<strong>$${PRICE.pack2}</strong> for two packs of 18 (about ${perEgg(PRICE.pack2, 36)}¢ an egg), <strong>$${PRICE.pack3}</strong> for three packs, <strong>$${PRICE.box}</strong> for a full box of ${BOX_PACKS} packs. Delivery is $${PRICE.delivery} flat${WEEKLY ? ", or free on weekly and fortnightly orders" : ""}. See how that sits next to the supermarkets on <a href="${PRICES_PATH}">egg prices in Sydney</a>.`],
  ["How do I pay?", "By card when you order. Payment is handled by Stripe, so we never see your card number."],
  ...(WEEKLY ? [["Can I get eggs every week?", "Yes, on 2 packs or more. Pick Weekly or Fortnightly when you order. The price is the same and delivery is free. We charge your card the Thursday night before each delivery, and email you that Thursday with a link to skip it. You can pause or cancel any time."]] : []),
  ["Can delivery be free?", WEEKLY
    ? "Yes. Weekly and fortnightly orders always deliver free. For a single order, you get a share link after you pay. A friend's first delivery through it is free, and so is your next one. When neighbours in the same building order for the same Saturday, every order after the first ships free."
    : "Yes. After you pay you get a share link. A friend's first delivery through it is free, and so is your next one. When neighbours in the same building order for the same Saturday, every order after the first ships free."],
  ["What eggs are they?", EGGS_FAQ],
  ["Can I order in bulk?", `Yes. Order up to 10 full boxes of ${PACKS.box.eggs} eggs. Cafés and restaurants can get their own price on boxes of 15 dozen: see <a href="/cafes">eggs for cafés</a>.`],
];

function fillMarker(html, name, content) {
  const re = new RegExp(`(<!-- ${name}:start[^>]*-->)[\\s\\S]*?(\\n[ \\t]*<!-- ${name}:end -->)`);
  if (!re.test(html)) throw new Error(`${name} markers not found`);
  return html.replace(re, (_, a, b) => `${a}\n${content}${b}`);
}

function updateHome() {
  const file = join(ROOT, "index.html");
  let html = readFileSync(file, "utf8");
  const description = `Free range eggs delivered across Sydney every Saturday. Two 1 kg packs (36 eggs) $${PRICE.pack2}, three packs $${PRICE.pack3}, a box of ${BOX_PACKS} packs $${PRICE.box}. Flat $${PRICE.delivery} delivery within 45 km.`;
  const graph = [
    WEBSITE,
    webPage("/", `Free Range Eggs Delivered in Sydney | 36 for $${PRICE.pack2} | YOLKO`, description),
    BUSINESS,
    PRODUCT_PACK2,
    PRODUCT_PACK3,
    PRODUCT_BOX,
    RETURNS,
    faqPage("/", HOME_FAQ),
  ];
  html = html.replace(
    /(<script id="yolko-jsonld" type="application\/ld\+json">\n)[\s\S]*?(\n  <\/script>)/,
    (_, a, b) => a + jsonLd(graph) + b
  );
  // The FAQ text on the page shows answers; while cage trays lead, app.js swaps #faq-eggs for the live product.
  const faqHtml = HOME_FAQ.map(([q, a], i) => `          <details${i === 0 ? " open" : ""}>
            <summary>${q}</summary>
            <p${q === "What eggs are they?" ? ' id="faq-eggs"' : ""}>${a}</p>
          </details>`).join("\n");
  html = fillMarker(html, "faq", faqHtml);
  html = fillMarker(html, "map", mapFigure());
  html = fillMarker(html, "next-run", NEXT_RUN_SCRIPT);
  html = fillMarker(html, "icons", iconLinks((p) => p).map((l) => `  ${l}`).join("\n"));
  html = fillMarker(html, "brand", BRAND_HEADER("#top"));
  html = fillMarker(html, "menu", menu("/"));
  html = fillMarker(html, "brand-foot", BRAND_FOOTER("#top", "Back to top"));
  writeFileSync(file, html);
}

// The three plain pages (privacy, terms, data deletion) are written by hand. The build gives
// them the shop's own header, footer, icons and stylesheet, each between markers, so they look
// like every other page and never fall behind it.
function updatePlainPages() {
  const styles = `  <link rel="preload" as="font" type="font/woff2" href="/assets/fonts/LDIoaomQNQcsA88c7O9yZ4KMCoOg4Ko20yw.woff2" crossorigin>
  <link rel="stylesheet" href="/assets/fonts.css?v=${FONTS_V}">
  <link rel="stylesheet" href="/styles-modern.css?v=${CSS_V}">`;
  for (const name of ["privacy", "terms", "data-deletion"]) {
    const file = join(ROOT, `${name}.html`);
    const path = `/${name}`;
    let html = readFileSync(file, "utf8");
    html = fillMarker(html, "icons", iconLinks().map((l) => `  ${l}`).join("\n"));
    html = fillMarker(html, "styles", styles);
    html = fillMarker(html, "header", header(path));
    html = fillMarker(html, "footer", `${footer(path)}\n\n${TOPBAR_SCRIPT}`);
    writeFileSync(file, html);
  }
}

/* ---------- Sitemap ---------- */

/**
 * When each page last changed. A page keeps the date from the committed sitemap unless its file
 * differs from the last commit, so search engines are only told about pages that really changed
 * (Google ignores lastmod on sites where every date moves on every deploy). Without git, or for
 * a new page, the date is today.
 */
function lastmods() {
  const dates = new Map();
  const dirty = new Set();
  try {
    const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    for (const m of git("show", "HEAD:sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>\s*<lastmod>([^<]+)<\/lastmod>/g)) dates.set(m[1], m[2]);
    for (const line of git("status", "--porcelain", "--", "*.html").split("\n")) if (line.trim()) dirty.add(line.slice(3).trim());
  } catch {
    return () => TODAY;
  }
  return (p) => {
    const file = p === "/" ? "index.html" : `${p.slice(1)}.html`;
    return dirty.has(file) ? TODAY : dates.get(pageUrl(p)) || TODAY;
  };
}

function sitemap() {
  const entries = [
    ["/", "1.0"],
    ["/egg-delivery-sydney", "0.9"],
    ["/cafes", "0.9"],
    ["/egg-delivery-areas", "0.8"],
    // Its prices are re-read every 6 hours: the Worker swaps this date for the time of the
    // last price check whenever it serves the sitemap.
    [PRICES_PATH, "0.8", "daily"],
    ...SUBURB_PAGES.map((s) => [suburbPath(s), "0.7"]),
  ];
  const lastmod = lastmods();
  const urls = entries.map(([p, priority, freq = "weekly"]) => `  <url>
    <loc>${pageUrl(p)}</loc>
    <lastmod>${p === PRICES_PATH ? TODAY : lastmod(p)}</lastmod>
    <changefreq>${freq}</changefreq>
    <priority>${priority}</priority>
    <image:image>
      <image:loc>${HERO_IMG.replace(/&/g, "&amp;")}</image:loc>
    </image:image>
  </url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join("\n")}
</urlset>
`;
}

/* ---------- Write ---------- */

for (const s of SUBURB_PAGES) writeFileSync(join(ROOT, `egg-delivery-${s.slug}.html`), suburbPage(s));
writeFileSync(join(ROOT, "egg-delivery-sydney.html"), sydneyPage());
writeFileSync(join(ROOT, "cafes.html"), cafesPage());
writeFileSync(join(ROOT, `${PRICES_PATH.slice(1)}.html`), pricesPage());
const areasFile = join(ROOT, "egg-delivery-areas.html");
writeFileSync(areasFile, areasPage(readFileSync(areasFile, "utf8")));
writeFileSync(join(ROOT, "404.html"), notFoundPage());
writeFileSync(join(ROOT, "assets", "coverage-map.svg"), MAP.svg);
updateHome();
updatePlainPages();
// Last, so it can see which pages this run changed.
writeFileSync(join(ROOT, "sitemap.xml"), sitemap());
console.log(`Built ${SUBURB_PAGES.length} suburb pages, Sydney, cafés, areas, 404, sitemap, map (${MAP.count} suburbs) and homepage data`);
