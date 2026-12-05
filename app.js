const DOZENS_PER_CASE = 15;

const BUNDLES = {
  tray1: { label: "1 tray (30 eggs)", price: 13, eggs: 30, kind: "tray" },
  tray2: { label: "2 trays (60 eggs)", price: 25, eggs: 60, kind: "tray" },
  box: { label: "Full box (6 trays, 180 eggs)", price: 72, eggs: 180, kind: "tray" },
  // The free range 18 pack the homepage leads with (Kanna, 30 Nov 2026): 2 packs, 3 packs or a
  // full box since 2 Dec 2026. The 1 pack is only for visitors from an ad or post that sells it
  // (ONE_PACK_VISIT) and never repeats. The shop's settings replace these with the live prices
  // and labels (learnShop).
  "fr1000x18-1": { label: "Free range 18 pack 1kg (18 eggs)", price: 12, eggs: 18, kind: "tray", variety: "fr1000x18", fromShop: true, repeats: false },
  "fr1000x18-2": { label: "2 free range 18 packs 1kg (36 eggs)", price: 22, eggs: 36, kind: "tray", variety: "fr1000x18", fromShop: true },
  "fr1000x18-3": { label: "3 free range 18 packs 1kg (54 eggs)", price: 32, eggs: 54, kind: "tray", variety: "fr1000x18", fromShop: true },
  "fr1000x18-box": { label: "Box of 9 free range 18 packs 1kg (162 eggs)", price: 90, eggs: 162, kind: "tray", variety: "fr1000x18", fromShop: true },
  cage600: { label: "Cage dozen 600g", price: 6, eggs: 12, kind: "dozen", housing: "cage", weight: "600g" },
  cage700: { label: "Cage dozen 700g", price: 7, eggs: 12, kind: "dozen", housing: "cage", weight: "700g" },
  cage800: { label: "Cage dozen 800g", price: 8, eggs: 12, kind: "dozen", housing: "cage", weight: "800g" },
  fr600: { label: "Free range dozen 600g", price: 8, eggs: 12, kind: "dozen", housing: "free range", weight: "600g" },
  fr700: { label: "Free range dozen 700g", price: 9, eggs: 12, kind: "dozen", housing: "free range", weight: "700g" },
  fr800: { label: "Free range dozen 800g", price: 10, eggs: 12, kind: "dozen", housing: "free range", weight: "800g" },
  cage600case: { label: "Cage case 600g (15 dozens)", price: 90, eggs: 180, kind: "case", housing: "cage", weight: "600g", unitKey: "cage600" },
  cage700case: { label: "Cage case 700g (15 dozens)", price: 105, eggs: 180, kind: "case", housing: "cage", weight: "700g", unitKey: "cage700" },
  cage800case: { label: "Cage case 800g (15 dozens)", price: 120, eggs: 180, kind: "case", housing: "cage", weight: "800g", unitKey: "cage800" },
  fr600case: { label: "Free range case 600g (15 dozens)", price: 120, eggs: 180, kind: "case", housing: "free range", weight: "600g", unitKey: "fr600" },
  fr700case: { label: "Free range case 700g (15 dozens)", price: 135, eggs: 180, kind: "case", housing: "free range", weight: "700g", unitKey: "fr700" },
  fr800case: { label: "Free range case 800g (15 dozens)", price: 150, eggs: 180, kind: "case", housing: "free range", weight: "800g", unitKey: "fr800" },
};

const BUNDLE_KEYS = Object.keys(BUNDLES);

const config = typeof SITE_CONFIG === "object" && SITE_CONFIG !== null ? SITE_CONFIG : {};

/**
 * The egg the page leads with: <html data-lead="fr1000x18"> on the homepage since 30 Nov 2026,
 * when Kanna moved the shop to free range 18 packs and took the cage tray off. The cage tray's own
 * hero (chalkboard price photo, "30 eggs" bar, cage SEO text) only runs while it leads.
 */
const LEAD = document.documentElement.getAttribute("data-lead") || "cage1750";
const LEAD_IS_MAIN = LEAD === "cage1750";
/**
 * The 1 pack is off the order form since 2 Dec 2026 (Kanna: 2 packs, 3 packs and the full box).
 * Ads and posts that sell 18 eggs for $12 still link to it (?b=fr1000x18-1), so a visitor who came
 * from one sees it for the rest of that visit: index.html's first script sets data-one-pack.
 */
const ONE_PACK_VISIT = document.documentElement.hasAttribute("data-one-pack");

const form = document.getElementById("order-form");
const doneSection = document.getElementById("done");
const doneSummary = document.getElementById("done-summary");
const whatsappLink = document.getElementById("whatsapp-send");
const stripeLink = document.getElementById("stripe-pay");
const copyButton = document.getElementById("copy-message");
const againButton = document.getElementById("again");
const orderSection = document.getElementById("order");
const stockNote = document.getElementById("stock-note");
const receipt = {
  name: document.getElementById("r-name"),
  phone: document.getElementById("r-phone"),
  order: document.getElementById("r-order"),
  pickup: document.getElementById("r-pickup"),
  total: document.getElementById("r-total"),
};

let lastOrderMessage = "";
let lastOrderId = null;
let lastOrderFp = "";
let referral = null;

const OPEN_CHECKOUT_KEY = "yolko_open_checkout";

function bookingFingerprint(b) {
  return [
    b.phoneDigits,
    b.bundleKey,
    b.quantity,
    b.fulfillment,
    b.deliveryPostcode || "",
    b.deliverySuburb || "",
    b.pickupDay,
    b.remind ? "remind" : "",
    b.deliveryStreet || "",
    b.ref || "",
    b.repeat || "",
  ].join("|");
}

function saveOpenCheckout(orderId, b) {
  if (!orderId) return;
  try {
    sessionStorage.setItem(
      OPEN_CHECKOUT_KEY,
      JSON.stringify({ orderId, fp: bookingFingerprint(b), at: Date.now() })
    );
  } catch {
    /* private mode */
  }
}

function loadMatchingCheckout(b) {
  try {
    const raw = JSON.parse(sessionStorage.getItem(OPEN_CHECKOUT_KEY) || "null");
    if (!raw || !raw.orderId) return null;
    if (Date.now() - Number(raw.at || 0) > 6 * 3600 * 1000) return null;
    if (raw.fp !== bookingFingerprint(b)) return null;
    return raw.orderId;
  } catch {
    return null;
  }
}

function clearOpenCheckout() {
  try {
    sessionStorage.removeItem(OPEN_CHECKOUT_KEY);
  } catch {
    /* ignore */
  }
}

// Someone who steps back from the pay page finds the form as they left it, not empty.
// Kept for this tab only, for an hour, and dropped as soon as they have paid.
const FORM_DRAFT_KEY = "yolko_form_draft";
const DRAFT_FIELDS = ["delivery-street", "delivery-suburb", "delivery-city", "delivery-postcode", "name", "phone"];

function saveFormDraft() {
  try {
    const fields = {};
    DRAFT_FIELDS.forEach((id) => {
      fields[id] = String(document.getElementById(id)?.value || "").slice(0, 120);
    });
    sessionStorage.setItem(
      FORM_DRAFT_KEY,
      JSON.stringify({
        at: Date.now(),
        fields,
        bundle: currentBundle(),
        quantity: currentQuantity(),
        remind: !!document.getElementById("remind")?.checked,
        repeat: currentRepeat(),
      })
    );
  } catch {
    /* private mode */
  }
}

function clearFormDraft() {
  try {
    sessionStorage.removeItem(FORM_DRAFT_KEY);
  } catch {
    /* ignore */
  }
}

function loadFormDraft() {
  try {
    const d = JSON.parse(sessionStorage.getItem(FORM_DRAFT_KEY) || "null");
    if (d && d.fields && Date.now() - Number(d.at || 0) < 3600 * 1000) return d;
  } catch {
    /* ignore */
  }
  return null;
}

const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ---------- Hero / order tray image auto-rotate ---------- */
const rotatorTimers = [];
const HERO_SIZES = "(max-width: 900px) calc(100vw - 40px), (min-width: 1600px) 35vw, 560px";
const ASSET_CACHE_VER = "112";

function clearImageRotators() {
  while (rotatorTimers.length) {
    const t = rotatorTimers.pop();
    window.clearTimeout(t.timeoutId);
    window.clearInterval(t.intervalId);
  }
}

function initImageRotators() {
  clearImageRotators();
  if (reducedMotion) return;

  document.querySelectorAll("[data-rotator]").forEach((root) => {
    const slides = [...root.querySelectorAll(".showcase-photo, .order-tray-photo")];
    if (slides.length < 2) return;

    let index = slides.findIndex((slide) => slide.classList.contains("is-active"));
    if (index < 0) {
      index = 0;
      slides[0].classList.add("is-active");
    }

    const intervalMs = root.dataset.rotator === "order" ? 14000 : 12000;
    const offsetMs = root.dataset.rotator === "order" ? 3500 : 0;
    const fadeMs = 900;
    const state = { timeoutId: 0, intervalId: 0 };

    state.timeoutId = window.setTimeout(() => {
      state.intervalId = window.setInterval(() => {
        const prev = slides[index];
        index = (index + 1) % slides.length;
        const next = slides[index];

        // Keep outgoing slide under the incoming one until fade finishes
        // so the frame never flashes empty mid-transition.
        prev.classList.add("is-leaving");
        prev.classList.remove("is-active");
        next.classList.add("is-active");

        window.setTimeout(() => {
          prev.classList.remove("is-leaving");
        }, fadeMs);
      }, intervalMs);
    }, offsetMs);

    rotatorTimers.push(state);
  });
}

initImageRotators();

/* Chalkboard hero swaps to match live tray1 price ($1-$30); dozens unchanged */
const CHALK_PRICES = Array.from({ length: 30 }, (_, i) => i + 1);
const CHALK_ASSET_VER = "112";
const TRAY1_PRICE_CACHE_KEY = "yolko.tray1Price";

function chalkPriceKey(price) {
  const n = Math.round(Number(price));
  if (CHALK_PRICES.includes(n)) return n;
  if (!Number.isFinite(n)) return 14;
  if (n < 1) return 1;
  if (n > 30) return 30;
  return 14;
}

function readCachedTray1Price() {
  try {
    const n = Math.round(Number(localStorage.getItem(TRAY1_PRICE_CACHE_KEY)));
    if (CHALK_PRICES.includes(n)) return n;
  } catch (_) {}
  const boot = Math.round(Number(window.__YOLKO_TRAY1));
  if (CHALK_PRICES.includes(boot)) return boot;
  return null;
}

function cacheTray1Price(price) {
  try {
    localStorage.setItem(TRAY1_PRICE_CACHE_KEY, String(chalkPriceKey(price)));
  } catch (_) {}
}

const cachedTray1 = readCachedTray1Price();
if (cachedTray1 != null) BUNDLES.tray1.price = cachedTray1;

function withVer(path) {
  if (!path) return "";
  const clean = path.startsWith("/") ? path.slice(1) : path;
  return `${clean}${clean.includes("?") ? "&" : "?"}v=${ASSET_CACHE_VER}`;
}

function chalkAlt(p) {
  return `Stacked trays of Pace Farm eggs under a chalkboard sign: fresh eggs, $${p} a tray`;
}

function chalkHeroUrls(p) {
  return {
    primary: `assets/chalk-tray/${p}-1536.jpg?v=${CHALK_ASSET_VER}`,
    imgSrcset: `assets/chalk-tray/${p}-640.jpg?v=${CHALK_ASSET_VER} 640w, assets/chalk-tray/${p}-928.jpg?v=${CHALK_ASSET_VER} 928w, assets/chalk-tray/${p}-1536.jpg?v=${CHALK_ASSET_VER} 1536w, assets/chalk-tray/${p}-2048.jpg?v=${CHALK_ASSET_VER} 2048w`,
    webpSrcset: `assets/chalk-tray/${p}-640.webp?v=${CHALK_ASSET_VER} 640w, assets/chalk-tray/${p}-928.webp?v=${CHALK_ASSET_VER} 928w, assets/chalk-tray/${p}-1536.webp?v=${CHALK_ASSET_VER} 1536w, assets/chalk-tray/${p}-2048.webp?v=${CHALK_ASSET_VER} 2048w`,
    alt: chalkAlt(p),
  };
}

/* The order section shows a real photograph of an egg on toast with a small
   YOLKO tag (Kanna, 13 Nov 2026). It has no price in it, so it never swaps with
   the tray price the way the hero does. */
const ORDER_PICTURE_VER = "1";
const ORDER_PICTURE_ALT = "A fried egg on a slice of toast, seen from above among rows of golden toast";
// Full width in the poster on phones, half of it beside the words from tablets up.
const ORDER_PICTURE_SIZES = "(max-width: 699px) calc(100vw - 40px), (min-width: 1600px) 35vw, 560px";

function orderBrandPicture(active, idAttr) {
  const v = ORDER_PICTURE_VER;
  return `<picture class="order-tray-photo${active}">
      <source type="image/webp" srcset="assets/brand/order-picture-560.webp?v=${v} 560w, assets/brand/order-picture-1120.webp?v=${v} 1120w" sizes="${ORDER_PICTURE_SIZES}">
      <img${idAttr} src="assets/brand/order-picture-560.jpg?v=${v}" srcset="assets/brand/order-picture-560.jpg?v=${v} 560w, assets/brand/order-picture-1120.jpg?v=${v} 1120w" sizes="${ORDER_PICTURE_SIZES}" alt="${ORDER_PICTURE_ALT}" width="560" height="560" loading="lazy" decoding="async">
    </picture>`;
}

function waitMs(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

let chalkSwapToken = 0;

async function swapChalkPicture(pic, p) {
  const source = pic.querySelector("source:not([data-chalk-hold])");
  const img = pic.querySelector("img:not([data-chalk-hold])");
  if (!img) return;

  if (img.dataset.chalkShowing === String(p)) return;

  const urls = chalkHeroUrls(p);
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // No JPG preload here: the browser picks the WebP size from srcset, and the
  // hold frame below covers the old image until img.decode() resolves.
  // If a newer swap started, bail.
  if (pic.dataset.chalkSwapPending && pic.dataset.chalkSwapPending !== String(p)) return;

  // Hold the current frame on top while the main img swaps underneath.
  pic.querySelectorAll("[data-chalk-hold]").forEach((el) => el.remove());
  const hold = img.cloneNode(true);
  hold.removeAttribute("id");
  hold.setAttribute("data-chalk-hold", "1");
  hold.setAttribute("aria-hidden", "true");
  hold.classList.add("chalk-hold");
  pic.appendChild(hold);

  if (source) {
    source.srcset = urls.webpSrcset;
    source.sizes = HERO_SIZES;
  }
  img.src = urls.primary;
  img.srcset = urls.imgSrcset;
  img.sizes = HERO_SIZES;
  img.width = 1536;
  img.height = 1536;
  img.alt = urls.alt;
  img.dataset.chalkShowing = String(p);

  try { await img.decode(); } catch (_) {}

  if (reduceMotion) {
    hold.remove();
    return;
  }

  // Force paint of hold, then fade it away over the already-decoded new frame.
  hold.getBoundingClientRect();
  await waitMs(16);
  hold.classList.add("is-fading");
  await waitMs(560);
  if (hold.parentNode === pic) hold.remove();
}

function applyChalkPriceImage(trayPrice) {
  const p = chalkPriceKey(trayPrice);
  const token = ++chalkSwapToken;
  const pics = [...document.querySelectorAll('picture[data-chalk-price="hero"]')];
  pics.forEach((pic) => { pic.dataset.chalkSwapPending = String(p); });

  // Fire-and-forget async crossfades; never blank the frame while loading.
  Promise.all(pics.map((pic) => {
    if (token !== chalkSwapToken) return null;
    return swapChalkPicture(pic, p);
  })).catch(() => {});
}

function heroSrcset(item) {
  const h = item.hero || {};
  if (h.webp640 && h.webp928) {
    return {
      webp: `${withVer(h.webp640)} 640w, ${withVer(h.webp928)} 928w`,
      jpg: `${withVer(h.jpg640 || h.jpg928)} 640w, ${withVer(h.jpg928 || h.jpg640)} 928w`,
      src: withVer(h.jpg928 || h.jpg640 || h.jpg1080 || h.jpg1400),
    };
  }
  const jpg = h.jpg1080 || h.jpg1400 || h.jpg700 || h.jpg540 || (item.square && item.square.jpg) || item.preview;
  const webp = h.webp1080 || h.webp640 || (item.square && item.square.webp);
  return {
    webp: webp ? `${withVer(webp)} 1080w` : "",
    jpg: jpg ? `${withVer(jpg)} 1080w` : "",
    src: withVer(jpg),
  };
}

function buildHeroPicture(item, index) {
  const isChalk = item.kind === "chalk";
  const active = index === 0 ? " is-active" : "";
  const chalkAttr = isChalk ? ' data-chalk-price="hero"' : "";
  const idAttr = index === 0 ? ' id="hero-tray-img"' : "";
  const loading = index === 0 ? ' fetchpriority="high"' : ' loading="lazy"';
  if (isChalk) {
    // Always use live tray1 price; asset chalkPrice is only the registry id (e.g. chalk-tray/12).
    const p = chalkPriceKey(BUNDLES.tray1.price);
    return `<picture class="showcase-photo${active}"${chalkAttr}>
      <source type="image/webp" srcset="assets/chalk-tray/${p}-640.webp?v=${CHALK_ASSET_VER} 640w, assets/chalk-tray/${p}-928.webp?v=${CHALK_ASSET_VER} 928w, assets/chalk-tray/${p}-1536.webp?v=${CHALK_ASSET_VER} 1536w, assets/chalk-tray/${p}-2048.webp?v=${CHALK_ASSET_VER} 2048w" sizes="${HERO_SIZES}">
      <img${idAttr} src="assets/chalk-tray/${p}-1536.jpg?v=${CHALK_ASSET_VER}" srcset="assets/chalk-tray/${p}-640.jpg?v=${CHALK_ASSET_VER} 640w, assets/chalk-tray/${p}-928.jpg?v=${CHALK_ASSET_VER} 928w, assets/chalk-tray/${p}-1536.jpg?v=${CHALK_ASSET_VER} 1536w, assets/chalk-tray/${p}-2048.jpg?v=${CHALK_ASSET_VER} 2048w" sizes="${HERO_SIZES}" alt="${chalkAlt(p)}" width="1536" height="1536" data-chalk-showing="${p}"${loading} decoding="async">
    </picture>`;
  }
  const src = heroSrcset(item);
  const source = src.webp
    ? `<source type="image/webp" srcset="${src.webp}" sizes="${HERO_SIZES}">`
    : "";
  return `<picture class="showcase-photo${active}">
      ${source}
      <img${idAttr} src="${src.src}" ${src.jpg ? `srcset="${src.jpg}"` : ""} sizes="${HERO_SIZES}" alt="${item.label || "YOLKO eggs"}" width="928" height="1242"${loading} decoding="async">
    </picture>`;
}

function buildOrderPicture(item, index) {
  const active = index === 0 ? " is-active" : "";
  const idAttr = index === 0 ? ' id="order-tray-img"' : "";
  // The chalkboard photo's place in the order section is the egg on toast picture.
  if (item.kind === "chalk") return orderBrandPicture(active, idAttr);
  const sq = item.square || {};
  const jpg = withVer(sq.jpg || item.preview);
  const webp = sq.webp ? withVer(sq.webp) : "";
  return `<picture class="order-tray-photo${active}">
      ${webp ? `<source type="image/webp" srcset="${webp}">` : ""}
      <img${idAttr} src="${jpg}" alt="" width="560" height="560" loading="lazy" decoding="async">
    </picture>`;
}

async function applyPublishedAssets(apiBase) {
  try {
    const res = await fetch(`${apiBase}/api/assets`, { credentials: "omit" });
    if (!res.ok) return;
    const data = await res.json();
    const published = Array.isArray(data.published) ? data.published : [];
    if (!published.length) return;
    // A single chalk tray is what the HTML already renders. Rebuilding would
    // swap out the hero <img> mid-load and push back LCP for no visual change.
    if (published.length === 1 && published[0].kind === "chalk") return;

    const heroRoot = document.querySelector('.showcase-rotator[data-rotator="hero"]');
    const orderRoot = document.querySelector('.order-tray-rotator[data-rotator="order"]');
    if (heroRoot) heroRoot.innerHTML = published.map(buildHeroPicture).join("");
    if (orderRoot) orderRoot.innerHTML = published.map(buildOrderPicture).join("");
    applyChalkPriceImage(BUNDLES.tray1.price);
    initImageRotators();
  } catch (_) {
    // Keep HTML defaults if the asset API is unavailable.
  }
}

if (LEAD_IS_MAIN) applyChalkPriceImage(BUNDLES.tray1.price);

/* ---------- Scroll effects, throttled to one update per frame ---------- */
const topbar = document.querySelector(".topbar");
let scrollTicking = false;

function onScrollFrame() {
  topbar.classList.toggle("scrolled", window.scrollY > 8);
  updateMobileCta();
  scrollTicking = false;
}

window.addEventListener("scroll", () => {
  if (!scrollTicking) {
    scrollTicking = true;
    requestAnimationFrame(onScrollFrame);
  }
}, { passive: true });

/* ---------- Sticky mobile booking bar ---------- */
const mobileCta = document.getElementById("mobile-cta");
const heroSection = document.querySelector(".hero");
const closingBand = document.querySelector(".cta-band, .foot");

function updateMobileCta() {
  const pastHero = window.scrollY > heroSection.offsetHeight * 0.7;
  const orderRect = orderSection.getBoundingClientRect();
  const doneVisible = !doneSection.hidden;
  const orderOnScreen = orderRect.top < window.innerHeight && orderRect.bottom > 0;
  // The closing band has its own Order button; past it the bar would only cover the footer.
  const endOnScreen = closingBand ? closingBand.getBoundingClientRect().top < window.innerHeight : false;
  const show = pastHero && !orderOnScreen && !doneVisible && !endOnScreen;
  mobileCta.classList.toggle("show", show);
  // Keep the off-screen bar out of the tab order / a11y tree until it slides in.
  mobileCta.inert = !show;
}

/* ---------- Booking controls ---------- */
const quantityInput = document.getElementById("quantity");
const qtyValue = document.getElementById("qty-value");

function currentBundle() {
  const checked = document.querySelector('input[name="bundle"]:checked');
  return checked ? checked.value : LEAD_IS_MAIN ? "tray2" : `${LEAD}-2`;
}

const DELIVERY_FEE = 5;

// Weekly (1) or fortnightly (2) orders: same prices, free delivery. Trays and packs repeat (the free
// range 18 packs too since 2 Dec 2026, from 2 packs up), dozens do not. The Worker's isSubBundle
// (catalogue.mjs repeats) says the same.
const canRepeat = (key) => BUNDLES[key]?.kind === "tray" && BUNDLES[key].repeats !== false;
const oftenPicker = document.getElementById("often-picker");

function currentRepeat() {
  if (!oftenPicker || !canRepeat(currentBundle())) return 0;
  const n = Number(oftenPicker.querySelector('input[name="repeat"]:checked')?.value);
  return n === 1 || n === 2 ? n : 0;
}

/** What the pay button says: the form's messages name it, so they follow it. */
function buyWord() {
  return currentRepeat() ? "Subscribe" : "Buy now";
}

function currentFulfillment() {
  // Storefront is delivery-only (no market pickup).
  return "delivery";
}

function currentPickupDay() {
  if (currentFulfillment() === "delivery") return "Saturday";
  const checked = document.querySelector('input[name="pickupDay"]:checked');
  return checked ? checked.value : "Saturday";
}

function currentQuantity() {
  return Math.max(1, parseInt(quantityInput.value, 10) || 1);
}

const qtyMinus = document.getElementById("qty-minus");
const qtyPlus = document.getElementById("qty-plus");

function setQuantity(qty) {
  const next = Math.min(10, Math.max(1, qty));
  quantityInput.value = String(next);
  qtyValue.textContent = String(next);
  qtyMinus.disabled = next <= 1;
  qtyPlus.disabled = next >= 10;
  // Brief pop so the quantity change registers visually.
  qtyValue.classList.remove("bump");
  void qtyValue.offsetWidth;
  qtyValue.classList.add("bump");
  refreshSubmitPrice();
}

qtyMinus.addEventListener("click", () => setQuantity(currentQuantity() - 1));
qtyPlus.addEventListener("click", () => setQuantity(currentQuantity() + 1));

function eggCount(bundleKey) {
  const b = BUNDLES[bundleKey];
  return b && b.eggs ? b.eggs : 30;
}

// Human-clear order description
function describeOrder(bundleKey, qty) {
  const b = BUNDLES[bundleKey] || BUNDLES.tray1;
  // Varieties the shop learned from the Worker carry their own name (e.g. "Free range egg tray 1.5kg (30 eggs)").
  if (b.fromShop) return qty === 1 ? b.label : `${qty}× ${b.label}`;
  const eggs = (eggCount(bundleKey) * qty).toLocaleString("en-AU");
  if (b.kind === "dozen") {
    const unit = `${b.housing === "cage" ? "Cage" : "Free range"} dozen ${b.weight}`;
    return qty === 1 ? `${unit} (12 eggs)` : `${qty}× ${unit} (${eggs} eggs)`;
  }
  if (b.kind === "case") {
    const unit = `${b.housing === "cage" ? "Cage" : "Free range"} case ${b.weight}`;
    return qty === 1
      ? `${unit} (15 dozens, 180 eggs)`
      : `${qty}× ${unit} (${eggs} eggs)`;
  }
  if (bundleKey === "box") {
    return qty === 1
      ? `Full box (6 trays, 180 eggs)`
      : `${qty} full boxes (${eggs} eggs)`;
  }
  const trays = (bundleKey === "tray2" ? 2 : 1) * qty;
  return trays === 1 ? `1 tray (30 eggs)` : `${trays} trays (${eggs} eggs)`;
}

/* ---------- The poster: one switch, one big price ---------- */
const pickNum = document.getElementById("pick-num");
const pickPrice = document.getElementById("pick-price");
const pickEggs = document.getElementById("pick-eggs");
const pickEach = document.getElementById("pick-each");
const buyTotal = document.getElementById("buy-total");

function money(n) {
  return "$" + (Number.isInteger(n) ? n : n.toFixed(2));
}

// The switch's ink pill slides to the chosen option. Until this runs (or with no
// script at all) the chosen option paints itself, so the form never looks unpicked.
function placeThumbs() {
  if (!form) return;
  form.querySelectorAll(".picker").forEach((track) => {
    const input = track.querySelector('input[type="radio"]:checked');
    const label = input ? input.closest(".bundle-opt") : null;
    track.classList.add("has-thumb");
    track.classList.toggle("no-pick", !label);
    // A class as well as :has(), so the chosen words turn white in browsers without :has().
    track.querySelectorAll(".bundle-opt").forEach((opt) => opt.classList.toggle("is-picked", opt === label));
    if (label && label.offsetWidth) {
      track.style.setProperty("--thumb-x", `${label.offsetLeft}px`);
      track.style.setProperty("--thumb-w", `${label.offsetWidth}px`);
    }
  });
}

// The big price shows what is picked; the Buy button shows the whole order with delivery.
function refreshSubmitPrice() {
  const key = currentBundle();
  const b = BUNDLES[key] || BUNDLES[LEAD_IS_MAIN ? "tray2" : `${LEAD}-2`] || BUNDLES.tray2;
  if (pickPrice && pickNum) {
    const text = money(b.price).slice(1);
    if (pickPrice.textContent !== text) {
      pickPrice.textContent = text;
      pickNum.classList.toggle("is-long", text.length > 2);
      // Brief settle so the new price registers.
      pickNum.classList.remove("swap");
      void pickNum.offsetWidth;
      pickNum.classList.add("swap");
    }
    const eggs = eggCount(key);
    if (pickEggs) pickEggs.textContent = `${eggs} eggs`;
    if (pickEach) pickEach.textContent = `${perEggText(b.price, eggs)} an egg`;
  }
  // How often: on a weekly or fortnightly order the fee goes, the button says Subscribe, and the
  // reminder row gives way to one that says when the card is charged.
  if (oftenPicker) oftenPicker.hidden = !canRepeat(key);
  const repeat = currentRepeat();
  const total = b.price * currentQuantity() + (repeat ? 0 : DELIVERY_FEE);
  if (buyTotal) buyTotal.textContent = money(total);
  const buyBtn = document.getElementById("buynow-btn");
  const buyLabel = document.getElementById("buynow-label");
  if (buyLabel && buyBtn?.getAttribute("aria-busy") !== "true") buyLabel.textContent = buyWord();
  // "Subscribe" or a total in the hundreds needs more of a phone's button than "Buy now $30".
  buyBtn?.closest(".pay-bar")?.classList.toggle("is-tight", Boolean(repeat) || money(total).length > 3);
  const fee = document.getElementById("order-fee");
  if (fee) fee.textContent = repeat ? "Free delivery" : `$${DELIVERY_FEE} delivery`;
  const remindRow = document.getElementById("remind-row");
  const repeatNote = document.getElementById("repeat-note");
  if (remindRow) remindRow.hidden = Boolean(repeat);
  if (repeatNote) {
    repeatNote.hidden = !repeat;
    // What the card is charged from here on, and the first Thursday that happens. Today's
    // payment is on the button.
    const terms = document.getElementById("repeat-terms");
    const from = document.getElementById("repeat-from");
    if (terms && repeat) terms.textContent = `${money(total)} every ${repeat === 2 ? "second " : ""}Thursday night`;
    if (from && repeat) from.textContent = `From ${repeatChargeDate(repeat)}. Skip or cancel any time.`;
  }
  placeThumbs();
}

if (form) {
  if ("ResizeObserver" in window) new ResizeObserver(placeThumbs).observe(form);
  else window.addEventListener("resize", placeThumbs);
}

function syncFulfillmentUI() {
  const when = document.getElementById("order-when");
  const addrField = document.getElementById("delivery-address-field");
  const streetInput = document.getElementById("delivery-street");
  const suburbInput = document.getElementById("delivery-suburb");
  const postcodeInput = document.getElementById("delivery-postcode");

  if (addrField) addrField.hidden = false;
  if (streetInput) streetInput.required = true;
  if (suburbInput) suburbInput.required = true;
  if (postcodeInput) postcodeInput.required = true;

  // The Saturday this order is for, beside "Deliver to" (the Worker sets the same date).
  if (when) when.textContent = `Saturday ${nextPickupDate("Saturday")}, 6am to 12pm`;
  refreshSubmitPrice();
}

// One listener on the form, because the dozens and other trays are drawn in later.
form?.addEventListener("change", (e) => {
  if (e.target && (e.target.name === "bundle" || e.target.name === "repeat")) refreshSubmitPrice();
});

// The date helpers (nextPickupDay, repeatChargeDate, further down) read these. They sit here
// because a link that arrives with ?repeat=1 picks Weekly right below, which writes the repeat
// note's date while this file is still loading: declared any later, that threw.
const WEEK_DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const DAY_INDEX = { Sunday: 0, Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6 };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// Price cards on the delivery, suburb and price pages link to /?b=<pack>#order to pick that pack.
// Without one, a visitor from an ad starts on the pack the ad sells (data-ad-bundle, set in index.html).
(function preselectBundle() {
  const b = new URLSearchParams(location.search).get("b") || document.documentElement.getAttribute("data-ad-bundle");
  if (!["tray1", "tray2", "box"].includes(b)) return;
  const radio = document.querySelector(`input[name="bundle"][value="${b}"]`);
  if (!radio) return;
  radio.checked = true;
  radio.dispatchEvent(new Event("change", { bubbles: true }));
})();

// The price cards (their switch on Weekly or Fortnightly) and the bulk page link to
// /?b=box&repeat=1#order: 1 picks Weekly and 2 picks Fortnightly on the "how often" switch.
(function preselectRepeat() {
  const n = new URLSearchParams(location.search).get("repeat");
  if (n !== "1" && n !== "2") return;
  const radio = oftenPicker?.querySelector(`input[name="repeat"][value="${n}"]`);
  if (!radio) return;
  radio.checked = true;
  radio.dispatchEvent(new Event("change", { bubbles: true }));
})();

// "Order weekly" links on this page (href="/?repeat=1#order") do the same without loading the
// page again: pick Weekly, then go to the order form. A pack with no repeat option keeps the link.
document.addEventListener("click", (e) => {
  const a = e.target.closest ? e.target.closest("a[data-repeat]") : null;
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  // Weekly starts at 2 packs: from the 1 pack, the form moves to 2 packs first.
  const now = BUNDLES[currentBundle()];
  if (now && now.kind === "tray" && !canRepeat(currentBundle()) && now.variety) selectBundle(`${now.variety}-2`);
  const radio = oftenPicker && !oftenPicker.hidden ? oftenPicker.querySelector(`input[name="repeat"][value="${a.dataset.repeat}"]`) : null;
  if (!radio || !orderSection) return;
  e.preventDefault();
  radio.checked = true;
  radio.dispatchEvent(new Event("change", { bubbles: true }));
  orderSection.scrollIntoView();
});

const fulfillmentSeg = document.getElementById("fulfillment-seg");
if (fulfillmentSeg) fulfillmentSeg.addEventListener("change", syncFulfillmentUI);

/* ---------- The line under the address ---------- */
// One line speaks for the suburb and postcode: the delivery check ("We deliver to Strathfield")
// and anything wrong with those two boxes. It never shows a distance or names a depot.
const zoneHint = document.getElementById("delivery-zone-hint");
const suburbInput = document.getElementById("delivery-suburb");
const postcodeInput = document.getElementById("delivery-postcode");
// What the line is saying: "" (nothing), "ok", "out", "unknown" or "fix" (a box needs filling in).
let zoneState = "";
// A visitor from a Surry Hills ad reads their own suburb as the example (data-ad-suburb, index.html).
(function adPlaceExample() {
  const root = document.documentElement;
  const suburb = root.getAttribute("data-ad-suburb"), postcode = root.getAttribute("data-ad-postcode");
  if (suburb && suburbInput) suburbInput.placeholder = suburb;
  if (postcode && postcodeInput) postcodeInput.placeholder = postcode;
})();

function setZoneHint(state, text) {
  if (!zoneHint) return;
  zoneState = state;
  zoneHint.hidden = !state;
  zoneHint.className = state ? `field-hint field-hint-${state}` : "field-hint";
  zoneHint.textContent = state ? text : "";
}

/** "We can't find that suburb", with the two ways to ask. WhatsApp shows only while config.js names YOLKO's own line. */
function setZoneUnknown() {
  setZoneHint("unknown", "");
  const wa = String(config.whatsappNumber || "").replace(/\D/g, "");
  const mail = '<a href="mailto:orders@getyolko.com">orders@getyolko.com</a>';
  zoneHint.innerHTML = wa
    ? `We can't find that suburb. <a href="https://wa.me/${wa}" target="_blank" rel="noopener noreferrer">WhatsApp us</a> or email ${mail} to check.`
    : `We can't find that suburb. Email ${mail} to check.`;
}

function typedSuburb() {
  return String(suburbInput?.value || "").trim().replace(/\s+/g, " ").slice(0, 40);
}

let zoneCheckRun = 0;
async function refreshDeliveryZoneHint() {
  if (!zoneHint || currentFulfillment() !== "delivery") return;
  const suburb = typedSuburb();
  const city = String(document.getElementById("delivery-city")?.value || "Sydney").trim();
  const postcode = String(postcodeInput?.value || "").replace(/\D/g, "").slice(0, 4);
  const run = ++zoneCheckRun;
  if (!suburb && !postcode) {
    if (zoneState !== "fix") setZoneHint("");
    return;
  }
  try {
    const res = await fetch(`${API_BASE}/api/delivery-check`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      // The check is about the suburb, so a half-typed street never fails it.
      body: JSON.stringify({ street: "Address check", suburb, city, postcode }),
    });
    const d = await res.json().catch(() => ({}));
    // An older answer, or one for boxes that have since been flagged, must not write over the line.
    if (run !== zoneCheckRun || zoneState === "fix") return;
    if (d.deliver) {
      setZoneHint("ok", `We deliver to ${d.matchedSuburb || suburb}`);
      // Boxes the shop had turned red for the old suburb are fine again.
      [suburbInput, postcodeInput].forEach((input) => input && input.value && clearInvalid(input));
    }
    else if (d.code === "out_of_range") setZoneHint("out", `We don't deliver to ${d.matchedSuburb || suburb || "that suburb"} yet`);
    else if (d.code === "unknown_suburb") setZoneUnknown();
    else setZoneHint("");
  } catch {
    if (run === zoneCheckRun && zoneState !== "fix") setZoneHint("");
  }
}

["delivery-suburb", "delivery-postcode", "delivery-city"].forEach((id) => {
  const el = document.getElementById(id);
  if (el) {
    el.addEventListener("blur", refreshDeliveryZoneHint);
    el.addEventListener("change", refreshDeliveryZoneHint);
  }
});

/* ---------- Australian mobile handling ---------- */
const phoneInput = document.getElementById("phone");

// Normalise any way people type their number (+61 433..., 61433..., 0433..., 433...)
// down to local digits: 04XXXXXXXX
function normaliseAuMobile(raw) {
  let digits = String(raw).replace(/\D/g, "");
  if (digits.startsWith("0061")) digits = digits.slice(4);
  if (digits.startsWith("61") && digits.length >= 10) digits = digits.slice(2);
  if (digits.startsWith("4")) digits = "0" + digits;
  return digits.slice(0, 10);
}

function isValidAuMobile(digits) {
  return /^04\d{8}$/.test(digits);
}

function formatAuMobile(digits) {
  const parts = [digits.slice(0, 4), digits.slice(4, 7), digits.slice(7, 10)].filter(Boolean);
  return parts.join(" ");
}

phoneInput.addEventListener("input", () => {
  phoneInput.value = formatAuMobile(normaliseAuMobile(phoneInput.value));
});

/* ---------- Field validation feedback ---------- */
// The form is `novalidate`, so the browser's own bubble never shows: every box that needs
// fixing turns red at once and says what it needs on a line right under it. Suburb and
// postcode sit side by side, so they share the line under the address.
function markInvalid(input, text) {
  const field = input.closest(".field");
  field.classList.add("error");
  input.setAttribute("aria-invalid", "true");
  const line = field.querySelector(".field-error");
  if (line && text) {
    line.textContent = text;
    line.hidden = false;
  }
  input.addEventListener("input", () => clearInvalid(input), { once: true });
}

function clearInvalid(input) {
  const field = input.closest(".field");
  field.classList.remove("error", "shake");
  input.removeAttribute("aria-invalid");
  const line = field.querySelector(".field-error");
  if (line) line.hidden = true;
  if ((input === suburbInput || input === postcodeInput) && zoneState === "fix") setZoneHint("");
}

/** Bring the first box that needs fixing into view (clear of the sticky header) and into focus. */
function showFirstInvalid(input) {
  const field = input.closest(".field");
  field.classList.remove("shake");
  void field.offsetWidth;
  field.classList.add("shake");
  field.addEventListener("animationend", () => field.classList.remove("shake"), { once: true });
  input.focus({ preventScroll: true });
  field.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
}

/* ---------- Live prices and stock from the shop API ---------- */
const API_BASE = location.hostname.endsWith("getyolko.com") ? "" : "https://getyolko.com";
// Pictures published from Admin replace the cage tray's hero, so only while it leads.
if (LEAD_IS_MAIN) applyPublishedAssets(API_BASE);

/* ---------- Flyer / QR / campaign visit tracking ---------- */
(function trackYolkoVisit() {
  try {
    const params = new URLSearchParams(location.search);
    const KEY_VID = "yolko_vid";
    const KEY_SID = "yolko_sid";
    const KEY_ATTR = "yolko_attr";

    function rid() {
      if (crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, "");
      return "v" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    }

    let visitorId = localStorage.getItem(KEY_VID);
    if (!visitorId || visitorId.length < 8) {
      visitorId = rid();
      localStorage.setItem(KEY_VID, visitorId);
    }
    window.YOLKO_VISITOR_ID = visitorId;
    // track.js, loaded just before this file, has already logged the page view and goes on to
    // record what the visitor does. This block only logs it when that file did not load.
    if (window.YOLKO_TRACK) return;

    let sessionId = sessionStorage.getItem(KEY_SID);
    if (!sessionId) {
      sessionId = rid().slice(0, 24);
      sessionStorage.setItem(KEY_SID, sessionId);
    }

    const incoming = {
      src: params.get("src") || params.get("utm_source") || "",
      utm_source: params.get("utm_source") || "",
      utm_medium: params.get("utm_medium") || "",
      utm_campaign: params.get("utm_campaign") || "",
      utm_content: params.get("utm_content") || "",
      utm_term: params.get("utm_term") || "",
      landing: location.href.slice(0, 300),
    };
    let attr = null;
    try { attr = JSON.parse(sessionStorage.getItem(KEY_ATTR) || "null"); } catch (_) {}
    if (incoming.src || incoming.utm_source) {
      attr = incoming;
      sessionStorage.setItem(KEY_ATTR, JSON.stringify(attr));
    }
    attr = attr || incoming;

    const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
    const payload = {
      visitorId,
      sessionId,
      src: attr.src || "direct",
      utm_source: attr.utm_source || "",
      utm_medium: attr.utm_medium || "",
      utm_campaign: attr.utm_campaign || "",
      utm_content: attr.utm_content || "",
      utm_term: attr.utm_term || "",
      path: location.pathname + location.search,
      landing: attr.landing || location.href.slice(0, 300),
      referrer: document.referrer || "",
      language: navigator.language || "",
      languages: Array.isArray(navigator.languages) ? navigator.languages.slice(0, 8) : [],
      tz: (Intl.DateTimeFormat().resolvedOptions().timeZone) || "",
      screenW: screen.width || null,
      screenH: screen.height || null,
      dpr: window.devicePixelRatio || null,
      viewportW: window.innerWidth || null,
      viewportH: window.innerHeight || null,
      platform: navigator.platform || "",
      touch: navigator.maxTouchPoints > 0 || "ontouchstart" in window,
      connection: conn ? (conn.effectiveType || conn.type || "") : "",
      colorScheme: window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
      deviceMemory: navigator.deviceMemory || null,
      cores: navigator.hardwareConcurrency || null,
      ua: navigator.userAgent || "",
    };

    const body = JSON.stringify(payload);
    const url = `${API_BASE}/api/visit`;
    fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      keepalive: true,
      credentials: "omit",
    }).catch(() => {});
  } catch (_) {}
})();



/* ---------- Every variety the shop sells this week ---------- */
// The Worker sends `shop`: the main cage 1.75kg tray, plus every other tray or dozen that has a
// price and stock (infra/catalogue.mjs). Nothing else is shown. With only the main tray in stock
// the order form looks exactly as it always has.
let SHOP = [];
let trayVariety = LEAD;
let mainTraysLeft = null;
const KIND_WORD = { cage: "cage", fr: "free range", cf: "cage free" };
const KIND_TITLE = { cage: "Cage", fr: "Free range", cf: "Cage free" };
const MAIN_TRAY_KEYS = { one: "tray1", two: "tray2", box: "box" };
const MAIN_TRAY_TEXT = {
  one: { name: "1 tray", eggs: "30 eggs" },
  two: { name: "2 trays", eggs: "60 eggs" },
  box: { name: "Full box", eggs: "180 eggs" },
};

function escHtml(t) {
  return String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function perEggText(price, eggs) {
  return Math.round((price / eggs) * 100) + "¢";
}

/** Learn this week's varieties: prices, names and egg counts for checkout. */
function learnShop(shop) {
  SHOP = Array.isArray(shop) ? shop.filter((v) => v && Array.isArray(v.options) && v.options.length) : [];
  SHOP.forEach((v) => {
    if (v.main) return;
    v.options.forEach((o) => {
      BUNDLES[o.key] = { label: o.label, price: o.price, eggs: o.eggs, kind: v.format, variety: v.id, fromShop: true, repeats: o.repeats !== false };
    });
  });
}

function shopVariety(id) {
  return SHOP.find((v) => v.id === id) || null;
}

function varietyOfKey(key) {
  return SHOP.find((v) => v.options.some((o) => o.key === key)) || null;
}

/** The tray the form starts on: the page's lead if it's on sale, else the main tray, else any tray. */
function homeTray() {
  const trays = SHOP.filter((v) => v.format === "tray");
  return (trays.find((v) => v.id === LEAD) || trays.find((v) => v.main) || trays[0] || { id: "cage1750" }).id;
}

/** Point the three tray cards at one tray variety: its keys, prices and egg counts. */
function setTrayVariety(id) {
  const picker = document.getElementById("tray-picker");
  if (!picker) return;
  const v = shopVariety(id);
  const main = !v || v.main;
  trayVariety = main ? "cage1750" : v.id;
  const checked = form?.querySelector('input[name="bundle"]:checked');
  const wasTray = Boolean(checked && picker.contains(checked));
  const wasOpt = wasTray ? checked.closest("[data-opt]")?.dataset.opt : null;
  picker.querySelectorAll("[data-opt]").forEach((label) => {
    const opt = label.dataset.opt;
    const input = label.querySelector("input");
    const o = main ? null : v.options.find((x) => x.option === opt);
    const key = main ? MAIN_TRAY_KEYS[opt] : o ? o.key : "";
    // A size marked data-link-only (the 1 pack) shows only on a visit from a link to it.
    // The cage tray has no 3 size (a cage regular's link shows it on the free range page).
    label.hidden = main ? !MAIN_TRAY_KEYS[opt] : !o || (label.hasAttribute("data-link-only") && !ONE_PACK_VISIT);
    input.disabled = label.hidden;
    if (label.hidden) return;
    input.value = key;
    const b = BUNDLES[key];
    // An 18 pack reads "2 packs", "3 packs", "Full box" (the free range box holds 9 packs).
    const unit = !main && v.eggs !== 30 ? "pack" : "tray";
    const COUNT = { one: 1, two: 2, three: 3 };
    label.querySelector(".bo-name").textContent = main
      ? MAIN_TRAY_TEXT[opt].name
      : COUNT[opt] ? `${COUNT[opt]} ${unit}${COUNT[opt] === 1 ? "" : "s"}` : "Full box";
    label.querySelector(".bo-eggs").textContent = main ? MAIN_TRAY_TEXT[opt].eggs : `${b.eggs} eggs`;
    const price = label.querySelector(".bo-price");
    price.id = "bp-" + key;
    price.textContent = "$" + b.price;
    const each = label.querySelector("[data-per-egg]");
    if (each) {
      each.dataset.perEgg = key;
      each.textContent = perEggText(b.price, b.eggs);
    }
  });
  // Keep the same size picked when the kind changes, or the nearest one this kind sells.
  if (wasTray) {
    const pick = [wasOpt, "two", "three", "one", "box"]
      .map((opt) => picker.querySelector(`[data-opt="${opt}"]:not([hidden]) input`))
      .find(Boolean);
    if (pick) {
      pick.checked = true;
      pick.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
  document.querySelectorAll('#tray-kinds input[name="trayVariety"]').forEach((r) => {
    r.checked = r.value === trayVariety;
  });
  // The line under "Order your eggs" names what is picked: the main tray is extra-large cage.
  const kindLine = document.querySelector(".order-head p span");
  if (kindLine) kindLine.textContent = `${KIND_TITLE[main ? "cage" : v.kind]} eggs.`;
  const legend = picker.querySelector("legend");
  if (legend) legend.textContent = main ? "Cage egg trays (30 eggs)" : `${KIND_TITLE[v.kind]} ${v.eggs === 30 ? "trays" : "packs"} (${v.eggs} eggs)`;
  refreshStockNote();
  refreshSubmitPrice();
}

/**
 * Free range or cage, above the sizes, only when more than one tray is on sale (Kanna, 5 Dec 2026:
 * "option for free range and cage ... on top of the packs"). The page's lead comes first. Each tab
 * says only its kind ("Free range", "Cage"); the full name is used only if two trays share a kind.
 */
function renderTrayKinds() {
  const box = document.getElementById("tray-kinds");
  if (!box) return;
  const trays = SHOP.filter((v) => v.format === "tray").sort((a, b) => (b.id === LEAD) - (a.id === LEAD));
  if (trays.length < 2) {
    box.hidden = true;
    box.innerHTML = "";
    // No tray on sale at all on the free range page: keep its own words, the stock line says sold out.
    if (trays.length || LEAD_IS_MAIN) setTrayVariety(homeTray());
    return;
  }
  if (!trays.some((v) => v.id === trayVariety)) trayVariety = homeTray();
  const shared = (v) => trays.filter((t) => t.kind === v.kind).length > 1;
  box.innerHTML = trays.map((v) => `<label class="kind-chip">
      <input type="radio" name="trayVariety" value="${escHtml(v.id)}"${v.id === trayVariety ? " checked" : ""}>
      <span>${escHtml(shared(v) ? v.name : KIND_TITLE[v.kind])}</span>
    </label>`).join("");
  box.hidden = false;
  setTrayVariety(trayVariety);
}

/** One row of dozens for each kind that has any on sale. */
function renderDozens() {
  const box = document.getElementById("dozen-pickers");
  if (!box) return;
  const checked = form?.querySelector('input[name="bundle"]:checked');
  const keep = checked && box.contains(checked) ? checked.value : null;
  box.innerHTML = ["cage", "fr", "cf"].map((kind) => {
    const list = SHOP
      .filter((v) => v.format === "dozen" && v.kind === kind)
      .map((v) => ({ v, o: v.options.find((o) => o.option === "dozen") }))
      .filter((x) => x.o);
    if (!list.length) return "";
    return `<fieldset class="picker-dozen">
      <legend>${KIND_TITLE[kind]} eggs, a dozen</legend>
      <div class="picker">${list.map(({ v, o }) => `<label class="bundle-opt">
        <input type="radio" name="bundle" value="${escHtml(o.key)}"${o.key === keep ? " checked" : ""}>
        <span class="bo-name">${escHtml(v.weight)}</span>
        <span class="sr-only"><span class="bo-eggs">12 ${KIND_WORD[kind]} eggs</span>, <span class="bo-price" id="bp-${escHtml(o.key)}">$${o.price}</span></span>
      </label>`).join("")}</div>
    </fieldset>`;
  }).join("");
  placeThumbs();
  // A dozen that sold out since the page loaded: go back to the trays.
  if (keep && !form.querySelector('input[name="bundle"]:checked')) {
    const tray = form.querySelector('#tray-picker [data-opt="two"]:not([hidden]) input') || form.querySelector('#tray-picker input:not(:disabled)');
    if (tray) {
      tray.checked = true;
      tray.dispatchEvent(new Event("change", { bubbles: true }));
    }
  }
}

/** "24 trays left this week." for whatever is picked: the main tray, another tray or a dozen. */
function refreshStockNote() {
  if (!stockNote) return;
  const v = varietyOfKey(currentBundle());
  if (!v || v.main) {
    if (!Number.isFinite(mainTraysLeft)) return;
    // The cage tray is off the shop and the picked egg isn't on sale (the free range page, sold out).
    if (!shopVariety("cage1750")) {
      stockNote.textContent = "Sold out this week. Check back Wednesday.";
      stockNote.classList.add("is-out");
      stockNote.hidden = false;
      return;
    }
    stockNote.textContent = mainTraysLeft > 0
      ? `${mainTraysLeft} ${mainTraysLeft === 1 ? "tray" : "trays"} left this week`
      : "Sold out this week. Check back Wednesday.";
    // The dot is green only while there is something to buy.
    stockNote.classList.toggle("is-out", mainTraysLeft <= 0);
    stockNote.hidden = false;
    return;
  }
  const unit = v.format === "dozen" ? ["dozen", "dozens"] : v.eggs === 30 ? ["tray", "trays"] : ["pack", "packs"];
  stockNote.textContent = `${v.left} ${v.left === 1 ? unit[0] : unit[1]} left this week`;
  stockNote.classList.remove("is-out");
  stockNote.hidden = false;
}

document.getElementById("tray-kinds")?.addEventListener("change", (e) => {
  if (e.target && e.target.name === "trayVariety") setTrayVariety(e.target.value);
});
form?.addEventListener("change", (e) => {
  if (e.target && e.target.name === "bundle") refreshStockNote();
});

/**
 * A post for another kind of egg links to it, e.g. /?b=fr1000x18-2#order. Those options only exist
 * once the shop's settings arrive, so the pick waits for them, once. If that kind isn't on sale
 * this week the form keeps the usual tray and the stock line says so (the shop has no pop-ups).
 */
let linkedPickDone = false;
function pickLinkedOption() {
  if (linkedPickDone) return;
  linkedPickDone = true;
  const params = new URLSearchParams(location.search);
  let key = params.get("b") || document.documentElement.getAttribute("data-ad-bundle") || "";
  if (!key) return;
  // An "Order weekly" link (repeat=1 or 2) after a 1 pack link: weekly starts at 2 packs.
  if (/^[12]$/.test(params.get("repeat") || "") && BUNDLES[key]?.kind === "tray" && !canRepeat(key) && BUNDLES[key].variety) key = `${BUNDLES[key].variety}-2`;
  const MAIN_OPT = { tray1: "one", tray2: "two", box: "box" };
  if (MAIN_OPT[key] && shopVariety("cage1750")) {
    if (LEAD_IS_MAIN) return; // the form already starts on the cage tray
    selectBundle(key);
    return;
  }
  // An old cage tray link while cage trays are off the shop: the same size of the tray on sale.
  if (MAIN_OPT[key]) {
    const home = shopVariety(homeTray());
    const o = home && (home.options.find((x) => x.option === MAIN_OPT[key]) || home.options.find((x) => x.option === "two"));
    if (o) selectBundle(o.key);
    return;
  }
  if (selectBundle(key)) return;
  // The kind is on sale but not that size (a full box with fewer packs left than a box holds):
  // open the kind on two, or the nearest size it still sells.
  const same = SHOP.find((v) => !v.main && key.startsWith(v.id + "-"));
  const near = same && ["two", "three", "one", "box"].map((opt) => same.options.find((o) => o.option === opt)).find(Boolean);
  if (near && selectBundle(near.key)) return;
  const kind = (/^(fr|cf|cage)\d/.exec(key) || [])[1];
  if (!kind || !stockNote) return;
  stockNote.textContent = `${KIND_TITLE[kind]} eggs aren't on sale this week`;
  stockNote.classList.add("is-out");
  stockNote.hidden = false;
}

/** Pick an option by its key, switching the tray kind first when it belongs to another tray. */
function selectBundle(key) {
  const v = varietyOfKey(key);
  if (v && v.format === "tray" && v.id !== trayVariety) setTrayVariety(v.id);
  const input = [...(form?.querySelectorAll('input[name="bundle"]') || [])].find((i) => i.value === String(key));
  if (!input || input.disabled || input.closest("[hidden]")) return false;
  input.checked = true;
  input.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

function applySettings(settings) {
  const p = settings.prices || {};
  BUNDLE_KEYS.forEach((key) => {
    if (Number.isFinite(Number(p[key])) && Number(p[key]) > 0) {
      BUNDLES[key].price = Number(p[key]);
    }
  });

  const p1 = BUNDLES.tray1.price;

  if (LEAD_IS_MAIN) {
    cacheTray1Price(p1);
    applyChalkPriceImage(p1);

    // Hero
    const leadStrong = document.querySelector(".hero-sub strong");
    if (leadStrong) leadStrong.textContent = `$${p1}`;

    // Mobile bar
    const ctaStrong = document.querySelector(".mobile-cta-text strong");
    if (ctaStrong) ctaStrong.textContent = `30 eggs · $${p1}`;
  }

  // Form options and submit chip
  BUNDLE_KEYS.forEach((key) => {
    const el = document.getElementById("bp-" + key);
    if (el) el.textContent = "$" + BUNDLES[key].price;
  });
  applyPriceLabels();
  refreshSubmitPrice();

  // Every other tray and dozen the shop sells this week, then the stock note for what's picked
  const stock = Number(settings.traysAvailable);
  if (Number.isFinite(stock)) mainTraysLeft = stock;
  learnShop(settings.shop);
  // The lead pack's prices ([data-price="fr1000x18-1"]) are known only now.
  if (!LEAD_IS_MAIN) applyPriceLabels();
  renderTrayKinds();
  renderDozens();
  refreshStockNote();
  refreshSubmitPrice();
  pickLinkedOption();

  // Product type from admin (cage trays or free-range packs). The free range page says its own.
  if (LEAD_IS_MAIN) applyProductType(settings.trayWeight);

  // Pickup days and hours
  if (settings.pickup) applyPickup(settings.pickup);

  // Keep SERP/social/JSON-LD in sync with live admin settings
  if (LEAD_IS_MAIN) applySeoMeta(settings);
  else applyLeadSeo();
}

/** The free range page's structured data follows the live pack prices (ids #product-<key>). */
function applyLeadSeo() {
  const script = document.getElementById("yolko-jsonld");
  if (!script) return;
  let data;
  try {
    data = JSON.parse(script.textContent);
  } catch {
    return;
  }
  const v = shopVariety(LEAD);
  (Array.isArray(data["@graph"]) ? data["@graph"] : []).forEach((node) => {
    const key = /#product-(.+)$/.exec(String((node && node["@id"]) || ""))?.[1];
    if (!key || !BUNDLES[key] || !node.offers) return;
    node.offers.price = Number(BUNDLES[key].price).toFixed(2);
    node.offers.availability = v && v.options.some((o) => o.key === key) ? "https://schema.org/InStock" : "https://schema.org/OutOfStock";
  });
  script.textContent = JSON.stringify(data);
}

/** Every [data-price] and [data-per-egg] on the page follows the live admin prices. */
function applyPriceLabels() {
  document.querySelectorAll("[data-price]").forEach((el) => {
    const b = BUNDLES[el.dataset.price];
    if (b) el.textContent = "$" + b.price;
  });
  document.querySelectorAll("[data-per-egg]").forEach((el) => {
    const b = BUNDLES[el.dataset.perEgg];
    if (b && b.eggs) el.textContent = Math.round((b.price / b.eggs) * 100) + "¢";
  });
}

function setMetaContent(attr, key, value) {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", value);
}

function applySeoMeta(settings) {
  const p1 = BUNDLES.tray1.price;
  const priceKey = chalkPriceKey(p1);
  const p2 = BUNDLES.tray2.price;
  const pBox = BUNDLES.box.price;
  // Same wording as the static <title>/description in index.html, with live prices.
  const title = `Fresh Eggs Delivered in Sydney | 30 for $${p1} | YOLKO`;
  const description = `Cheap, fresh Pace Farm eggs delivered across Sydney every Saturday. 30-egg tray $${p1}, two trays $${p2}, 180-egg box $${pBox}. Flat $5 delivery within 45 km.`;
  const ogDescription = description;
  const image = `https://getyolko.com/assets/chalk-tray/${priceKey}-1536.jpg?v=${CHALK_ASSET_VER}`;
  const imageAlt = chalkAlt(priceKey);

  document.title = title;
  setMetaContent("name", "description", description);
  setMetaContent("property", "og:title", title);
  setMetaContent("property", "og:description", ogDescription);
  setMetaContent("property", "og:image", image);
  setMetaContent("property", "og:image:alt", imageAlt);
  setMetaContent("name", "twitter:title", title);
  setMetaContent("name", "twitter:description", ogDescription);
  setMetaContent("name", "twitter:image", image);
  setMetaContent("name", "twitter:image:alt", imageAlt);

  const script = document.getElementById("yolko-jsonld");
  if (!script) return;
  let data;
  try {
    data = JSON.parse(script.textContent);
  } catch {
    return;
  }
  const graph = Array.isArray(data["@graph"]) ? data["@graph"] : [];
  const business = graph.find((n) => n && n["@id"] === "https://getyolko.com/#business");
  const product = graph.find((n) => n && n["@id"] === "https://getyolko.com/#product-tray");
  const product2 = graph.find((n) => n && n["@id"] === "https://getyolko.com/#product-tray2");
  const productBox = graph.find((n) => n && n["@id"] === "https://getyolko.com/bulk-eggs-sydney#product-box");

  if (business) {
    business.image = [image];
    business.description = `Fresh Pace Farm egg trays delivered to homes and cafés across Sydney on Saturday mornings. 30 eggs for $${p1}, flat $${DELIVERY_FEE} delivery within 45 km.`;
    business.priceRange = `$${p1}-$${pBox}`;
  }

  // Same wording as infra/build-pages.mjs, with live prices.
  const soldOut = Number(settings.traysAvailable) === 0;
  [
    [product, p1, `30 fresh Pace Farm eggs for $${p1}. Delivered Saturday mornings in Sydney.`],
    [product2, p2, `Two 30-egg Pace Farm trays for $${p2}. Delivered Saturday mornings in Sydney.`],
    [productBox, pBox, `Six 30-egg Pace Farm XL cage trays, 180 eggs, for $${pBox}. Saturday delivery across Sydney.`],
  ].forEach(([node, price, text]) => {
    if (!node || !node.offers || typeof node.offers !== "object") return;
    node.image = [image];
    node.description = text;
    node.offers.price = Number(price).toFixed(2);
    node.offers.availability = soldOut ? "https://schema.org/OutOfStock" : "https://schema.org/InStock";
  });

  script.textContent = JSON.stringify(data);
}

const PRODUCT_TYPES = {
  "1.75": {
    faq: "Pace Farm extra-large eggs (cage), 30 to a 1.75 kg tray. The same brand as the supermarket, for less.",
  },
  "1.5": {
    faq: "Pace Farm large eggs (cage), 30 to a 1.5 kg tray. The same brand as the supermarket, for less.",
  },
  "fr-700": {
    faq: "Pace Farm free range eggs, 700g pack. The same brand you'll find in the big supermarkets, for less.",
  },
  "fr-600": {
    faq: "Pace Farm free range eggs, 600g pack. The same brand you'll find in the big supermarkets, for less.",
  },
};

function applyProductType(key) {
  const product = PRODUCT_TYPES[key] || PRODUCT_TYPES["1.75"];
  const faqEggs = document.getElementById("faq-eggs");
  if (faqEggs) faqEggs.textContent = product.faq + otherTraysLine();
}

/** " Free range 18 packs this week too: 18 eggs, 1 kg a pack, $11 a pack." for each other tray on sale. */
function otherTraysLine() {
  return SHOP.filter((v) => !v.main && v.format === "tray").map((v) => {
    const one = v.options.find((o) => o.option === "one") || v.options[0];
    const unit = v.eggs === 30 ? "tray" : "pack";
    const name = v.eggs === 30 ? `${KIND_TITLE[v.kind]} trays` : `${KIND_TITLE[v.kind]} ${v.eggs} packs`;
    const weight = String(v.weight).replace(/(\d)(k?g)$/, "$1\u00a0$2");
    const price = one.packs === 1 ? `$${one.price} a ${unit}` : `$${one.price} for ${one.packs} ${unit}s`;
    return ` ${name} this week too: ${v.eggs} eggs, ${weight} a ${unit}, ${price}.`;
  }).join("");
}

function formatTime(hhmm) {
  const [h, m] = String(hhmm).split(":").map(Number);
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${hour12} ${suffix}` : `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

// (WEEK_DAYS, DAY_INDEX and MONTHS are declared further up, before the links that pick Weekly.)

// Next pickup date for a weekday, Sydney time, always at least tomorrow.
// Booking today for today isn't possible; orders roll to the next market day.
// Uses the Australia/Sydney zone directly so it stays correct across daylight
// saving (UTC+10 in winter, UTC+11 in summer) regardless of the viewer's zone.
/** The next delivery day by Sydney's calendar, as a UTC-midnight Date. */
function nextPickupDay(dayName) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Australia/Sydney",
    year: "numeric", month: "numeric", day: "numeric", weekday: "short",
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type)?.value;
  const todayIdx = DAY_INDEX[{ Sun: "Sunday", Mon: "Monday", Tue: "Tuesday", Wed: "Wednesday", Thu: "Thursday", Fri: "Friday", Sat: "Saturday" }[get("weekday")]];

  // Anchor on Sydney's calendar date as a UTC instant, then add whole days.
  // No fixed offset, so DST transitions never shift the result by a day.
  const base = Date.UTC(Number(get("year")), Number(get("month")) - 1, Number(get("day")));
  let ahead = (DAY_INDEX[dayName] - todayIdx + 7) % 7;
  if (ahead === 0) ahead = 7;
  // Saturday orders close Thursday night, so from Friday they go to the Saturday after.
  // The Worker applies the same rule when it saves the order.
  if (dayName === "Saturday" && todayIdx === DAY_INDEX.Friday) ahead += 7;
  return new Date(base + ahead * 86400 * 1000);
}

function nextPickupDate(dayName) {
  const d = nextPickupDay(dayName);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/**
 * The first Thursday a weekly (1) or fortnightly (2) order charges the saved card: two days
 * before its second delivery. The Worker counts the same way (startSubscription).
 */
function repeatChargeDate(every) {
  const d = new Date(nextPickupDay("Saturday").getTime() + (7 * every - 2) * 86400 * 1000);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

// The homepage's weekly panel (index.html .weekly-run) shows four Saturdays of one order,
// starting with the Saturday a new order goes to now. data-run-week counts weeks from it
// (0, 2, 4, 6: a fortnightly order, the main subscription since 2 Dec 2026).
(function fillWeeklyRun() {
  const first = nextPickupDay("Saturday").getTime();
  document.querySelectorAll("[data-run-week]").forEach((el) => {
    const d = new Date(first + 7 * Number(el.dataset.runWeek) * 86400 * 1000);
    el.textContent = `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
  });
})();
const DAY_BEFORE = {
  Monday: "Sunday", Tuesday: "Monday", Wednesday: "Tuesday", Thursday: "Wednesday",
  Friday: "Thursday", Saturday: "Friday", Sunday: "Saturday",
};
const SHORT_DAY = {
  Monday: "Mon", Tuesday: "Tue", Wednesday: "Wed", Thursday: "Thu",
  Friday: "Fri", Saturday: "Sat", Sunday: "Sun",
};

function applyPickupDaysOnly(pickup) {
  const enabledDays = WEEK_DAYS.filter((d) => pickup[d]?.enabled);
  const previousChoice = (() => {
    const checked = document.querySelector('input[name="pickupDay"]:checked');
    return checked ? checked.value : "Saturday";
  })();
  const seg = document.getElementById("day-seg");
  if (!seg) return;
  const pick = enabledDays.includes(previousChoice) ? previousChoice : enabledDays[enabledDays.length - 1];
  seg.innerHTML = enabledDays.map((day) => {
    const hours = `${formatTime(pickup[day].open)} to ${formatTime(pickup[day].close)}`;
    return `<label class="seg-opt">
      <input type="radio" name="pickupDay" value="${day}"${day === pick ? " checked" : ""}>
      <span class="seg-day">${day} ${nextPickupDate(day)}</span>
      <span class="seg-hours">${hours}</span>
    </label>`;
  }).join("");
}

function applyPickup(pickup) {
  window.__YOLKO_PICKUP = pickup;

  // The second line of the bar. The first line holds a price <span> too, so pick the direct child.
  const ctaSpan = document.querySelector(".mobile-cta-text > span");
  if (ctaSpan) ctaSpan.textContent = "Saturday delivery";

  const buyBtn = document.getElementById("buynow-btn");
  if (buyBtn) buyBtn.disabled = false;
  syncFulfillmentUI();
}

syncFulfillmentUI();
const settingsReady = fetch(`${API_BASE}/api/settings`)
  .then((r) => (r.ok ? r.json() : null))
  .then((s) => { if (s) applySettings(s); })
  .catch(() => { syncFulfillmentUI(); });

/* ---------- Payment confirmation on return from Stripe ---------- */
function cookieValue(name) {
  const m = document.cookie.match(new RegExp("(?:^|; )" + name.replace(/[$()*+.?[\\\]^{|}]/g, "\\$&") + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : "";
}

function trackMetaPurchase(purchase) {
  if (!purchase || typeof fbq !== "function") return;
  try {
    fbq(
      "track",
      "Purchase",
      {
        value: Number(purchase.value) || 0,
        currency: purchase.currency || "AUD",
        content_name: purchase.contentName || "eggs",
        content_type: "product",
        num_items: Math.max(1, Number(purchase.numItems) || 1),
      },
      { eventID: String(purchase.eventId || "") }
    );
  } catch (_) { /* ignore pixel errors */ }
}

const paidSession = new URLSearchParams(location.search).get("paid");
if (paidSession && paidSession.startsWith("cs_")) {
  clearFormDraft();
  clearOpenCheckout();
  history.replaceState(null, "", location.pathname);
  const fbp = cookieValue("_fbp");
  const fbc = cookieValue("_fbc");
  const qs = new URLSearchParams({ session: paidSession });
  if (fbp) qs.set("fbp", fbp);
  if (fbc) qs.set("fbc", fbc);
  fetch(`${API_BASE}/api/confirm-payment?${qs}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && d.paid) {
        clearReferral();
        showShareSheet(d.share && d.share.link, d.order);
        trackMetaPurchase(d.purchase);
      }
    })
    .catch(() => {});
}

/** Form problems and reorder notes go in a line above Buy now: the shop has no pop-ups. */
const formMsg = document.getElementById("form-msg");
function showFormMessage(text, isError = true) {
  formMsg.textContent = text;
  formMsg.classList.toggle("info", !isError);
  formMsg.hidden = false;
}
form.addEventListener("input", () => {
  formMsg.hidden = true;
});

// The messages (this one and the friend's free delivery note) share a row right above the
// pay bar. The row is only there while one of them is showing, so nothing leaves a gap.
const orderMsgs = document.getElementById("order-msgs");
function syncOrderMsgs() {
  const off = ![...orderMsgs.children].some((el) => !el.hidden);
  if (orderMsgs.hidden !== off) orderMsgs.hidden = off;
  const details = orderMsgs.closest(".order-details");
  if (details) details.classList.toggle("has-msg", !off);
}
if (orderMsgs) {
  new MutationObserver(syncOrderMsgs).observe(orderMsgs, { attributes: true, attributeFilter: ["hidden"], subtree: true });
  syncOrderMsgs();
}

// Validate the form and collect the booking; returns null after flagging errors
function collectBooking() {
  const data = new FormData(form);
  const name = String(data.get("name") || "").trim();
  const phoneDigits = normaliseAuMobile(data.get("phone") || "");
  const bundleKey = String(data.get("bundle") || "tray1");
  const fulfillment = currentFulfillment();
  const pickupDay = fulfillment === "delivery" ? "Saturday" : String(data.get("pickupDay") || "Saturday");
  const deliveryStreet = String(data.get("deliveryStreet") || "").trim();
  const deliverySuburb = String(data.get("deliverySuburb") || "").trim();
  const deliveryCity = String(data.get("deliveryCity") || "Sydney").trim() || "Sydney";
  const deliveryPostcode = String(data.get("deliveryPostcode") || "").replace(/\D/g, "").slice(0, 4);
  const bundle = BUNDLES[bundleKey] || BUNDLES.tray1;
  const quantity = currentQuantity();
  const repeat = currentRepeat();
  const deliveryFee = fulfillment === "delivery" && !repeat ? DELIVERY_FEE : 0;

  // Top to bottom, the way the form reads. Every problem shows at once; the first gets the focus.
  const problems = [];
  if (fulfillment === "delivery") {
    if (deliveryStreet.length < 3) problems.push([document.getElementById("delivery-street"), "Add your street address"]);
    const noSuburb = !deliverySuburb;
    const badPostcode = !/^2\d{3}$/.test(deliveryPostcode);
    if (noSuburb) problems.push([suburbInput, ""]);
    if (badPostcode) problems.push([postcodeInput, ""]);
    if (noSuburb || badPostcode) {
      setZoneHint(
        "fix",
        noSuburb && !deliveryPostcode
          ? "Add your suburb and postcode"
          : noSuburb
            ? "Add your suburb"
            : deliveryPostcode
              ? "Enter a 4-digit Sydney postcode"
              : "Add your postcode"
      );
    }
  }
  // The shop turns away one or two letters and anything that looks like a link.
  if (name.length < 2 || /^[a-z]{1,2}$/i.test(name) || /https?:|www\.|@/i.test(name)) {
    problems.push([document.getElementById("name"), name ? "Add your full name" : "Add your name"]);
  }
  if (!isValidAuMobile(phoneDigits)) {
    problems.push([phoneInput, phoneDigits ? "Enter an Australian mobile, like 0412 345 678" : "Add your mobile number"]);
  }
  if (problems.length) {
    formMsg.hidden = true;
    problems.forEach(([input, text]) => markInvalid(input, text));
    showFirstInvalid(problems[0][0]);
    return null;
  }

  const deliveryAddress =
    fulfillment === "delivery"
      ? [deliveryStreet, deliverySuburb, deliveryCity, deliveryPostcode].filter(Boolean).join(", ")
      : "";

  return {
    name,
    phoneDigits,
    phone: formatAuMobile(phoneDigits),
    bundleKey,
    fulfillment,
    deliveryStreet: fulfillment === "delivery" ? deliveryStreet : "",
    deliverySuburb: fulfillment === "delivery" ? deliverySuburb : "",
    deliveryCity: fulfillment === "delivery" ? deliveryCity : "",
    deliveryPostcode: fulfillment === "delivery" ? deliveryPostcode : "",
    deliveryAddress,
    deliveryFee,
    pickupDay,
    pickupDate: nextPickupDate(pickupDay),
    quantity,
    total: bundle.price * quantity + deliveryFee,
    orderLabel: describeOrder(bundleKey, quantity),
    // A weekly or fortnightly order gets its own Thursday notice, so the reminder row is not shown.
    remind: !repeat && data.get("remind") === "1",
    repeat,
    ref: referral ? referral.code : "",
    company: String(data.get("yolko_hp") || data.get("company") || "").trim(),
  };
}

function createOrder(b) {
  return ensureOrderToken()
    .then((token) =>
      fetch(`${API_BASE}/api/orders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: b.name,
          phone: b.phoneDigits,
          bundle: b.bundleKey,
          pickupDay: b.pickupDay,
          pickupDate: b.pickupDate,
          quantity: b.quantity,
          fulfillment: b.fulfillment,
          deliveryStreet: b.deliveryStreet || "",
          deliverySuburb: b.deliverySuburb || "",
          deliveryCity: b.deliveryCity || "",
          deliveryPostcode: b.deliveryPostcode || "",
          deliveryAddress: b.deliveryAddress || "",
          yolko_hp: b.company || "",
          company: b.company || "",
          remind: !!b.remind,
          ref: b.ref || "",
          token: token || "",
          visitorId: window.YOLKO_VISITOR_ID || "",
        }),
      })
    )
    .then(async (r) => {
      orderToken = null;
      orderTokenAt = 0;
      if (r.status === 429) return { error: "rate" };
      if (r.status === 403) {
        const d = await r.json().catch(() => ({}));
        if (d.code === "geo") return { error: "geo" };
        return { error: "blocked" };
      }
      if (!r.ok) {
        const d = await r.json().catch(() => ({}));
        if (d.code === "delivery_day") return { error: "delivery_day" };
        if (d.code === "delivery_range") {
          return {
            error: "delivery_range",
            message: d.error || "Outside our 45 km delivery area.",
            roadKmEstimate: d.roadKmEstimate,
          };
        }
        if (d.code === "delivery_address") {
          return { error: "delivery_address", message: d.error || "Check your delivery address." };
        }
        return null;
      }
      return r.json();
    })
    .then((d) => {
      if (!d) return null;
      if (d.error) return d;
      if (d.deliveryAddress) b.deliveryAddress = d.deliveryAddress;
      if (d.deliveryKm != null) b.deliveryKm = d.deliveryKm;
      if (d.id) saveOpenCheckout(d.id, b);
      prefetchOrderToken();
      return d.id ? { id: d.id, price: d.price, deliveryFee: d.deliveryFee, deliveryKm: d.deliveryKm, deliveryAddress: d.deliveryAddress, reused: !!d.reused } : null;
    })
    .catch(() => {
      orderToken = null;
      orderTokenAt = 0;
      prefetchOrderToken();
      return null;
    });
}

let orderToken = null;
let orderTokenAt = 0;

function prefetchOrderToken() {
  fetch(`${API_BASE}/api/order-token`)
    .then((r) => (r.ok ? r.json() : null))
    .then((d) => {
      if (d && d.token) {
        orderToken = d.token;
        orderTokenAt = Date.now();
      }
    })
    .catch(() => {});
}

async function ensureOrderToken() {
  if (!orderToken || Date.now() - orderTokenAt > 8 * 60 * 1000) {
    try {
      const r = await fetch(`${API_BASE}/api/order-token`);
      const d = r.ok ? await r.json() : null;
      orderToken = d && d.token ? d.token : null;
      orderTokenAt = Date.now();
    } catch {
      orderToken = null;
      orderTokenAt = 0;
    }
  }
  return orderToken;
}

prefetchOrderToken();
document.getElementById("order")?.addEventListener("pointerdown", prefetchOrderToken, { once: true, passive: true });
document.getElementById("order")?.addEventListener("focusin", prefetchOrderToken, { once: true });

function goToCheckout(url) {
  if (!url) return false;
  // The visit log notes that checkout was reached, before the page leaves for Stripe.
  try { window.YOLKO_TRACK?.mark("checkout"); } catch {}
  try {
    window.location.replace(url);
  } catch {
    window.location.href = url;
  }
  // iOS sometimes ignores async redirects; force via tap-equivalent <a>.
  setTimeout(() => {
    if (document.visibilityState === "visible") {
      const a = document.createElement("a");
      a.href = url;
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
    }
  }, 400);
  return true;
}

async function openCheckout(orderId) {
  try {
    if (!orderId) return { ok: false, error: "no order" };
    const res = await fetch(`${API_BASE}/api/checkout`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderId }),
    });
    const d = await res.json().catch(() => ({}));
    if (!d.url) {
      return { ok: false, error: d.detail || d.error || "checkout failed" };
    }
    goToCheckout(d.url);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || "checkout failed" };
  }
}

/** Fast path: one request creates/reuses the order and returns a Stripe URL. */
async function buyNowCheckout(b) {
  // Prefer existing unpaid order → /api/checkout (no geo, one Stripe call).
  // Only the same order: anything changed on the form since (size, address, how often) starts a new one.
  const fp = bookingFingerprint(b);
  const reusedId = loadMatchingCheckout(b) || (lastOrderFp === fp ? lastOrderId : null);
  if (reusedId) {
    const reuse = await openCheckout(reusedId);
    if (reuse.ok) return { ok: true };
    clearOpenCheckout();
    lastOrderId = null;
    lastOrderFp = "";
  }

  const token = (await ensureOrderToken()) || "";
  const res = await fetch(`${API_BASE}/api/buy-now`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
          visitorId: window.YOLKO_VISITOR_ID || "",
      name: b.name,
      phone: b.phoneDigits,
      bundle: b.bundleKey,
      pickupDay: b.pickupDay,
      pickupDate: b.pickupDate,
      quantity: b.quantity,
      fulfillment: b.fulfillment,
      deliveryStreet: b.deliveryStreet || "",
      deliverySuburb: b.deliverySuburb || "",
      deliveryCity: b.deliveryCity || "",
      deliveryPostcode: b.deliveryPostcode || "",
      deliveryAddress: b.deliveryAddress || "",
      yolko_hp: b.company || "",
      remind: !!b.remind,
      repeat: b.repeat || 0,
      ref: b.ref || "",
      // From a reminder's Order again link: lets a cage regular buy cage trays (see applyReorder).
      reorder: window.YOLKO_REORDER || "",
      token,
    }),
  });
  orderToken = null;
  orderTokenAt = 0;
  prefetchOrderToken();
  const d = await res.json().catch(() => ({}));
  if (res.status === 429) return { error: "rate" };
  // The shop's own words are only shown for stock (see startBuyNow); `code` picks the line.
  if (!res.ok || !d.url) return { error: String(d.code || "failed"), message: String(d.error || "") };
  if (d.orderId || d.id) {
    lastOrderId = d.orderId || d.id;
    lastOrderFp = fp;
    saveOpenCheckout(lastOrderId, b);
  }
  if (d.deliveryAddress) b.deliveryAddress = d.deliveryAddress;
  if (d.price != null) b.total = d.price;
  goToCheckout(d.url);
  return { ok: true, url: d.url };
}

function showConfirmation(b) {
  const isDelivery = b.fulfillment === "delivery";
  const message = [
    isDelivery
      ? "Hi! I'd like to book eggs for delivery."
      : "Hi! I'd like to book eggs.",
    `Name: ${b.name}`,
    `Phone: ${b.phone}`,
    `Order: ${b.orderLabel}`,
    isDelivery
      ? `Delivery: Saturday ${b.pickupDate}`
      : `Pickup: ${b.pickupDay} ${b.pickupDate}`,
    isDelivery ? `Address: ${b.deliveryAddress}` : null,
    isDelivery ? `Delivery fee: $${b.deliveryFee}` : null,
    `Total: $${b.total}`,
  ].filter(Boolean).join("\n");
  lastOrderMessage = message;

  doneSummary.textContent = isDelivery
    ? `Thanks ${b.name.split(" ")[0]}! Here are your order details.`
    : `Thanks ${b.name.split(" ")[0]}! Here are your pickup details.`;
  receipt.name.textContent = b.name;
  receipt.phone.textContent = b.phone;
  receipt.order.textContent = b.orderLabel;
  receipt.pickup.textContent = isDelivery
    ? `Saturday ${b.pickupDate} delivery · ${b.deliveryAddress}`
    : `${b.pickupDay} ${b.pickupDate}`;
  receipt.total.textContent = `$${b.total}`;

  const hint = document.querySelector(".done-hint");
  if (hint) hint.textContent = "Keep this screen for your records.";

  const number = String(config.whatsappNumber || "").replace(/\D/g, "");
  if (number) {
    whatsappLink.href = `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
    whatsappLink.hidden = false;
  } else {
    whatsappLink.hidden = true;
  }

  stripeLink.textContent = `Pay $${b.total} online for priority`;
  stripeLink.href = "#";
  stripeLink.hidden = false;
  document.getElementById("pay-perk").hidden = false;
  stripeLink.onclick = async (e) => {
    e.preventDefault();
    stripeLink.textContent = "Opening secure checkout…";
    const result = await openCheckout(lastOrderId);
    if (!result.ok) {
      stripeLink.textContent = isDelivery ? "Payment unavailable, pay on delivery" : "Payment unavailable, pay on pickup";
    }
  };

  orderSection.hidden = true;
  doneSection.hidden = false;
  mobileCta.classList.remove("show");
  mobileCta.inert = true;
  doneSection.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
}

// Buy now: only CTA. Create/reuse order + Stripe session.
const buynowBtn = document.getElementById("buynow-btn");
const buynowLabel = document.getElementById("buynow-label");

async function startBuyNow() {
  const booking = collectBooking();
  if (!booking) return;
  // Kept for this tab, so stepping back from the pay page does not empty the form.
  saveFormDraft();

  buynowBtn.disabled = true;
  buynowBtn.setAttribute("aria-busy", "true");
  buynowLabel.textContent = "Opening…";

  const stopBusy = () => {
    buynowBtn.disabled = false;
    buynowBtn.removeAttribute("aria-busy");
    buynowLabel.textContent = buyWord();
  };
  const failBuy = (msg) => {
    stopBusy();
    showFormMessage(msg);
    formMsg.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "nearest" });
  };
  // The address is outside the area, or the shop can't place it: the line under the address
  // says so once, beside the boxes to change. No second message above the button.
  const failAddress = async (code) => {
    await refreshDeliveryZoneHint();
    if (zoneState !== "out" && zoneState !== "unknown") {
      if (code === "delivery_range") setZoneHint("out", `We don't deliver to ${typedSuburb() || "that suburb"} yet`);
      else setZoneUnknown();
    }
    stopBusy();
    [suburbInput, postcodeInput].forEach((input) => markInvalid(input, ""));
    zoneHint.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "center" });
  };

  try {
    const result = await buyNowCheckout(booking);
    if (result?.ok) return;
    const code = String(result?.error || "");
    if (code === "delivery_range" || code === "delivery_address") {
      await failAddress(code);
      return;
    }
    if (code === "rate") {
      failBuy(`Too many tries from this phone. Wait a minute, then tap ${buyWord()} again.`);
      return;
    }
    // Written for shoppers by the stock rules, e.g. "Free range trays are sold out this week."
    if (["sold_out", "stock", "not_sold"].includes(code) && result.message) {
      failBuy(result.message);
      return;
    }
    if (code.startsWith("token_")) {
      failBuy(`This page has been open a while. Refresh it, then tap ${buyWord()} again.`);
      return;
    }
    failBuy(`Couldn’t open payment. Tap ${buyWord()} again.`);
  } catch {
    failBuy("Couldn’t reach the shop. Check your connection and try again.");
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  await startBuyNow();
});

copyButton.addEventListener("click", async () => {
  if (!lastOrderMessage) return;

  try {
    await navigator.clipboard.writeText(lastOrderMessage);
    copyButton.textContent = "Copied!";
  } catch {
    copyButton.textContent = "Copy failed";
  }

  setTimeout(() => {
    copyButton.textContent = "Copy order";
  }, 1800);
});

againButton.addEventListener("click", () => {
  form.reset();
  doneSection.hidden = true;
  orderSection.hidden = false;
  setQuantity(1);
  syncFulfillmentUI();
  orderSection.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
});

/* ---------- "Order again" from a Thursday reminder email ---------- */
// <head> lifted the token out of the URL. Fill the form once live settings are in,
// so the stock and dozen-pack rules don't undo the customer's last order.
function applyReorder(d) {
  // A cage regular (cage trays are off the shop for everyone else): add the cage tray sizes their
  // link may buy, one-off, weekly or fortnightly, then pick their usual order.
  if (d.cage && Array.isArray(d.cage.options) && !shopVariety(d.cage.id)) {
    SHOP.push(d.cage);
    renderTrayKinds();
  }
  selectBundle(d.bundle);
  setQuantity(Number(d.quantity) || 1);
  const fill = (id, value) => {
    const el = document.getElementById(id);
    if (el && value) el.value = value;
  };
  fill("delivery-street", d.deliveryStreet);
  fill("delivery-suburb", d.deliverySuburb);
  fill("delivery-city", d.deliveryCity);
  fill("delivery-postcode", d.deliveryPostcode);
  fill("name", d.name);
  fill("phone", isValidAuMobile(d.phone) ? formatAuMobile(d.phone) : "");
  const remind = document.getElementById("remind");
  if (remind && d.subscribed) remind.checked = true;
  refreshDeliveryZoneHint();
  refreshSubmitPrice();
  orderSection.scrollIntoView({ behavior: reducedMotion ? "auto" : "smooth", block: "start" });
  // The reminder email's "Order weekly" link also carries ?repeat=1, so Weekly is already picked.
  // same is false when their last order is off the shop (cage trays since 30 Nov 2026): the
  // closest order on sale is filled in instead.
  const what = d.same === false ? "The closest order to your last one is" : "Your last order is";
  showFormMessage(
    currentRepeat()
      ? `${what} filled in as a weekly order, starting Saturday ${nextPickupDate("Saturday")}. Check it, then tap Subscribe.`
      : `${what} filled in for Saturday ${nextPickupDate("Saturday")}. Check it, then tap Buy now.`,
    false
  );
}

/* ---------- Back from the pay page without paying ---------- */
function applyFormDraft(d) {
  DRAFT_FIELDS.forEach((id) => {
    const el = document.getElementById(id);
    if (el && d.fields[id]) el.value = d.fields[id];
  });
  selectBundle(d.bundle);
  setQuantity(Number(d.quantity) || 1);
  const remind = document.getElementById("remind");
  if (remind) remind.checked = !!d.remind;
  const often = oftenPicker?.querySelector(`input[name="repeat"][value="${d.repeat === 1 || d.repeat === 2 ? d.repeat : 0}"]`);
  if (often) often.checked = true;
  refreshDeliveryZoneHint();
  refreshSubmitPrice();
}

if (!window.YOLKO_REORDER && !paidSession) {
  const draft = loadFormDraft();
  // Only into an untouched form, once the live stock is in (it can change what may be picked).
  if (draft) settingsReady.then(() => {
    if (DRAFT_FIELDS.every((id) => id === "delivery-city" || !document.getElementById(id)?.value)) applyFormDraft(draft);
  });
}

if (window.YOLKO_REORDER) {
  const reorder = fetch(`${API_BASE}/api/reorder?t=${window.YOLKO_REORDER}`)
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  Promise.all([reorder, settingsReady]).then(([d]) => {
    if (d && d.ok) applyReorder(d);
    else showFormMessage("That reorder link has expired. Fill in your order as usual.", false);
  });
}

/* ---------- Share links: free delivery for a friend's first order ---------- */
// getyolko.com/r/CODE lands here as ?ref=CODE. Keep it for a while, so a friend who
// orders next week still gets it. The server decides at checkout (first orders only).
// The shop-wide code (house: true) reads as an offer rather than a friend's gift.
const REF_KEY = "yolko.ref";
const REF_DAYS = 60;
const REF_RE = /^[A-HJKMNP-Z2-9]{6}$/;

function savedReferral() {
  try {
    const r = JSON.parse(localStorage.getItem(REF_KEY) || "null");
    if (r && REF_RE.test(r.code) && Date.now() - Number(r.at) < REF_DAYS * 864e5) return r;
  } catch {
    /* storage blocked */
  }
  return null;
}

// The gift is said twice: in the black bar, so the first screen shows the link worked, and
// beside Buy now. The shop still shows its usual $5 everywhere, because only the server can
// tell a first order (it never checks a phone number before checkout): the $5 comes off there.
function showReferral(r) {
  referral = r;
  const who = r.name || "A friend";
  const note = document.getElementById("ref-note");
  if (note) {
    note.textContent = `${r.house ? "Your first delivery is free" : `${who} sent you free delivery on your first order`}. The $${DELIVERY_FEE} comes off at checkout.`;
    note.hidden = false;
  }
  const bar = document.querySelector(".announce");
  const next = bar && bar.querySelector("[data-next-run]");
  if (!next) return;
  let gift = bar.querySelector(".announce-gift");
  if (!gift) {
    gift = document.createElement("b");
    gift.className = "announce-gift";
    next.before(gift, " ");
  }
  gift.textContent = r.house ? "Your first delivery is free." : `${who} sent you a free first delivery.`;
  bar.classList.add("has-gift");
}

function clearReferral() {
  referral = null;
  try {
    localStorage.removeItem(REF_KEY);
  } catch {
    /* storage blocked */
  }
  const note = document.getElementById("ref-note");
  if (note) note.hidden = true;
  const bar = document.querySelector(".announce");
  const gift = bar && bar.querySelector(".announce-gift");
  if (gift) gift.parentNode.removeChild(gift);
  if (bar) bar.classList.remove("has-gift");
}

(function initReferral() {
  const fresh = String(new URLSearchParams(location.search).get("ref") || "").toUpperCase();
  const saved = savedReferral();
  const code = REF_RE.test(fresh) ? fresh : saved?.code;
  if (!code) return;
  // Check the code with the server on every visit, so a link that has been removed
  // (like an old sample) stops showing straight away instead of for 60 days.
  fetch(`${API_BASE}/api/referral?code=${code}`)
    .then((r) => (r.ok ? r.json() : r.status === 404 ? { ok: false, gone: true } : null))
    .then((d) => {
      if (d && d.gone && code === saved?.code) {
        clearReferral();
        return;
      }
      if (!d || !d.ok) {
        if (saved) showReferral(saved);
        return;
      }
      const r = { code: d.code, name: d.name || "", house: !!d.house, at: code === saved?.code ? saved.at : Date.now() };
      try {
        localStorage.setItem(REF_KEY, JSON.stringify(r));
      } catch {
        /* private mode: still good for this visit */
      }
      showReferral(r);
    })
    .catch(() => saved && showReferral(saved));
})();

/**
 * After paying: which Saturday and what is coming, then the customer's own link to pass the
 * free delivery on (when they have one). `order` is { when: "Saturday 21 Nov", item: "2 egg trays (60 eggs)" },
 * and on a weekly or fortnightly order also { repeat: 1 | 2, next: "28 Nov" }.
 */
function showShareSheet(link, order) {
  const short = link ? link.replace(/^https:\/\//, "") : "";
  const text = "Fresh eggs delivered on Saturday. Your first delivery is free with my link:";
  const when = order && /^Saturday \d{1,2} [A-Z][a-z]{2}$/.test(String(order.when || "")) ? order.when : "Saturday";
  const item = order && order.item ? String(order.item).slice(0, 80) : "";
  const repeat = order && (order.repeat === 1 || order.repeat === 2) ? order.repeat : 0;
  const next = repeat && /^\d{1,2} [A-Z][a-z]{2}$/.test(String(order.next || "")) ? order.next : "";
  const sheet = document.createElement("div");
  sheet.className = "share-sheet";
  sheet.innerHTML = `
    <div class="share-card" role="dialog" aria-modal="true" aria-labelledby="share-title" tabindex="-1">
      <button type="button" class="share-close" aria-label="Close"></button>
      <p class="share-kicker">Payment received</p>
      <h2 id="share-title">Your eggs are booked for ${escHtml(when)}</h2>${
        item ? `
      <p class="share-what">${escHtml(item)} · 6am&nbsp;to&nbsp;12pm</p>` : ""
      }${
        repeat ? `
      <p class="share-repeat">Then every ${repeat === 2 ? "second " : ""}Saturday${next ? `, next on ${escHtml(next)}` : ""}. We email you the Thursday before, with a link to skip or cancel.</p>` : ""
      }${
        link
          ? `
      <div class="share-ask">
        <p>Know someone nearby who buys eggs? Send them your link. Their first delivery is free, and so is your next one.</p>
        <p class="share-link"></p>
        <div class="share-actions">
          <button type="button" class="btn btn-ink" data-share>Share link</button>
          <button type="button" class="btn btn-ghost" data-copy>Copy</button>
        </div>
      </div>`
          : ""
      }
    </div>`;
  const close = () => {
    sheet.remove();
    document.removeEventListener("keydown", onKey);
  };
  const onKey = (e) => {
    if (e.key === "Escape") close();
  };
  sheet.addEventListener("click", (e) => {
    if (e.target === sheet || e.target.closest(".share-close")) close();
  });
  if (link) {
    const linkEl = sheet.querySelector(".share-link");
    linkEl.textContent = short;
    // "Copied" shows on the button itself; if copying is blocked, the link is selected instead.
    const copy = (e) => {
      const btn = e.currentTarget;
      const label = btn.textContent;
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(
        () => {
          btn.textContent = "Copied";
          setTimeout(() => (btn.textContent = label), 2000);
        },
        () => getSelection().selectAllChildren(linkEl)
      );
    };
    sheet.querySelector("[data-copy]").addEventListener("click", copy);
    const shareBtn = sheet.querySelector("[data-share]");
    if (navigator.share) {
      shareBtn.addEventListener("click", () => navigator.share({ title: "YOLKO eggs", text, url: link }).catch(() => {}));
    } else {
      shareBtn.textContent = "Copy link";
      sheet.querySelector("[data-copy]").remove();
      shareBtn.addEventListener("click", copy);
    }
  }
  document.addEventListener("keydown", onKey);
  document.body.appendChild(sheet);
  sheet.querySelector(".share-card").focus({ preventScroll: true });
}

/* Re-measure after fonts/layout settle (iOS Safari chrome can shift post-load). */
if (typeof window.__yolkoFitViewport === "function") {
  requestAnimationFrame(() => window.__yolkoFitViewport());
  window.addEventListener("load", () => window.__yolkoFitViewport(), { once: true, passive: true });
}
