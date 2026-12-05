// node infra/subscriptions-test.mjs : weekly and fortnightly orders from the first payment to the
// Saturdays after, run through the whole Worker against a pretend Stripe, a pretend Zoho and a
// pretend clock. Nothing here reaches a real service. Run: npm run test:subscriptions
import { register } from "node:module";
import { createHash, createHmac } from "node:crypto";

// The Worker imports the admin page as text (wrangler does that); teach Node the same.
register(
  "data:text/javascript," +
    encodeURIComponent(`
export async function load(url, context, nextLoad) {
  if (url.endsWith(".html")) {
    const { readFile } = await import("node:fs/promises");
    return { format: "module", shortCircuit: true, source: "export default " + JSON.stringify(await readFile(new URL(url), "utf8")) + ";" };
  }
  return nextLoad(url, context);
}`)
);

/* ---------- A clock the test sets (Sydney is UTC+11 in November and December) ---------- */
const RealDate = Date;
let nowMs = RealDate.parse("2026-11-18T10:00:00+11:00");
globalThis.Date = class extends RealDate {
  constructor(...args) {
    if (args.length) super(...args);
    else super(nowMs);
  }
  static now() {
    return nowMs;
  }
};
const at = (sydney) => {
  nowMs = RealDate.parse(`${sydney}:00+11:00`);
};

/* ---------- KV ---------- */
const store = new Map();
const DATA = {
  async get(key, type) {
    if (!store.has(key)) return null;
    const v = store.get(key);
    return type === "json" || type?.type === "json" ? JSON.parse(v) : v;
  },
  async put(key, value) {
    store.set(key, String(value));
  },
  async delete(key) {
    store.delete(key);
  },
  async list({ prefix = "" } = {}) {
    return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
  },
};
const kv = (key) => {
  if (!store.has(key)) return null;
  try {
    return JSON.parse(store.get(key));
  } catch {
    return store.get(key);
  }
};

const env = {
  DATA,
  STRIPE_KEY: "sk_test_pretend",
  STRIPE_API_URL: "https://stripe.test",
  STRIPE_WEBHOOK_SECRET: "whsec_pretend",
  ADMIN_KEY: "admin-pretend",
  ZEPTOMAIL_TOKEN: "zepto-pretend",
  ZEPTOMAIL_API_URL: "https://cpaas.test/v1.1/email",
  ORDER_EMAIL_FROM: "orders@getyolko.com",
  ZOHO_CLIENT_ID: "zoho-client",
  ZOHO_CLIENT_SECRET: "zoho-secret-pretend",
  ZOHO_REFRESH_TOKEN: "zoho-refresh-pretend-token",
  ZOHO_ACCOUNTS_URL: "https://zoho-accounts.test",
  ZOHO_MAIL_URL: "https://zoho-mail.test",
  ZOHO_MAIL_ACCOUNT_ID: "1",
};
store.set("settings", JSON.stringify({ prices: { tray1: 13, tray2: 25, box: 72 }, traysAvailable: 60 }));
// The pay page look is already set: keeps the background branding job out of the way.
store.set("stripe:branded:yolko:4", "1");

/* ---------- Pretend Stripe, Zoho Mail and Zoho CPaaS ---------- */
const stripe = { calls: [], sessions: new Map(), charges: new Map(), idem: new Map(), detached: [], n: 0, charge: null };
const mailbox = []; // sent from the orders@ mailbox (Zoho Mail)
const orderMail = []; // sent through the order sender (Zoho CPaaS)
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const fields = (params, name) => Object.fromEntries([...params].filter(([k]) => k.startsWith(`${name}[`)).map(([k, v]) => [k.slice(name.length + 1, -1), v]));

function pretendStripe(method, url, init) {
  const path = url.pathname.replace(/^\/v1\//, "");
  const params = new URLSearchParams(typeof init?.body === "string" ? init.body : "");
  const headers = new Headers(init?.headers || {});
  stripe.calls.push({ method, path, params, key: headers.get("Idempotency-Key") || "", query: url.searchParams });
  if (headers.get("Authorization") !== "Bearer sk_test_pretend") return reply({ error: { message: "bad key" } }, 401);

  if (method === "POST" && path === "checkout/sessions") {
    const id = `cs_test_${++stripe.n}`;
    const session = { id, url: `https://pay.test/${id}`, status: "open", payment_status: "unpaid", mode: params.get("mode"), metadata: fields(params, "metadata"), sent: params };
    stripe.sessions.set(id, session);
    return reply(session);
  }
  let m = /^checkout\/sessions\/(cs_[A-Za-z0-9_]+)\/expire$/.exec(path);
  if (method === "POST" && m) return reply({ id: m[1], status: "expired" });
  m = /^checkout\/sessions\/(cs_[A-Za-z0-9_]+)$/.exec(path);
  if (method === "GET" && m) return stripe.sessions.has(m[1]) ? reply(stripe.sessions.get(m[1])) : reply({ error: { code: "resource_missing", message: "No such session" } }, 404);
  if (method === "GET" && path === "checkout/sessions") {
    const pi = url.searchParams.get("payment_intent");
    return reply({ data: pi ? [...stripe.sessions.values()].filter((s) => s.payment_intent?.id === pi) : [] });
  }
  if (method === "POST" && path === "payment_intents") {
    const key = headers.get("Idempotency-Key");
    if (key && stripe.idem.has(key)) return reply(...stripe.idem.get(key));
    const answer = stripe.charge ? stripe.charge(params) : null;
    let out;
    if (answer) out = [answer.body, answer.status];
    else {
      const n = ++stripe.n;
      const charge = { id: `ch_sub_${n}`, created: Math.floor(nowMs / 1000), receipt_url: `https://pay.test/receipt/${n}`, payment_intent: `pi_sub_${n}`, metadata: fields(params, "metadata"), payment_method_details: { card: { brand: "visa", last4: "4242" } } };
      stripe.charges.set(charge.id, charge);
      out = [{ id: `pi_sub_${n}`, status: "succeeded", amount: Number(params.get("amount")), amount_received: Number(params.get("amount")), currency: "aud", customer: params.get("customer"), payment_method: params.get("payment_method"), metadata: fields(params, "metadata"), latest_charge: charge }, 200];
    }
    if (key && out[1] < 500) stripe.idem.set(key, out);
    return reply(...out);
  }
  if (method === "POST" && /^payment_intents\/[^/]+\/cancel$/.test(path)) return reply({ status: "canceled" });
  m = /^payment_methods\/([^/]+)\/detach$/.exec(path);
  if (method === "POST" && m) {
    stripe.detached.push(m[1]);
    return reply({ id: m[1] });
  }
  m = /^charges\/([^/?]+)$/.exec(path);
  if (method === "GET" && m) return stripe.charges.has(m[1]) ? reply(stripe.charges.get(m[1])) : reply({ error: { message: "No such charge" } }, 404);
  return reply({ error: { message: `pretend Stripe has no ${method} ${path}` } }, 404);
}

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  const method = String(init.method || "GET").toUpperCase();
  if (url.host === "stripe.test") return pretendStripe(method, url, init);
  if (url.host === "zoho-accounts.test") return reply({ access_token: "zoho-access", expires_in: 3600 });
  if (url.host === "zoho-mail.test") {
    if (method === "POST" && /\/messages$/.test(url.pathname)) {
      mailbox.push(JSON.parse(init.body));
      return reply({ data: { messageId: String(mailbox.length) } });
    }
    if (url.pathname === "/api/accounts") return reply({ data: [{ accountId: "1", primaryEmailAddress: "orders@getyolko.com" }] });
    return reply({ data: [] });
  }
  if (url.host === "cpaas.test") {
    const mail = JSON.parse(init.body);
    orderMail.push({ to: mail.to[0].email_address.address, subject: mail.subject, html: mail.htmlbody, text: mail.textbody });
    return reply({ request_id: `req_${orderMail.length}` }, 201);
  }
  // Supermarket pages, news feeds, Meta, GitHub: none of them matter here.
  return new Response("", { status: 503 });
};

const worker = (await import("./cloudflare-worker.mjs")).default;

let failed = 0;
const ok = (cond, what) => {
  if (!cond) {
    failed++;
    console.log("FAIL", what);
  }
};
let waiting = [];
const ctx = { waitUntil: (p) => waiting.push(Promise.resolve(p).catch(() => null)) };
const settle = async () => {
  while (waiting.length) await Promise.all(waiting.splice(0));
};
async function call(method, path, { body, form, headers = {} } = {}) {
  const init = { method, headers: { "CF-Connecting-IP": "203.0.113.9", ...headers }, redirect: "manual" };
  if (body !== undefined) {
    init.body = typeof body === "string" ? body : JSON.stringify(body);
    init.headers["Content-Type"] = "application/json";
  }
  if (form) {
    init.body = new URLSearchParams(form).toString();
    init.headers["Content-Type"] = "application/x-www-form-urlencoded";
  }
  const resp = await worker.fetch(new Request(`https://getyolko.com${path}`, init), env, ctx);
  await settle();
  const text = await resp.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: resp.status, text, data, to: resp.headers.get("Location") || "" };
}
const cron = async () => {
  await worker.scheduled({}, env, ctx);
  await settle();
};
const admin = { Authorization: "Bearer admin-pretend" };
const shop = { Origin: "https://getyolko.com" };
const buy = (extra = {}) =>
  call("POST", "/api/buy-now", {
    headers: shop,
    body: { name: "Priya Nair", phone: "0412345678", bundle: "tray2", quantity: 1, fulfillment: "delivery", deliveryStreet: "Unit 4, 12 Smith Street", deliverySuburb: "Strathfield", deliveryCity: "Sydney", deliveryPostcode: "2135", ...extra },
  });
/** Stripe says the Checkout Session is paid, and tells the shop through the webhook. */
async function pay(sessionId, { email = "priya@example.com", customer = "cus_1", pm = "pm_1" } = {}) {
  const s = stripe.sessions.get(sessionId);
  const amount = [0, 1].reduce((sum, i) => sum + Number(s.sent.get(`line_items[${i}][price_data][unit_amount]`) || 0) * Number(s.sent.get(`line_items[${i}][quantity]`) || 0), 0);
  const charge = { id: `ch_${sessionId}`, created: Math.floor(nowMs / 1000), receipt_url: `https://pay.test/receipt/${sessionId}`, payment_method_details: { card: { brand: "visa", last4: "4242" } } };
  Object.assign(s, {
    status: "complete",
    payment_status: "paid",
    amount_total: amount,
    currency: "aud",
    customer: s.sent.get("customer_creation") === "always" ? customer : null,
    customer_details: { email },
    payment_intent: { id: `pi_${sessionId}`, payment_method: pm, latest_charge: charge },
  });
  const payload = JSON.stringify({ type: "checkout.session.completed", data: { object: { id: sessionId } } });
  const t = Math.floor(nowMs / 1000);
  const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${t}.${payload}`).digest("hex");
  return call("POST", "/api/stripe-webhook", { body: payload, headers: { "Stripe-Signature": `t=${t},v1=${sig}` } });
}
const charges = () => stripe.calls.filter((c) => c.method === "POST" && c.path === "payment_intents");
const orders = () => kv("orders:index").map((id) => kv(id));
const subOf = (i = 0) => kv(`sub:${kv("sub:index")[i]}`);
const stock = () => kv("settings").traysAvailable;

/* ---------- 1. An ordinary order is untouched ---------- */
let r = await buy({ phone: "0498765432", name: "Sam Lee" });
let sent = stripe.sessions.get("cs_test_1").sent;
ok(r.status === 200 && r.data.price === 30 && r.data.deliveryFee === 5, "one-off order: $25 + $5 delivery");
ok(!sent.has("customer_creation") && !sent.has("payment_intent_data[setup_future_usage]") && !sent.has("custom_text[submit][message]"), "one-off order: no card is kept");
ok(sent.get("line_items[1][price_data][unit_amount]") === "500", "one-off order: the delivery line is there");

/* ---------- 2. A weekly order: first payment at Checkout ---------- */
r = await buy({ repeat: 1, remind: true });
sent = stripe.sessions.get("cs_test_2").sent;
ok(r.status === 200 && r.data.price === 25 && r.data.deliveryFee === 0, "weekly: same $25, delivery free");
ok(sent.get("customer_creation") === "always" && sent.get("payment_intent_data[setup_future_usage]") === "off_session" && sent.get("payment_method_types[0]") === "card", "weekly: Checkout is asked to keep the card");
ok(sent.get("metadata[repeat]") === "1" && sent.get("metadata[deliveryPerk]") === "subscriber" && sent.get("metadata[deliveryFee]") === "0", "weekly: the session says so");
ok(!sent.has("line_items[1][price_data][unit_amount]") && sent.get("line_items[0][price_data][unit_amount]") === "2500", "weekly: one line, no delivery fee, no discount");
ok(/pay today for Saturday 21 Nov/.test(sent.get("custom_text[submit][message]")) && /every Thursday night/.test(sent.get("custom_text[submit][message]")), "weekly: the pay page says when the card is charged next");
ok(/^Weekly, first delivery Saturday 21 Nov/.test(sent.get("line_items[0][price_data][product_data][description]")), "weekly: the line item names it");
ok(!kv("sub:index"), "weekly: nothing starts until it is paid");

r = await pay("cs_test_2");
let sub = subOf();
ok(orderMail.at(-1).html.includes("Every Saturday") && !orderMail.at(-1).html.includes("Make it weekly"), "weekly: its own order email does not offer the weekly order");
let first = orders().find((o) => o.sessionId === "cs_test_2");
ok(r.status === 200 && first.paymentStatus === "paid" && first.status === "confirmed" && first.deliveryPerk === "subscriber" && first.price === 25, "first order: paid, confirmed, free delivery");
ok(sub && sub.status === "active" && sub.every === 1 && sub.nextRun === "2026-11-28" && sub.lastRun === "2026-11-21", "repeat order started: next Saturday is the 28th");
ok(sub.stripeCustomer === "cus_1" && sub.paymentMethod === "pm_1" && sub.card.last4 === "4242" && sub.email === "priya@example.com", "repeat order keeps the customer, card and email");
ok(first.subId === sub.id && kv(`sub:tok:${sub.token}`) === sub.id && /^[a-f0-9]{32}$/.test(sub.token), "the order points at it, and its link token works");
ok(stock() === 58, "first order took 2 trays from stock");
let mail = orderMail.at(-1);
ok(mail && mail.to === "priya@example.com" && mail.html.includes(">Repeats<") && mail.html.includes("Every Saturday") && mail.html.includes(`subscription?t=${sub.token}`) && mail.html.includes("each Thursday night"), "confirmation email: Repeats row, when it is charged, the manage link");
ok(mail.text.includes("Repeats: every saturday") && mail.text.includes(`subscription?t=${sub.token}`), "confirmation email: the text version says the same");
await pay("cs_test_2");
ok(kv("sub:index").length === 1 && stock() === 58, "a second webhook for the same payment changes nothing");

r = await call("GET", "/api/confirm-payment?session=cs_test_2");
ok(r.data.paid && r.data.order.repeat === 1 && r.data.order.next === "28 Nov" && r.data.order.when === "Saturday 21 Nov", "paid screen: weekly, next eggs 28 Nov");

/* ---------- 3. Nothing happens outside Thursday and Friday morning ---------- */
await cron();
at("2026-11-21T08:00");
await cron();
at("2026-11-23T09:00");
await cron();
ok(charges().length === 0 && mailbox.length === 0, "no charge and no notice on other days");

/* ---------- 4. Thursday: the notice, once ---------- */
at("2026-11-26T09:45");
await cron();
ok(mailbox.length === 0, "Thursday before 10am: nothing yet");
at("2026-11-26T10:15");
await cron();
ok(mailbox.length === 1 && mailbox[0].toAddress === "priya@example.com" && mailbox[0].subject === "Your eggs come this Saturday, 28 Nov", "Thursday 10am: the notice goes from the shop's mailbox");
ok(mailbox[0].content.includes(`subscription?t=${sub.token}&amp;do=skip&amp;for=2026-11-28`) && mailbox[0].content.includes("Skip this week") && mailbox[0].content.includes("$25.00") && mailbox[0].content.includes("Charged tonight to Visa ending"), "notice: total, card, and a skip button for that Saturday");
ok(mailbox[0].content.includes("title-coming-1.png") && mailbox[0].fromAddress.includes("orders@getyolko.com"), "notice: heading picture, sent as the shop");
at("2026-11-26T10:30");
await cron();
at("2026-11-26T19:45");
await cron();
ok(mailbox.length === 1 && subOf().noticeFor === "2026-11-28", "the notice is sent once (and no Thursday reminder on top of it)");

/* ---------- 5. The customer's page: a link asks, a button acts ---------- */
const page = `/subscription?t=${sub.token}`;
r = await call("GET", page);
ok(r.status === 200 && r.text.includes("Next eggs Saturday 28 Nov") && r.text.includes("Skip Saturday 28 Nov") && r.text.includes("Charged Thursday night, 26 Nov") && r.text.includes("Visa ending"), "page: next delivery, total, card, skip button");
ok(r.text.includes("noindex") && !r.text.includes("cus_1") && !r.text.includes("pm_1"), "page: not indexed, no Stripe ids");
r = await call("GET", `${page}&do=skip&for=2026-11-28`);
ok(r.status === 200 && r.text.includes("Skip Saturday 28 Nov?") && r.text.includes("Saturday 5 Dec") && subOf().nextRun === "2026-11-28", "opening the email's skip link only asks");
r = await call("POST", `${page}&do=skip&for=2026-11-28`);
ok(r.status === 303 && r.to.endsWith("&ok=skipped") && subOf().nextRun === "2026-12-05" && subOf().skipped[0] === "2026-11-28", "the button skips that Saturday");
r = await call("GET", `${page}&ok=skipped`);
ok(r.text.includes("Next eggs Saturday 5 Dec") && r.text.includes("Skipped.") && r.text.includes("do=unskip&amp;for=2026-11-28"), "page after a skip: next is 5 Dec, with Undo");
r = await call("POST", `${page}&do=skip&for=2026-11-28`);
ok(r.to.endsWith("&ok=locked") && subOf().nextRun === "2026-12-05", "a second tap on an old skip button never skips a later Saturday");
r = await call("POST", `${page}&do=unskip&for=2026-11-28`);
ok(r.to.endsWith("&ok=unskipped") && subOf().nextRun === "2026-11-28" && subOf().skipped.length === 0, "Undo puts it back");
r = await call("GET", "/subscription?t=00000000000000000000000000000000");
ok(r.status === 404 && r.text.includes("This link has expired"), "a wrong token shows nothing");

/* ---------- 6. Friday, just after orders close: the charge ---------- */
at("2026-11-26T23:45");
await cron();
ok(charges().length === 0, "Thursday night before midnight: not charged yet");
at("2026-11-27T00:15");
await cron();
let ch = charges();
ok(ch.length === 1 && ch[0].params.get("amount") === "2500" && ch[0].params.get("currency") === "aud" && ch[0].params.get("customer") === "cus_1" && ch[0].params.get("payment_method") === "pm_1", "Friday 00:15: the saved card is charged $25");
ok(ch[0].params.get("off_session") === "true" && ch[0].params.get("confirm") === "true" && ch[0].params.get("payment_method_types[0]") === "card" && ch[0].key === `yolko-sub-${sub.id}-2026-11-28-0`, "charge: off-session, confirmed, with an idempotency key for that Saturday");
let second = orders()[0];
ok(second.subId === sub.id && second.repeat === 1 && second.paymentStatus === "paid" && second.status === "confirmed" && second.pickupDate === "28 Nov" && second.price === 25 && second.deliveryFee === 0 && second.deliveryPerk === "subscriber", "a normal paid order is written for Saturday 28 Nov");
ok(second.deliveryAddress.includes("12 Smith Street") && second.phone === "0412345678" && second.name === "Priya Nair" && second.stripe.paymentIntentId.startsWith("pi_sub_") && second.stripe.receiptUrl && second.stripe.email === "priya@example.com", "the order carries the address and the payment");
ok(ch[0].params.get("metadata[orderId]") === second.id && stock() === 56, "the charge names the order, and 2 more trays left stock");
mail = orderMail.at(-1);
ok(orderMail.length === 2 && mail.subject.startsWith("Your YOLKO order is confirmed") && mail.html.includes("Saturday 28 Nov") && mail.html.includes(">Repeats<"), "the customer gets the usual confirmation for it");
sub = subOf();
ok(sub.nextRun === "2026-12-05" && sub.lastRun === "2026-11-28" && sub.runs === 2 && sub.lastOrderId === second.id, "the repeat order moves on to 5 Dec");
at("2026-11-27T00:30");
await cron();
at("2026-11-27T11:45");
await cron();
ok(charges().length === 1 && orders().filter((o) => o.subId === sub.id).length === 2 && stock() === 56, "later ticks that morning charge nothing more");
r = await call("POST", `${page}&do=skip&for=2026-11-28`);
ok(r.to.endsWith("&ok=locked"), "the charged Saturday cannot be skipped afterwards");
r = await call("GET", `${page}&do=skip&for=2026-11-28`);
ok(r.text.includes("Orders for that Saturday have closed") && !r.text.includes("Skip Saturday 5 Dec?"), "an old email's skip link says it has closed, and never offers the next Saturday instead");

/* ---------- 7. The admin sees it, and the receipt and refund paths work without a Checkout Session ---------- */
r = await call("GET", "/api/admin/subscriptions");
ok(r.status === 401, "admin list needs the key");
at("2026-12-01T09:00");
r = await call("GET", "/api/admin/subscriptions", { headers: admin });
let row = r.data.subs[0];
ok(r.data.on && r.data.subs.length === 1 && row.status === "active" && row.next === "2026-12-05" && row.item === "2 egg trays (60 eggs)" && row.total === 25 && row.trays === 2 && row.runs === 2 && row.paidFor === "2026-11-28" && !("token" in row), "admin list: who, what, next Saturday, the last one paid for (never the link token)");
ok(r.data.week.sat === "2026-12-05" && r.data.week.due === 1 && r.data.week.trays === 2 && r.data.week.total === 25 && r.data.week.charge === "3 Dec", "admin: what Thursday night's run will take");
r = await call("GET", `/api/stripe-receipt?id=${encodeURIComponent(second.id)}`, { headers: admin });
ok(r.status === 200 && r.data.paid && r.data.stripe.receiptUrl, "admin receipt works for an order the cron charged");
// A refund made in the Stripe dashboard for that order.
const chargeId = [...stripe.charges.keys()][0];
Object.assign(stripe.charges.get(chargeId), { refunded: true, amount_refunded: 2500, currency: "aud", refunds: { data: [{ id: "re_1", status: "succeeded", amount: 2500, created: Math.floor(nowMs / 1000), metadata: {} }] } });
{
  const payload = JSON.stringify({ type: "charge.refunded", data: { object: { id: chargeId } } });
  const t = Math.floor(nowMs / 1000);
  const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(`${t}.${payload}`).digest("hex");
  r = await call("POST", "/api/stripe-webhook", { body: payload, headers: { "Stripe-Signature": `t=${t},v1=${sig}` } });
}
ok(r.status === 200 && kv(second.id).paymentStatus === "refunded" && kv(second.id).status === "cancelled" && stock() === 58, "a dashboard refund of a cron-charged order is recorded and its trays come back");
ok(orderMail.at(-1).subject.startsWith("Your YOLKO refund"), "and the refund email goes out");

/* ---------- 8. A declined card: no order, an email, and a second chance until Friday noon ---------- */
at("2026-12-03T10:15");
await cron();
ok(mailbox.length === 2 && mailbox[1].subject === "Your eggs come this Saturday, 5 Dec", "next Thursday: the next notice");
stripe.charge = () => ({ status: 402, body: { error: { type: "card_error", code: "card_declined", decline_code: "insufficient_funds", message: "Your card has insufficient funds.", payment_intent: { id: "pi_declined" } } } });
at("2026-12-04T00:15");
const before = orders().length;
await cron();
sub = subOf();
ok(charges().length === 2 && orders().length === before && stock() === 58, "declined: no order is written and no stock moves");
ok(sub.failures === 1 && sub.failedFor === "2026-12-05" && sub.status === "active" && sub.lastErrorCode === "insufficient_funds", "declined: noted on the repeat order");
mail = orderMail.at(-1);
ok(mail.subject === "Your card didn't go through for Saturday 5 Dec" && mail.html.includes(`subscription?t=${sub.token}&amp;do=card`) && mail.html.includes("Update card") && mail.html.includes("by 12pm Friday") && mail.html.includes("title-card-1.png"), "declined: the customer is told, with an Update card button");
at("2026-12-04T00:30");
await cron();
ok(charges().length === 2, "a declined card is not hammered every 15 minutes");
r = await call("GET", "/api/admin/subscriptions", { headers: admin });
ok(r.data.week.sat === "2026-12-05" && r.data.week.due === 0 && r.data.week.failed === 1 && r.data.week.charged === 0 && r.data.lastRun.declined === 1 && r.data.subs[0].cardFailed === true, "admin: Friday morning shows the card that failed");
r = await call("GET", page);
ok(r.text.includes("Your card didn’t go through") && r.text.includes("Update card") && r.text.includes("by 12pm Friday"), "page: says the card failed and how long there is");

// New card, while Saturday's run is still open: charged at once.
r = await call("GET", `${page}&do=card`);
ok(r.status === 200 && r.text.includes("Continue to Stripe") && r.text.includes("$25.00"), "update card: the link only asks");
r = await call("POST", `${page}&do=card`);
const setup = [...stripe.sessions.values()].at(-1);
ok(r.status === 303 && r.to === setup.url && setup.mode === "setup" && setup.sent.get("customer") === "cus_1" && setup.sent.get("metadata[subId]") === sub.id && setup.sent.get("success_url").includes(`t=${sub.token}&card={CHECKOUT_SESSION_ID}`), "update card: Stripe's own page, for this customer");
Object.assign(setup, { status: "complete", setup_intent: { id: "seti_1", payment_method: { id: "pm_2", card: { brand: "mastercard", last4: "4444" } } } });
stripe.charge = null;
at("2026-12-04T08:30");
r = await call("GET", `${page}&card=${setup.id}`);
sub = subOf();
ch = charges();
ok(r.status === 303 && r.to.endsWith("&ok=charged"), "back from Stripe: card updated and Saturday booked");
ok(ch.length === 3 && ch[2].params.get("payment_method") === "pm_2" && ch[2].key === `yolko-sub-${sub.id}-2026-12-05-1`, "the new card is charged, under a new idempotency key");
ok(sub.paymentMethod === "pm_2" && sub.card.last4 === "4444" && sub.failures === 0 && !sub.failedFor && sub.nextRun === "2026-12-12" && stripe.detached.includes("pm_1"), "the new card is kept, the old one let go, and the order moves on");
ok(orders()[0].pickupDate === "5 Dec" && orders()[0].paymentStatus === "paid" && stock() === 56, "Saturday 5 Dec is a paid order after all");
r = await call("GET", `${page}&card=${setup.id}`);
ok(charges().length === 3 && r.to.endsWith("&ok=card"), "reloading the return link charges nothing more");
r = await call("GET", "/api/admin/subscriptions", { headers: admin });
ok(r.data.week.failed === 0 && r.data.week.charged === 1 && r.data.week.chargedTrays === 2 && r.data.week.chargedTotal === 25 && r.data.lastRun.declined === 0 && r.data.lastRun.charged === 1, "admin: the fixed card counts as charged, not failed");

/* ---------- 9. Stripe is down: wait and try again, never a second order ---------- */
at("2026-12-10T10:15");
await cron();
stripe.charge = () => ({ status: 500, body: { error: { type: "api_error", message: "Something went wrong on Stripe's end" } } });
at("2026-12-11T00:15");
await cron();
sub = subOf();
ok(charges().length === 4 && sub.failures === 0 && !sub.failedFor && sub.nextRun === "2026-12-12", "Stripe error: nobody is blamed");
ok(kv("sub:lastrun").error.includes("Stripe's end") && mailbox.at(-1).toAddress === "orders@getyolko.com" && mailbox.at(-1).subject.includes("not charged yet"), "Stripe error: the shop is told, once");
const shopMails = mailbox.filter((m) => m.toAddress === "orders@getyolko.com").length;
stripe.charge = null;
at("2026-12-11T00:30");
await cron();
ok(charges().length === 5 && charges()[4].key === charges()[3].key && subOf().nextRun === "2026-12-19", "next tick: the same charge is tried again and goes through");
ok(orders().filter((o) => o.pickupDate === "12 Dec").length === 1 && mailbox.filter((m) => m.toAddress === "orders@getyolko.com").length === shopMails, "one order for 12 Dec, and no second alert");

/* ---------- 10. Pause, resume, change, cancel ---------- */
at("2026-12-14T12:00");
r = await call("POST", `${page}&do=pause`);
ok(r.to.endsWith("&ok=paused") && subOf().status === "paused" && subOf().pauseWhy === "customer", "pause");
r = await call("GET", page);
ok(r.text.includes("is paused") && r.text.includes("Start again from Saturday 19 Dec"), "paused page offers to start again");
at("2026-12-17T10:15");
await cron();
at("2026-12-18T00:15");
await cron();
ok(charges().length === 5 && !mailbox.some((m) => m.subject.includes("19 Dec")), "paused: no notice, no charge, and no \"order again\" reminder either");
at("2026-12-22T12:00");
r = await call("POST", `${page}&do=resume`);
ok(r.to.endsWith("&ok=resumed") && subOf().status === "active" && subOf().nextRun === "2026-12-26", "resume: back on from the next open Saturday");
r = await call("GET", `${page}&do=change`);
ok(r.text.includes('value="box"') && r.text.includes("Fortnightly"), "change page lists sizes and how often");
r = await call("POST", `${page}&do=change`, { form: { bundle: "box", every: "2" } });
sub = subOf();
ok(r.to.endsWith("&ok=changed") && sub.bundle === "box" && sub.every === 2 && sub.nextRun === "2026-12-26", "change: full box, fortnightly, next delivery stays");
r = await call("POST", `${page}&do=change`, { form: { bundle: "fr1500-1", every: "9" } });
ok(subOf().bundle === "box" && subOf().every === 2, "change: only sizes on sale and the two rhythms are taken");
r = await call("GET", `${page}&do=change`);
ok(/name="quantity" value="1" checked/.test(r.text) && r.text.includes('name="quantity" value="10"') && !r.text.includes('name="quantity" value="11"'), "change page offers one to ten, with theirs picked");
r = await call("POST", `${page}&do=change`, { form: { bundle: "box", every: "2", quantity: "3" } });
ok(subOf().quantity === 3 && subOf().bundle === "box", "change: how many");
r = await call("GET", page);
ok(r.text.includes("$216"), "their page shows what three boxes come to");
r = await call("POST", `${page}&do=change`, { form: { quantity: "11" } });
ok(subOf().quantity === 3 && subOf().bundle === "box" && subOf().every === 2, "change: more than the page allows is not taken, and what is left out stays");
r = await call("POST", `${page}&do=change`, { form: { quantity: "1.5" } });
ok(subOf().quantity === 3, "change: half a box is not a number of boxes");
r = await call("POST", `${page}&do=change`, { form: { quantity: "1" } });
ok(subOf().quantity === 1 && subOf().nextRun === "2026-12-26", "change: back to one, next delivery stays");
at("2026-12-25T00:15");
await cron();
ch = charges();
sub = subOf();
ok(ch.length === 6 && ch[5].params.get("amount") === "7200" && sub.nextRun === "2027-01-09" && orders()[0].bundle === "box" && orders()[0].pickupDate === "26 Dec", "fortnightly box: $72 charged, then two weeks to 9 Jan");
at("2026-12-31T10:15");
await cron();
at("2027-01-01T00:15");
await cron();
ok(charges().length === 6, "fortnightly: the week in between is left alone");
r = await call("GET", `${page}&do=cancel`);
ok(r.text.includes("Cancel your fortnightly order?") && subOf().status === "active", "cancel link only asks");
r = await call("POST", `${page}&do=cancel`);
ok(r.status === 303 && subOf().status === "cancelled" && stripe.detached.includes("pm_2"), "cancel: stopped, and the card is let go");
r = await call("GET", page);
ok(r.text.includes("is cancelled") && r.text.includes("Order eggs"), "cancelled page");
r = await call("POST", `${page}&do=resume`);
ok(subOf().status === "cancelled", "a cancelled order cannot be started again from an old link");
at("2027-01-07T10:15");
await cron();
at("2027-01-08T00:15");
await cron();
ok(charges().length === 6, "cancelled: never charged again");
ok(mailbox.at(-1).toAddress === "priya@example.com" && mailbox.at(-1).subject.startsWith("Eggs this Saturday, 9 Jan?"), "cancelled: the ordinary Thursday reminder they asked for comes back");
ok(mailbox.at(-1).content.includes("Make it weekly") && /\?repeat=1&amp;utm_source=reminder[^"]*#reorder=[a-f0-9]{32}"/.test(mailbox.at(-1).content), "and it offers the weekly order, with a link that opens their order with Weekly picked");

/* ---------- 11. Two failures in a row pause it; a new card starts it again ---------- */
at("2027-01-11T09:00");
r = await buy({ repeat: 2, phone: "0423456789", name: "Mai Tran", deliveryStreet: "8 Rose Avenue", bundle: "tray1" });
const cs = [...stripe.sessions.values()].at(-1);
ok(/every second Thursday night/.test(cs.sent.get("custom_text[submit][message]")) && r.data.price === 13, "fortnightly first order: $13, the pay page says every second Thursday");
await pay(cs.id, { email: "mai@example.com", customer: "cus_2", pm: "pm_9" });
let mai = subOf(0);
ok(mai.every === 2 && mai.nextRun === "2027-01-30" && mai.lastRun === "2027-01-16" && orderMail.at(-1).html.includes("Every second Saturday"), "fortnightly: next delivery two weeks after the first");
const maiPage = `/subscription?t=${mai.token}`;
stripe.charge = () => ({ status: 402, body: { error: { type: "card_error", code: "expired_card", message: "Your card has expired." } } });
at("2027-01-29T00:15");
await cron();
at("2027-02-12T00:15");
await cron();
mai = subOf(0);
ok(mai.failures === 2 && mai.status === "paused" && mai.pauseWhy === "card", "second failed charge in a row pauses the order");
ok(orderMail.at(-1).html.includes("is paused") && orderMail.at(-1).to === "mai@example.com", "and the email says it is paused");
r = await call("POST", `${maiPage}&do=resume`);
ok(subOf(0).status === "paused", "it cannot be resumed without a new card");
at("2027-02-15T10:00");
r = await call("POST", `${maiPage}&do=card`);
const setup2 = [...stripe.sessions.values()].at(-1);
Object.assign(setup2, { status: "complete", setup_intent: { id: "seti_2", payment_method: { id: "pm_10", card: { brand: "visa", last4: "1111" } } } });
stripe.charge = null;
const n = charges().length;
r = await call("GET", `${maiPage}&card=${setup2.id}`);
mai = subOf(0);
ok(r.to.endsWith("&ok=card") && mai.status === "active" && mai.paymentMethod === "pm_10" && mai.nextRun === "2027-02-20" && charges().length === n, "new card outside a run: active again from the next Saturday, nothing charged today");

/* ---------- 12. The shop's own controls ---------- */
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { id: mai.id, action: "change", bundle: "tray2", quantity: 12 } });
row = r.data.subs.find((x) => x.id === mai.id);
ok(r.data.did === "changed" && subOf(0).bundle === "tray2" && subOf(0).quantity === 12 && subOf(0).every === 2 && subOf(0).nextRun === "2027-02-20", "admin: change the size and how many, the rest stays");
ok(row.trays === 24 && row.total === 300 && r.data.sizes.length === 3 && r.data.sizes[1].price === 25 && r.data.qtyMax === 20, "admin: the list shows the new total, and what each size costs");
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { id: mai.id, action: "change", quantity: 21 } });
ok(subOf(0).quantity === 12, "admin: more than twenty is not taken");
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { id: mai.id, action: "skip", for: "2027-02-20" } });
ok(r.status === 200 && r.data.did === "skipped" && subOf(0).nextRun === "2027-03-06", "admin: skip the next one (fortnightly moves two weeks)");
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { id: mai.id, action: "unskip" } });
ok(r.data.did === "unskipped" && subOf(0).nextRun === "2027-02-20", "admin: undo the skip");
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { on: false } });
ok(r.data.on === false, "admin: pause everyone");
at("2027-02-18T10:15");
await cron();
at("2027-02-19T00:15");
await cron();
ok(charges().length === n && subOf(0).status === "active", "paused for everyone: no notices, no charges, nobody is cancelled");
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { on: true } });
at("2027-02-19T09:00");
await cron();
ok(charges().length === n + 1 && subOf(0).nextRun === "2027-03-06", "switched back on before Friday noon: the run still goes");
ok(charges().at(-1).params.get("amount") === "30000" && orders()[0].quantity === 12 && orders()[0].bundle === "tray2", "and it charges what the shop changed it to: 12 lots of 2 trays, $300");
at("2027-02-19T12:15");
r = await call("GET", "/api/admin/subscriptions", { headers: admin });
ok(r.data.week.sat === "2027-02-27" && r.data.week.due === 0, "after Friday noon the admin looks at the following Saturday");
// The weekly offer on an order email: for a one-off buyer, never for someone with a repeat order.
r = await buy({ phone: "0498765432", name: "Sam Lee", deliveryStreet: "88 Burwood Road" });
await pay([...stripe.sessions.values()].at(-1).id, { email: "sam@example.com" });
ok(orderMail.at(-1).to === "sam@example.com" && orderMail.at(-1).html.includes("Make it weekly") && orderMail.at(-1).html.includes("?repeat=1&amp;utm_source=order") && orderMail.at(-1).text.includes("Make it weekly"), "one-off order: the email offers the weekly order");
r = await buy({ phone: "0423456789", name: "Mai Tran", deliveryStreet: "8 Rose Avenue", bundle: "tray1" });
await pay([...stripe.sessions.values()].at(-1).id, { email: "mai@example.com" });
ok(orderMail.at(-1).to === "mai@example.com" && orderMail.at(-1).subject.includes("confirmed") && !orderMail.at(-1).html.includes("Make it weekly"), "an extra order from someone with a repeat order: no offer");
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { id: mai.id, action: "cancel" } });
ok(r.data.did === "cancelled" && subOf(0).status === "cancelled" && subOf(0).cancelledBy === "shop", "admin: cancel");

/* ---------- 13. The Stripe self-check ---------- */
stripe.charge = () => ({ status: 400, body: { error: { type: "invalid_request_error", param: "amount", message: "Missing required param: amount." } } });
r = await call("POST", "/api/admin/subscriptions/check", { headers: admin });
ok(r.data.ok && r.data.saveCard === "ok" && r.data.chargeLater === "ok", "self-check: passes when Stripe takes both");
stripe.charge = () => ({ status: 403, body: { error: { type: "invalid_request_error", message: "The provided key does not have the required permissions" } } });
r = await call("POST", "/api/admin/subscriptions/check", { headers: admin });
ok(!r.data.ok && /permissions/.test(r.data.chargeLater), "self-check: says when the key may not charge");

/* ---------- 14. The free range 18 packs repeat too (Kanna, 2 Dec 2026), and their packs are kept ---------- */
stripe.charge = null;
store.set("settings", JSON.stringify({ prices: { tray1: 13, tray2: 25, box: 72, "fr1000x18-1": 12, "fr1000x18-2": 22, "fr1000x18-3": 32, "fr1000x18-box": 90 }, traysAvailable: 60, stock: { fr1000x18: 18 }, mainOff: true }));
const packs = () => kv("settings").stock.fr1000x18;
const kept = () => kv("sub:kept")?.fr1000x18 || 0;
const shopLeft = async () => (await call("GET", "/api/settings")).data.shop.find((v) => v.id === "fr1000x18")?.left ?? 0;
at("2027-02-22T10:00");
r = await buy({ repeat: 1, bundle: "fr1000x18-2", phone: "0434567890", name: "Ana Silva", deliveryStreet: "3 Park Road" });
const cs3 = [...stripe.sessions.values()].at(-1);
ok(r.status === 200 && r.data.price === 22 && r.data.deliveryFee === 0 && cs3.sent.get("payment_intent_data[setup_future_usage]") === "off_session" && cs3.sent.get("metadata[repeat]") === "1", "free range weekly: 2 packs $22, delivery free, the card is kept");
r = await buy({ repeat: 1, bundle: "tray2", phone: "0434567891", name: "Cage Buyer" });
ok(r.status === 400, "cage trays stay off the shop, weekly or not");
// Weekly starts at 2 packs (Kanna, 2 Dec 2026): free delivery on one pack loses money.
r = await buy({ repeat: 1, bundle: "fr1000x18-1", phone: "0434567894", name: "One Pack" });
const csOne = [...stripe.sessions.values()].at(-1);
ok(r.status === 200 && r.data.subtotal === 12 && r.data.deliveryFee === 5 && r.data.price === 17 && !csOne.sent.get("metadata[repeat]") && !csOne.sent.get("payment_intent_data[setup_future_usage]"), "one pack never repeats: a one-off order with $5 delivery");
await pay(cs3.id, { email: "ana@example.com", customer: "cus_3", pm: "pm_30" });
let ana = subOf(0);
ok(ana.bundle === "fr1000x18-2" && ana.every === 1 && ana.status === "active" && ana.lastRun === "2027-02-27" && ana.nextRun === "2027-03-06", "free range weekly started: 27 Feb paid, next 6 Mar");
ok(packs() === 16 && kept() === 0 && (await shopLeft()) === 16, "the first order took 2 packs; nothing is kept while 6 Mar is not on sale yet");
r = await call("GET", "/api/settings");
ok(r.status === 200 && !("kept" in r.data), "the public settings never say how many packs are kept");

at("2027-02-26T00:15");
await cron();
ok(kept() === 2 && packs() === 16 && (await shopLeft()) === 14, "orders for 27 Feb close: Ana's 2 packs for 6 Mar are kept, the shop sells 14");
r = await call("GET", "/api/settings", { headers: admin });
ok(r.data.kept.fr1000x18 === 2 && r.data.stock.fr1000x18 === 16, "the admin sees the stock and what is kept");
r = await buy({ bundle: "fr1000x18-2", quantity: 8, phone: "0434567892", name: "Big Buyer" });
ok(r.status === 400 && r.data.code === "stock" && /Only 14 /.test(r.data.error), "a one-off order cannot take the kept packs");
r = await buy({ bundle: "fr1000x18-1", phone: "0434567893", name: "Lee Wong", deliveryStreet: "5 Hill Street" });
await pay([...stripe.sessions.values()].at(-1).id, { email: "lee@example.com", customer: "cus_4", pm: "pm_40" });
ok(orderMail.at(-1).to === "lee@example.com" && !orderMail.at(-1).html.includes("Make it weekly") && !orderMail.at(-1).text.includes("Make it weekly"), "a one-off order for one pack: the email does not offer the weekly order");
ok(packs() === 15 && kept() === 2 && (await shopLeft()) === 13, "it took 1 pack, and Ana's 2 stay kept");

at("2027-03-04T10:15");
await cron();
const anaNotice = mailbox.find((m) => m.toAddress === "ana@example.com");
ok(anaNotice && anaNotice.subject === "Your eggs come this Saturday, 6 Mar" && anaNotice.content.includes("$22.00"), "Thursday: Ana's notice, $22");
at("2027-03-05T00:15");
await cron();
ana = subOf(0);
const anaCharge = charges().at(-1);
ok(anaCharge.params.get("amount") === "2200" && anaCharge.params.get("customer") === "cus_3" && anaCharge.params.get("metadata[bundle]") === "fr1000x18-2", "Friday: Ana's saved card is charged $22");
ok(orders()[0].bundle === "fr1000x18-2" && orders()[0].pickupDate === "6 Mar" && orders()[0].subId === ana.id && orders()[0].deliveryFee === 0 && orders()[0].paymentStatus === "paid", "a paid order for 2 packs on 6 Mar, free delivery");
ok(packs() === 13 && ana.nextRun === "2027-03-13" && kept() === 2 && (await shopLeft()) === 11, "the charge takes the 2 kept packs, and next week's 2 are kept again");

const anaPage = `/subscription?t=${ana.token}`;
r = await call("GET", `${anaPage}&do=change`);
ok(r.text.includes('value="fr1000x18-3"') && r.text.includes('value="fr1000x18-box"') && r.text.includes(">2 packs<") && r.text.includes(">3 packs<") && r.text.includes(">Full box<") && !r.text.includes('value="fr1000x18-1"') && !r.text.includes('value="tray1"'), "change page: 2 packs, 3 packs and the full box, no single pack, and no cage trays while they are off");
r = await call("POST", `${anaPage}&do=change`, { form: { bundle: "fr1000x18-1", every: "1", quantity: "1" } });
ok(subOf(0).bundle === "fr1000x18-2", "change: one pack is not a weekly size");
r = await call("POST", `${anaPage}&do=change`, { form: { bundle: "tray1" } });
ok(subOf(0).bundle === "fr1000x18-2", "change: a size off the shop is not taken");
r = await call("POST", `${anaPage}&do=change`, { form: { bundle: "fr1000x18-box", every: "1", quantity: "1" } });
ok(subOf(0).bundle === "fr1000x18-box" && kept() === 9 && (await shopLeft()) === 4, "change to a full box: 9 packs kept for 13 Mar");
r = await call("GET", "/api/admin/subscriptions", { headers: admin });
row = r.data.subs.find((x) => x.id === ana.id);
ok(row.unit === "pack" && row.trays === 9 && r.data.week.unit === "pack" && r.data.sizes.map((z) => z.key).join() === "fr1000x18-2,fr1000x18-3,fr1000x18-box" && r.data.sizes[0].name === "2 packs" && r.data.sizes[1].name === "3 packs" && r.data.sizes[2].name === "Full box", "admin: free range sizes from 2 packs, and counts in packs");
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { id: ana.id, action: "change", bundle: "box" } });
ok(subOf(0).bundle === "fr1000x18-box", "admin: cage trays are not taken while they are off the shop");

r = await call("POST", `${anaPage}&do=skip&for=2027-03-13`);
ok(subOf(0).nextRun === "2027-03-20" && kept() === 0 && (await shopLeft()) === 13, "a skipped week keeps nothing back");
r = await call("POST", `${anaPage}&do=unskip&for=2027-03-13`);
ok(subOf(0).nextRun === "2027-03-13" && kept() === 9, "undo the skip: kept again");
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { on: false } });
ok(kept() === 0 && (await shopLeft()) === 13, "paused for everyone: nothing kept");
r = await call("POST", "/api/admin/subscriptions", { headers: admin, body: { on: true } });
ok(kept() === 9, "back on: kept again");
r = await call("POST", `${anaPage}&do=pause`);
ok(kept() === 0, "a paused order keeps nothing back");
r = await call("POST", `${anaPage}&do=resume`);
ok(subOf(0).status === "active" && kept() === 9, "resumed: kept again");

// A size that has gone off the shop is never charged; the shop is told.
{
  const s1 = subOf(0);
  store.set(`sub:${s1.id}`, JSON.stringify({ ...s1, bundle: "tray2" }));
}
at("2027-03-12T00:15");
const nCharges = charges().length;
await cron();
ok(charges().length === nCharges && /off the shop/.test(kv("sub:lastrun").error || ""), "a cage repeat order is not charged while cage trays are off the shop");

/* ---------- 15. Thursday reminders once cage trays are off (Kanna, 2 Dec 2026) ---------- */
// Cage box regulars keep their cage order through the private link in their own reminder:
// the shop lists free range only, but their email offers their usual cage box and its Order
// again link may buy it (one-off). Once cage has no price, they get the closest free range
// order instead, never a cage tray the shop no longer sells, and the email says why.
store.set("settings", JSON.stringify({ ...kv("settings"), stock: { fr1000x18: 30 }, traysAvailable: 60, mainOff: true }));
// Saved under the shop's own key for that email (the first 24 hex of its SHA-256).
const remindKey = (email) => createHash("sha256").update(email).digest("hex").slice(0, 24);
const remindFor = (rec) => {
  const h = remindKey(rec.email);
  store.set(`remind:sub:${h}`, JSON.stringify(rec));
  store.set(`remind:tok:${rec.token}`, h);
  store.set("remind:index", JSON.stringify([...(kv("remind:index") || []), h]));
};
const cafe = { email: "cafe@example.com", name: "Chris Lee", phone: "0412000111", bundle: "box", quantity: 1, deliveryStreet: "1 Crown Street", deliverySuburb: "Surry Hills", deliveryCity: "Sydney", deliveryPostcode: "2010", lastPaidAt: "2027-02-01T00:00:00.000Z", lastPickupDate: "6 Feb", optedInAt: "2027-01-01T00:00:00.000Z", token: "c".repeat(32) };
remindFor(cafe);
remindFor({ ...cafe, email: "tray@example.com", name: "Toni Ray", bundle: "tray1", token: "d".repeat(32) });
remindFor({ ...cafe, email: "pack@example.com", name: "Pat Kim", bundle: "fr1000x18-3", token: "e".repeat(32) });
remindFor({ ...cafe, email: "west@example.com", name: "Wes Park", phone: "0412000222", deliveryStreet: "9 Oak Road", deliverySuburb: "West Pennant Hills", deliveryPostcode: "2125", token: "a".repeat(32) });
at("2027-03-18T10:15");
for (let i = 0; i < 4; i++) await cron();
const mailTo = (to) => mailbox.filter((m) => m.toAddress === to).at(-1);
let m = mailTo("cafe@example.com");
ok(m && m.subject.startsWith("Eggs this Saturday, 20 Mar?") && m.content.includes("Hi Chris, want the same again?") && m.content.includes("Full box (180 eggs)") && m.content.includes("$72.00") && m.content.includes("$77.00") && m.content.includes("Make it weekly") && m.content.includes("every Saturday for $72.00") && !m.content.includes("cage egg trays"), "cage box regular: their usual cage box, $72 plus $5 delivery, and they may make it weekly");
r = await call("GET", `/api/reorder?t=${cafe.token}`);
ok(r.data.bundle === "box" && r.data.same === true && r.data.cage?.main === true && r.data.cage.options.map((o) => o.key).join() === "tray1,tray2,box" && r.data.deliverySuburb === "Surry Hills", "cage box regular: Order again opens the cage box, with the cage sizes for the form");
r = await call("GET", "/api/settings");
ok(!r.data.shop.some((v) => v.main), "the shop itself still lists no cage trays");
m = mailTo("tray@example.com");
ok(m && m.content.includes("Egg tray (30 eggs)") && m.content.includes("$18.00") && m.content.includes("every Saturday for $13.00"), "one cage tray regular: their usual tray");
m = mailTo("pack@example.com");
ok(m && m.content.includes("Hi Pat, want the same again?") && m.content.includes("3 free range 18 packs 1kg (54 eggs)") && m.content.includes("Make it weekly") && !m.content.includes("cage egg trays"), "a free range regular: the same again, with the weekly offer");
r = await call("GET", `/api/reorder?t=${"e".repeat(32)}`);
ok(r.data.bundle === "fr1000x18-3" && r.data.same === true && r.data.cage === null, "a free range regular: Order again fills in their own order, no cage");
// Buying: only a cage regular's own link may buy cage, one-off or weekly (Kanna, 3 Dec 2026).
const cageBuy = { name: "Chris Lee", phone: "0412000111", bundle: "box", deliveryStreet: "1 Crown Street", deliverySuburb: "Surry Hills", deliveryPostcode: "2010" };
r = await buy(cageBuy);
ok(r.status === 400 && r.data.code === "not_sold", "cage box without the link: refused");
r = await buy({ ...cageBuy, reorder: "e".repeat(32) });
ok(r.status === 400, "cage box through a free range customer's link: refused");
r = await buy({ ...cageBuy, reorder: "f".repeat(32) });
ok(r.status === 400, "cage box through a made-up link: refused");
r = await buy({ ...cageBuy, reorder: cafe.token });
const csCage = [...stripe.sessions.values()].at(-1);
ok(r.status === 200 && r.data.price === 77 && !csCage.sent.get("metadata[repeat]") && !csCage.sent.get("payment_intent_data[setup_future_usage]"), "cage box through their own link: $72 plus $5 delivery, one-off");
await pay(csCage.id, { email: "cafe@example.com", customer: "cus_9", pm: "pm_90" });
ok(kv(`remind:sub:${remindKey(cafe.email)}`).cage === true && kv(`remind:sub:${remindKey(cafe.email)}`).lastPickupDate === "20 Mar" && kv("settings").traysAvailable === 54, "paid: the box comes out of cage stock, and they stay a cage regular");
// Weekly through their own link: $72 with free delivery, the card is kept, and it is charged each
// Thursday night although cage trays are off the shop.
const westBuy = { name: "Wes Park", phone: "0412000222", bundle: "box", deliveryStreet: "9 Oak Road", deliverySuburb: "West Pennant Hills", deliveryPostcode: "2125" };
r = await buy({ ...westBuy, repeat: 1 });
ok(r.status === 400, "weekly cage box without the link: refused");
r = await buy({ ...westBuy, reorder: "a".repeat(32), repeat: 1 });
const csWest = [...stripe.sessions.values()].at(-1);
ok(r.status === 200 && r.data.price === 72 && r.data.deliveryFee === 0 && csWest.sent.get("metadata[repeat]") === "1" && csWest.sent.get("payment_intent_data[setup_future_usage]") === "off_session", "weekly cage box through their own link: $72, free delivery, the card is kept");
await pay(csWest.id, { email: "west@example.com", customer: "cus_w", pm: "pm_w" });
const west = subOf(0);
ok(west.bundle === "box" && west.cageRegular === true && west.every === 1 && west.lastRun === "2027-03-20" && west.nextRun === "2027-03-27" && west.status === "active", "weekly cage box: started, next delivery 27 Mar");
r = await call("GET", `/subscription?t=${west.token}&do=change`);
ok(r.text.includes('value="box" checked') && r.text.includes('value="tray2"') && r.text.includes('value="fr1000x18-box"'), "their change page offers the cage sizes too");
at("2027-03-26T00:15");
const nWest = charges().length;
await cron();
ok(charges().length === nWest + 1 && charges().at(-1).params.get("amount") === "7200" && subOf(0).nextRun === "2027-04-03" && orders()[0].bundle === "box" && orders()[0].pickupDate === "27 Mar", "weekly cage box: $72 charged Thursday night for 27 Mar while cage is off the shop");
// Cage off for good (no price in Admin): the closest free range order, and the email says why.
{
  const st = kv("settings");
  store.set("settings", JSON.stringify({ ...st, prices: { ...st.prices, tray1: 0, tray2: 0, box: 0 } }));
}
at("2027-04-01T10:15");
for (let i = 0; i < 4; i++) await cron();
m = mailTo("cafe@example.com");
ok(m && m.subject.startsWith("Eggs this Saturday, 3 Apr?") && m.content.includes("Hi Chris, we don&#39;t sell cage egg trays any more. This free range order is the closest to your last one.") && m.content.includes("Box of 9 free range 18 packs 1kg (162 eggs)") && m.content.includes("$95.00") && !/180.eggs|\(30.eggs/.test(m.content) && m.content.includes("Make it weekly") && m.content.includes("every Saturday for $90.00"), "no cage price: the cage box regular is offered the free range box, $90 plus $5 delivery, with why");
r = await call("GET", `/api/reorder?t=${cafe.token}`);
ok(r.data.bundle === "fr1000x18-box" && r.data.quantity === 1 && r.data.same === false && r.data.cage === null, "no cage price: Order again fills in the free range box");
m = mailTo("tray@example.com");
ok(m && m.content.includes("2 free range 18 packs 1kg (36 eggs)") && m.content.includes("$27.00") && m.content.includes("we don&#39;t sell cage egg trays any more"), "no cage price: one cage tray becomes 2 free range packs, never the single pack");
r = await call("GET", `/api/reorder?t=${"d".repeat(32)}`);
ok(r.data.bundle === "fr1000x18-2" && r.data.quantity === 1 && r.data.same === false, "no cage price: Order again fills in 2 packs");
r = await buy({ ...cageBuy, reorder: cafe.token });
ok(r.status === 400, "no cage price: not even their link buys cage");
// Too few packs for any size a reminder offers: no reminder that week.
store.set("settings", JSON.stringify({ ...kv("settings"), stock: { fr1000x18: 1 } }));
at("2027-04-08T11:15");
for (let i = 0; i < 4; i++) await cron();
ok(mailbox.filter((x) => x.subject.startsWith("Eggs this Saturday, 10 Apr?")).length === 0, "nothing to offer: no reminder that week");

/* ---------- 16. A paused order gets a Thursday reminder (Kanna, 3 Dec 2026) ---------- */
// Sydney is UTC+10 from 4 Apr 2027, and at() reads +11, so 11:15 here is 10:15 in Sydney.
store.set("settings", JSON.stringify({ ...kv("settings"), stock: { fr1000x18: 30 } }));
at("2027-04-12T10:00");
r = await buy({ repeat: 1, bundle: "fr1000x18-2", phone: "0434567899", name: "Lou Grant", deliveryStreet: "5 Hill Street" });
await pay([...stripe.sessions.values()].at(-1).id, { email: "lou@example.com", customer: "cus_l", pm: "pm_l" });
const lou = subOf(0);
const louPage = `/subscription?t=${lou.token}`;
at("2027-04-13T12:00");
r = await call("POST", `${louPage}&do=pause`);
ok(subOf(0).status === "paused" && subOf(0).id === lou.id, "paused on Tuesday");
at("2027-04-15T11:15");
await cron();
ok(!mailTo("lou@example.com") || !/paused/.test(mailTo("lou@example.com").subject), "paused two days ago: no paused email that Thursday yet");
at("2027-04-22T11:15");
await cron();
m = mailTo("lou@example.com");
ok(m && m.subject === "Eggs this Saturday, 24 Apr? Your weekly order is paused" && m.content.includes("Hi Lou, your weekly order is paused, so nothing is coming this Saturday.") && m.content.includes("$22.00") && m.content.includes(`/subscription?t=${lou.token}"`) && m.content.includes(`/subscription?t=${lou.token}&amp;do=quiet`) && m.content.includes("Stop these emails") && m.content.includes("Start again by midnight tonight to get eggs this Saturday."), "paused a week: Thursday email with Start again and Stop these emails");
const louMails = mailbox.filter((x) => x.toAddress === "lou@example.com").length;
await cron();
ok(mailbox.filter((x) => x.toAddress === "lou@example.com").length === louMails, "one paused email a Thursday");
r = await call("GET", louPage);
ok(r.text.includes("Start again from Saturday 24 Apr"), "the email's button opens their page, which starts it again from this Saturday");
r = await call("GET", `${louPage}&do=quiet`);
ok(r.text.includes("Stop these emails?") && subOf(0).quiet !== true, "Stop these emails only asks from a link");
r = await call("POST", `${louPage}&do=quiet`);
ok(r.to.endsWith("&ok=quiet") && subOf(0).quiet === true && subOf(0).status === "paused", "Stop these emails: done, still paused");
at("2027-04-29T11:15");
await cron();
ok(mailbox.filter((x) => x.toAddress === "lou@example.com").length === louMails, "stopped: no paused email the next Thursday");
r = await call("POST", `${louPage}&do=resume`);
ok(subOf(0).status === "active" && subOf(0).quiet === undefined, "starting again turns the paused emails back on for next time");

/* ---------- 17. A café's own prices (Kanna, 5 Dec 2026) ---------- */
// Sydney is UTC+10 here and at() reads +11: "10:00" is 9am in Sydney.
at("2027-05-03T10:00");
r = await call("POST", "/api/trade/request", { headers: shop, body: { business: "Crown Street Deli", name: "Jo Park", phone: "0412 999 888", suburb: "Darlinghurst", eggs: ["cage700", "bogus"], boxes: "3", message: "Mostly 700g" } });
ok(r.status === 200 && kv("trade:leads")?.[0]?.business === "Crown Street Deli" && kv("trade:leads")[0].eggs.join() === "cage700" && kv("trade:leads")[0].phone === "0412999888", "Get your price: kept for the admin");
ok(mailbox.at(-1).subject === "Café price request: Crown Street Deli, Darlinghurst" && mailbox.at(-1).toAddress === "orders@getyolko.com" && mailbox.at(-1).content.includes("Boxes a week: 3"), "Get your price: a note in the shop mailbox");
r = await call("POST", "/api/trade/request", { body: { business: "Crown Street Deli", name: "Jo Park", phone: "0412999888", suburb: "Darlinghurst" } });
ok(r.status === 403, "Get your price: only from the site");
r = await call("POST", "/api/trade/request", { headers: shop, body: { business: "Crown Street Deli", name: "Jo Park", phone: "12345", suburb: "Darlinghurst" } });
ok(r.status === 400 && kv("trade:leads").length === 1, "Get your price: needs a phone number to text");
r = await call("POST", "/api/admin/trade", { body: { action: "save", cafe: { business: "Nope", prices: { cage700case: 1 } } } });
ok(r.status === 401, "cafés: admin only");
r = await call("POST", "/api/admin/trade", { headers: admin, body: { action: "save", lead: kv("trade:leads")[0].id, cafe: { business: "Bean There Café", contact: "Ana Ruiz", phone: "0423456781", street: "Shop 2, 10 Crown Street", suburb: "Surry Hills", postcode: "2010", auto: false, prices: { cage700case: 47, cage600case: "39", fr700case: "", cf600case: -3 } } } });
const cafeRec = r.data?.cafes?.[0];
ok(r.status === 200 && cafeRec && cafeRec.prices.cage700case === 47 && cafeRec.prices.cage600case === 39 && !("fr700case" in cafeRec.prices) && !("cf600case" in cafeRec.prices) && !("token" in cafeRec), "admin: a café keeps only real prices, and the list gives its link");
ok(r.data.leads[0].done === true && r.data.products.slice(0, 4).map((x) => `${x.key}=${x.start}`).join() === "cage600case=43,cage700case=51,fr600case=78,fr700case=84", "admin: the request is ticked off, and new cafés start at Kanna's $43, $51, $78 and $84");
const tok = /[?&]c=([a-f0-9]{32})$/.exec(cafeRec.link)?.[1];
r = await call("GET", `/api/trade?t=${tok}`);
ok(r.status === 200 && r.data.business === "Bean There Café" && r.data.items.map((i) => i.key).join() === "cage600case,cage700case" && r.data.items[1].price === 47 && r.data.items[1].name === "Cage 700g" && r.data.contact.suburb === "Surry Hills", "its link: its own two prices and its details");
r = await call("GET", `/api/trade?t=${"0".repeat(32)}`);
ok(r.status === 404 && !r.text.includes("47"), "a made-up link shows nothing");
r = await call("GET", "/api/settings");
ok(!r.text.includes("Bean There"), "the shop's settings know nothing of the café");
const cafeBuy = { name: "Ana Ruiz", phone: "0423456781", bundle: "cage700case", quantity: 2, deliveryStreet: "Shop 2, 10 Crown Street", deliverySuburb: "Surry Hills", deliveryCity: "Sydney", deliveryPostcode: "2010" };
r = await buy({ ...cafeBuy, trade: "f".repeat(32) });
ok(r.status === 400 && r.data.code === "trade", "a wrong link buys nothing");
r = await buy({ ...cafeBuy, trade: tok, bundle: "fr700case" });
ok(r.status === 400 && r.data.code === "trade", "a box the café has no price for is not sold to it");
const stockBefore = JSON.stringify(kv("settings").stock || {});
r = await buy({ ...cafeBuy, trade: tok, repeat: 1 });
const cafeCs = [...stripe.sessions.values()].at(-1);
ok(r.status === 200 && r.data.unitPrice === 47 && r.data.subtotal === 94 && r.data.deliveryFee === 0 && cafeCs.sent.get("line_items[0][price_data][unit_amount]") === "4700" && cafeCs.sent.get("customer_creation") === "always" && cafeCs.sent.get("cancel_url").endsWith(`/cafes?c=${tok}`), "weekly through its link: 2 boxes at $47, free delivery, card kept, back to its page");
ok(/at your price/.test(cafeCs.sent.get("custom_text[submit][message]")) && cafeCs.sent.get("metadata[trade]") === cafeRec.id, "the pay page says later charges are at their price");
await pay(cafeCs.id, { email: "ana@example.com", customer: "cus_c", pm: "pm_c" });
const cafeSub = subOf(0);
ok(cafeSub.trade?.prices?.cage700case === 47 && cafeSub.trade.id === cafeRec.id && cafeSub.bundle === "cage700case" && cafeSub.quantity === 2 && cafeSub.status === "active" && cafeSub.nextRun === "2027-05-15", "the weekly order keeps the café's prices");
ok(JSON.stringify(kv("settings").stock || {}) === stockBefore && !orders().find((o) => o.sessionId === cafeCs.id).stockTaken, "the café's boxes never touch the shop's stock");
r = await buy({ ...cafeBuy, trade: tok, bundle: "cage600case", quantity: 1, phone: "0423456782", deliveryStreet: "8 Bourke Street" });
ok(r.status === 200 && r.data.price === 44 && r.data.deliveryFee === 5, "once through its link: $39 and $5 delivery");
r = await call("POST", "/api/admin/trade", { headers: admin, body: { action: "save", cafe: { ...cafeRec, link: undefined, weekly: undefined, prices: { ...cafeRec.prices, cage700case: 49 } } } });
ok(r.status === 200 && subOf(0).trade.prices.cage700case === 49 && r.data.cafes[0].weekly.length === 1, "a new price in the admin reaches its weekly order");
const cafePage = `/subscription?t=${cafeSub.token}`;
r = await call("GET", `${cafePage}&do=change`);
ok(r.text.includes('value="cage600case"') && r.text.includes("Cage 600g") && !r.text.includes('value="tray1"') && !r.text.includes('value="fr1000x18-2"'), "change page: only the boxes the café has a price for");
r = await call("POST", `${cafePage}&do=change`, { form: { bundle: "tray1" } });
ok(subOf(0).bundle === "cage700case", "change: a shop size is not taken for a café");
const nCafe = charges().length;
at("2027-05-14T01:15");
for (let i = 0; i < 4; i++) await cron();
const cafeCharge = charges().slice(nCafe).find((c) => c.params.get("metadata[subId]") === cafeSub.id);
ok(cafeCharge && cafeCharge.params.get("amount") === "9800", "Thursday night: 2 boxes charged at the café's new $49");
const cafeOrder = orders().find((o) => o.subId === cafeSub.id && o.pickupDate === "15 May");
ok(cafeOrder && cafeOrder.paymentStatus === "paid" && cafeOrder.trade?.unit === 49 && cafeOrder.deliveryFee === 0 && !cafeOrder.stockTaken, "its order: paid, the café's, free delivery, no stock taken");
r = await call("POST", "/api/admin/trade", { headers: admin, body: { action: "save", cafe: { id: cafeRec.id, business: "Bean There Café", auto: false, prices: { cage700case: 49 }, status: "paused" } } });
r = await call("GET", `/api/trade?t=${tok}`);
ok(r.status === 200 && r.data.active === false && r.data.items.length === 0, "paused café: its link shows no prices");
r = await buy({ ...cafeBuy, trade: tok });
ok(r.status === 400 && r.data.code === "trade", "paused café: nothing is bought through it");

/* ---------- 18. Café prices from costs (Kanna, 5 Dec 2026: "we can just add costs every week ... it calculates and set prices for every customer") ---------- */
ok(cafeRec.auto === false, "a café saved with its own prices keeps them");
r = await call("POST", "/api/admin/trade", { headers: admin, body: { action: "save", cafe: { business: "Corner Kitchen", contact: "Sam Lee", phone: "0423456790", street: "3 Oxford Street", suburb: "Darlinghurst", postcode: "2010", prices: { cage700case: 47, fr600case: 70 } } } });
const autoRec = (r.data?.cafes || []).find((c) => c.business === "Corner Kitchen");
ok(r.status === 200 && autoRec?.auto === true && autoRec.prices.cage700case === 51 && autoRec.prices.fr600case === 78 && !("cage600case" in autoRec.prices), "a new café follows the costs: the boxes it is offered take the prices from costs, $51 and $78: " + JSON.stringify(autoRec?.prices));
const autoTok = /[?&]c=([a-f0-9]{32})$/.exec(autoRec.link)?.[1];
r = await buy({ ...cafeBuy, name: "Sam Lee", phone: "0423456790", deliveryStreet: "3 Oxford Street", deliverySuburb: "Darlinghurst", trade: autoTok, quantity: 1, repeat: 1 });
ok(r.status === 200 && r.data.unitPrice === 51, "its link sells at the price from costs: $51");
await pay([...stripe.sessions.values()].at(-1).id, { email: "sam@example.com", customer: "cus_k", pm: "pm_k" });
const autoSubId = kv("sub:index").find((id) => kv(`sub:${id}`)?.trade?.id === autoRec.id);
ok(autoSubId && kv(`sub:${autoSubId}`).trade.prices.cage700case === 51, "its weekly order is at $51");
r = await call("POST", "/api/admin/trade", { body: { action: "costs", costs: { cage700: 1 } } });
ok(r.status === 401, "costs: admin only");
r = await call("POST", "/api/admin/trade", { headers: admin, body: { action: "costs", costs: { cage700: 44 }, keeps: { fr600: 16, cage600: "abc" } } });
const autoAfter = (r.data?.cafes || []).find((c) => c.id === autoRec.id);
// Locked dollars (Kanna: "so that our margins are locked"). Cage 700g: ($44 + $10 + 30c) / (1 - 1.65%) = $55.21.
// Free range 600g: ($62 + $16 + 30c) / (1 - 1.65%) = $79.61.
ok(r.status === 200 && r.data.updated === 1 && autoAfter.prices.cage700case === 55 && autoAfter.prices.fr600case === 80, "new costs: the café that follows them is repriced, $55 and $80: " + JSON.stringify(autoAfter?.prices));
ok(kv(`trade:${cafeRec.id}`).prices.cage700case === 49, "a café with its own prices is left alone");
ok(kv(`sub:${autoSubId}`).trade.prices.cage700case === 55, "its weekly order takes the new price from its next charge");
const p700 = r.data.products.find((x) => x.key === "cage700case");
ok(kv("settings").dozenCosts.cage700 === 44 && kv("settings").tradeKeeps.fr600 === 16 && kv("settings").tradeKeeps.cage600 === 10 && p700.start === 55 && p700.keep === 10 && p700.cost === 44, "the costs and what is kept are saved; a bad keep leaves the old one; a new café starts at the new price");
r = await call("PUT", "/api/settings", { headers: admin, body: { dozenCosts: { cage700: 40 } } });
ok(r.status === 200 && kv(`trade:${autoRec.id}`).prices.cage700case === 51 && kv("settings").tradeKeeps.fr600 === 16, "a cost saved in Stock & prices reprices the cafés too, and keeps the keep rates");
r = await call("GET", "/api/settings");
ok(r.status === 200 && !("dozenCosts" in r.data) && !("tradeKeeps" in r.data) && !("boxCost" in r.data) && !("trayCosts" in r.data), "the public settings show no costs and no keep rates");
r = await call("GET", "/api/settings", { headers: admin });
ok(r.data.tradeKeeps.cage600 === 10 && r.data.dozenCosts.cage700 === 40 && Number.isFinite(r.data.boxCost), "the admin still sees them");

if (failed) console.log(`${failed} check(s) failed`);
else console.log("repeat order tests passed");
process.exit(failed ? 1 : 0);
