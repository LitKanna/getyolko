# AGENTS.md

## Cursor Cloud specific instructions

### Copy style (hard rule)
Never use em dashes (`-`) anywhere on the website or in storefront/admin UI copy.
Prefer a period, comma, colon, or hyphen (`-`) instead. Same for docs you add to this repo
when they are user-facing; avoid reintroducing `-` in `index.html`, `app.js`, or the admin
page `infra/admin.html` (served by the Worker at `/admin`).

### What this repo is
YOLKO (`getyolko`) is a single **static, one-page marketing/ordering website** for selling
fresh egg trays. The core files are `index.html`, `styles-modern.css`, `app.js`, and `config.js`.
There is **no framework and no build step**. The files are served as-is.

### Run the site (the main product)
From the repo root:

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080. No install is required just to view/use the site.

### Generated pages (non-obvious)
The suburb pages (`egg-delivery-*.html`), `egg-delivery-sydney.html`, `cafes.html`,
`egg-prices-sydney.html`, `egg-delivery-areas.html`, `404.html`, `sitemap.xml`, `assets/coverage-map.svg`, and the
JSON-LD, FAQ, delivery map and next-delivery-date blocks inside `index.html` (between
`<!-- name:start -->` / `<!-- name:end -->` markers) are generated. Edit `infra/build-pages.mjs`
(copy, prices, `CSS_V`, structured data), `infra/coverage-map.mjs` (the dot map, drawn from the
same zone data checkout uses) or `infra/build-areas-page.mjs` (the A to Z suburb list), then run
`node infra/build-pages.mjs && node infra/build-areas-page.mjs`. Never put the Sydney Markets
address or its 2129 postcode on any page: YOLKO is a home-based, service-area business.

The three plain pages (`privacy.html`, `terms.html`, `data-deletion.html`) keep their words by
hand, but the build writes their icon links, stylesheet links, header and footer (markers
`icons`, `styles`, `header`, `footer`), so they always match the shop. Their body is
`<article class="legal">` with a `.legal-head` (title, date) and a `.legal-body`.

### Polish, not a new look (14 Nov 2026)
Kanna turned down 21 proposed new looks and chose "Polish the site I have now": no new look, go
page by page fixing spacing, sizes and anything untidy, and show each fix as a before and after
picture. Round 1 (build 251): the plain pages got the shop header and footer; on
`/egg-delivery-areas` the A to Z fold (`.az-all`) sits under the map and the search card is one
row; on phones the hero facts stack and suburb chips inside a card become a two-column grid;
paired cards with a button (`.panel:has(> .hero-cta)`) line their buttons up; short pages
(`.legal`, `.notfound`) push the footer to the bottom of the screen. Round 2 (build 252) went
through every state of the order form and checkout: see "Messages in the form" below.
Round 3 (build 253): the referral landing (below), the paired cards on suburb pages
(`.local-near` gives the suburb chips the wider column so the two cards end level), a menu on
phones and tablets (`.menu`, a `<details>` in the header written by `menu()` in
`infra/build-pages.mjs`: Delivery, Suburbs, Cafés, Questions; the header still carries no
phone number), short ledes that wrap into even lines (`text-wrap: balance` on `.hero-sub`,
`.section-head p`, `.cta-panel p`, so "$5 flat." is never left alone on a line), the two shop
tables on `/egg-prices-sydney` sharing one set of columns (those tables are gone since the
page was rebuilt, see "Public egg price page"), a reading width on full-width cards
(`.panel > p`), the search box placeholder showing whole on phones, and wide screens (below).

Round 4 (build 256): Kanna asked to "remove unnecessary things" from the Delivery, Suburbs and
Bulk eggs pages, so each of them says a thing once. Keep them this lean.
- `/egg-delivery-sydney`: hero, three steps (`DELIVERY_STEPS`, the homepage's words), the map
  card with the search and the suburb pages as chips under it (the homepage's card; the grid of
  suburb cards is gone), prices, the yellow panel. No Questions section.
- `/egg-delivery-areas`: hero, then one card (`.areas-finder`): the search and its matches on
  the left, the map on the right, the A to Z fold under it. From 901px the words start a set
  distance from the top of the card, so the box does not move as matches arrive. No Questions
  section: the search answers them.
- The bulk eggs page is gone since 5 Dec 2026: `/bulk-eggs-sydney` answers 301 to `/cafes`
  (`MOVED_PAGES` in the worker). See "Cafés page" below.
- A page without its own Questions section goes in `NO_FAQ`, so its Questions links (header,
  phone menu and footer) open the homepage's; on every other page all three open that page's
  own questions. The yellow panel has one button; `ctaBand` takes it as `primary`.
- The hero line never repeats the three facts under it (Saturday, $5 flat, card).
- The line under a Questions heading is "Can't find your answer? Message us." Kanna did not
  want "a real person will reply". No phone number there: the buttons open WhatsApp and email.
- The map takes at most half its card (`min(29.375rem, 50%)`), so the search box beside it
  keeps its width on a small laptop.

Round 5 (build 257), three things Kanna asked for on 15 Nov 2026:
- No trail of links above a page's heading ("Home / Egg delivery Sydney / Delivery areas").
  Kanna did not understand it beside the menu's own names (Delivery, Suburbs, Bulk eggs, now Cafés). Do
  not bring it back. Each page still carries its `BreadcrumbList` data for search.
- `repeat=1` picks Weekly and `repeat=2` Fortnightly on the order form's switch
  (`preselectRepeat` in `app.js`), as `b=` picks the pack.

### Cafés page (/cafes; Kanna, 5 Dec 2026)
Kanna replaced the bulk eggs page with a page for cafés and restaurants. Rules:
- NO PRICE ON THE PUBLIC PAGE, not in the words, not in the JSON-LD, not in hidden text (rule
  14 in `shop-rules-test.mjs`). Only "$5" for one-off delivery may appear. The homepage's retail
  prices stay as they are.
- Each café has its own prices, set by Kanna in Admin > Cafés (`tradeAdmin`, `saveTrade` in the
  worker; KV `trade:index`, `trade:<id>`, `trade:tok:<token>`, `trade:leads`). A café sees them
  only through its private link, `/cafes?c=<32 hex token>`. `CAFE_EARLY` (in the head, before
  the Meta pixel) reads the token, keeps it in sessionStorage and strips it from the address,
  so it never reaches analytics. `GET /api/trade?t=` returns that café's view (no-store).
- Products are the catalogue's dozen cases (`<variety>case`: 15 dozen, 180 eggs, on cardboard
  trays). The page shows four: cage 600g and 700g, free range 600g and 700g (`TRADE_FIRST`);
  other sizes sit under "More sizes" in Admin.
- Prices from costs, margins locked (Kanna, 5 Dec 2026: "we can just add costs every week ... it
  calculates and set prices for every customer" and "so that our margins are locked"): a box's café
  price is its market cost (`settings.dozenCosts`, per box of 15 dozen) plus the dollars Kanna keeps
  on it (`settings.tradeKeeps`: cage $10, free range 600g $14, 700g $12) plus the card fee (1.65% +
  30c on the whole price), to the nearest dollar (`tradeCostPrice`). At $32/$40/$62/$70 that is
  $43/$51/$78/$84. Admin > Cafés > Update costs saves them; every café with `auto` (the default) then
  takes the new prices, and so do its repeat orders from their next charge (`repriceCafes`). A cost
  saved in Stock & prices does the same. A café set to "Own prices" (`auto: false`) keeps what was
  typed, and Admin shows for each of its boxes the most Kanna can pay at the market and still keep the
  locked amount, and flags a box when this week's cost leaves it 50c or more under. `TRADE_START` is
  only the fallback when a box has no cost or keep. The public `/api/settings` never carries costs or
  what is kept.
- The look (redesigned 5 Dec 2026, after Kanna called the first one "so bad"; first screen
  drawn the same day: "just like main page i want an art work on the page of cafes"). The first
  screen is a drawn café, like the homepage's farm (see "Cafés page first screen" below), with
  the usual three hero facts under it. Then "What we deliver": the heading, two pictures side by
  side on white cards (a dozen in its carton, "A dozen"; a cardboard tray of 30, "6 trays of
  30, 15 dozen in every box"), one white card per kind (Cage, Free range) with its 600g and 700g as
  tiles, and the delivery check as one white bar. "Get your price" is an ink panel with three
  numbered steps (yolk circles) beside the form on a white card; once sent, the card says thanks
  with a yolk tick. Yellow only on buttons, the step numbers and the total.
- The dozen and the tray (`assets/pictures/cafe-dozen-*`, `cafe-tray-*`, `CAFE_PACK_V`): Kanna
  sent two shop pictures (an open dozen carton and a tray of 30, studio shots on white) and asked
  for them made again "with highest vector and SVG quality". A first try drawn in code (SVG) she
  called "so bad" the same day: do not draw them again. These are new studio-style pictures made
  with an image tool, on white, shown on white cards; never that shop's files. They are not photos
  of YOLKO's own eggs: never caption them as such. Masters and how they were made:
  `/mnt/project-files/site/cafes-redesign/art/eggs/`. A tray must count 30 (5 by 6), a dozen 12.
  To Kanna a café box is "dozen eggs / cardboard tray eggs". The earlier photos (a box of trays,
  a market stall) were taken off. They must look crisp: Kanna called them "blurry" when laptops
  loaded the 768 picture. A screen 640px or wider always loads the 1536 one; phones 1024 or 1536;
  export them only with `export.py` in that folder (high quality, sharpened after the resize).
- A café's link shows its prices as cards it picks from (`#cb-sizes .cb-card`: the tray
  picture on white, name, box price, price a dozen), then the order on two cards: how many, how often and the
  address on white, the total and Pay on yolk.
- Through its link a café orders once (+$5 delivery) or weekly or fortnightly (free delivery),
  1 to 10 boxes, and pays on Stripe. `/api/buy-now` with `trade: <token>` prices the order from
  the café's record on the server, never from the page. Weekly café orders are ordinary
  subscriptions carrying `trade` (pause, skip, change, cancel, emails all work); a price change
  in Admin reaches the café's live subscriptions. Café boxes never move shop stock.
- The public page asks for prices instead ("Get your price", `POST /api/trade/request`,
  rate-limited, honeypot): the request lands in Admin > Cafés under "Asked for prices" and is
  emailed to orders@. Kanna sets prices from it and sends the link by WhatsApp (copy button).

### Cafés page first screen (the café; 5 Dec 2026)
`cafe.js` draws it into `<div class="farm cafe-art" data-cafe>` in the hero (`.hero-farm
.hero-cafe`); pictures in `assets/cafe/` (sources in `assets/cafe/SOURCES.txt`). Like the farm:
- Egg Crew hand only, no words, no price, no brand on the art. The café is a drawing, never a
  real café. Pieces: café front with a yolk awning (`facade`, `door`), the frying chef in the
  window tossing an egg, a table with two chairs in front (desktop only), the cool waiter on wide
  screens with room, and the delivery egg pushing a trolley of two boxes.
- The loop: he walks in from the right, stops with his boxes at the door, the door swings open,
  the boxes hop in one after the other, the door shuts, he hops round and walks out with the
  empty trolley, and comes back after a pause. The chef tosses every few seconds.
- His legs are drawn in code (ink rubber-hose paths) with sneaker pictures; the step is short and
  his feet never cross or pass each other; a planted foot never slides (the step follows the
  distance walked); walks start and end on a resting pose.
- The opening (pieces pop up) plays once per page load, never again on a resize or while a
  tablet's bars slide; it is built again only when the words or the box really move.
  Hidden or off screen, it sleeps. Reduced motion: a still picture with him at the door.
- Layout: desktop, words left and the café standing on the pavement at the right; an upright
  tablet over 900px, the café under the buttons across the screen; phones and tablets under
  901px, the café between the line and the buttons, never letting him go off the right edge
  where he stops (`STOP_R`), the window's left end may run off a narrow phone.
- Film it offline: `/mnt/project-files/site/cafes-redesign/art/film/cafe-film.mjs` (stepped
  clock, no network). Bump `CAFE_JS_V` (build-pages) when cafe.js changes and `V` in cafe.js when
  a picture changes.

Page pictures (Kanna, 15 Nov 2026). Kanna did not want the chalk tray photo on every screen, so
the Delivery page, the Suburbs page with its suburb pages, and the Bulk eggs page (now the Cafés page, which has its own first screen since 5 Dec 2026, see "Cafés page") each show
their own photograph in the hero. Since 30 Nov 2026 any page without its own picture shows the
free range photo (see "Free range only" below); the egg prices page keeps its tray photo. The
homepage has no photo on its first screen (see "Home page first screen").
- The three are REAL photographs, all public domain (CC0), each picked for what its page is
  about: a tray of brown eggs up close (`delivery`), Sydney's western suburbs from the air at
  dusk (`suburbs`), a café table seen from above with two omelettes, bread and coffee
  (`bulk`, Kanna's pick of three). The Delivery and Bulk photos are by Jakub Kapusnak
  (foodiesfeed.com); the aerial is "Western Sydney" by Yucalyptus on Wikimedia Commons. They
  are not photos of YOLKO's own trays or of a YOLKO customer: never caption them as such.
- Kanna turned down two Bulk photographs before this one, both close views of eggs in trays
  (flat from above, then rows running back), and kept the other two. Do not bring those back,
  and do not give the Bulk page another picture of eggs sitting in a tray.
- What Kanna turned down on the way, all drawn or generated: hand-made flat drawings
  ("dogshit"), poster illustrations with visual jokes ("why do they look so comical"), the
  same without the jokes and a painted version ("its cartoon look ... no taste"). Do not put
  drawings, renders or AI pictures here again: real photographs only, nothing cartoonish.
- Files: `assets/pictures/<name>-<640|928|1536>.<webp|jpg>`, the chalk photo's widths. The
  2048 px masters are not in the repo; `infra/build-page-pictures.py <folder>` makes the
  sizes from them (its header says where the masters and their sources are kept).
- In `infra/build-pages.mjs`, `heroSection({ picture })` shows a page picture and
  `page({ hero })` preloads it; both take a name from `PICTURES`, which also holds the alt
  text. Bump `PIC_V` when a picture changes. Share previews (`og:image`) and the JSON-LD
  images are the free range photo (`FR_PIC_V`, and `SHARE_IMG_V` in `share-preview.mjs`).
- Rules for any new one: a real photograph free for a shop to use (CC0), no other brand, no
  farm or hens, no faces, no readable lettering, trays rather than cartons, and it must still
  read at 335 px wide on a phone.

Sizes are in rem (round 3, non-obvious). Every length in `styles-modern.css` is written in rem,
where rem = px / 16 (13px is `0.8125rem`), and `html` sets `font-size: clamp(16px, 1vw, 20px)`.
Up to 1600px wide 1rem is 16px, so every size is the px number it always was. Past 1600px the
root grows with the screen (19.2px at 1920, 20px from 2000), and the whole page grows with it:
a 1920 monitor shows the page as it looks at 1600 instead of a small column in the middle.
Write new sizes in rem. Keep media query conditions and hairlines under 3px in px. Never set a
px `font-size` on `html`, and when a picture's width changes, update its `sizes` hint too
(`HERO_SIZES` in `app.js` and `infra/build-pages.mjs`, `ORDER_PICTURE_SIZES` in `app.js`).

Referral landing (round 3). A visitor from `/r/<CODE>` or `?ref=FRESH5` is told about the gift
twice, and nowhere else: the black bar at the top says "Asha sent you a free first delivery."
(`.announce-gift`, written by `showReferral` in `app.js`; on phones it replaces the date, on wider
screens it sits before it), and `#ref-note` says it again right above the Buy now bar. `#ref-note`
and `#form-msg` live in one row, `#order-msgs`, between the reminder tick and the pay bar; the
script gives `.order-details` the class `has-msg` while either shows so the grid makes room. The
fee on the page stays $5, because only the server knows at checkout whether the order is a first
one. A code that no longer exists shows nothing at all.

Ad landing (23 Nov 2026). A visitor from an ad lands on the ad's own promise: the homepage
heading changes by the link's `utm_campaign`, from the list `AD_LANDINGS` in the script right
after `#hero-title` in `index.html`. `surry-hills-test` reads "Free range eggs delivered to
Surry Hills"; `never-run-out` reads "Eggs at your door every Saturday"; `more-egg` reads "1 kg of
free range eggs for $12", and because that heading says the price, its `sub` takes the price out
of the line under it; `free-range` (the Page posts' link) reads "Free range eggs at your door". The words swap before the page paints, from the address or from `yolko_attr` in
`sessionStorage` on a later page of the same visit. Nothing else changes, and nobody else sees
it. A suburb on the list must be one we deliver to; a heading keeps to three lines on a phone
(`npm run test:ad-landing`, then photograph every screen size). Since 27 Nov each entry may also
carry `bundle` (the pack the order form starts on; free range packs only since 30 Nov) and `place`
(the example suburb and postcode in the address boxes, Surry Hills 2010 for these Surry Hills
ads). The script puts them on `<html>` as `data-ad-bundle`, `data-ad-suburb` and
`data-ad-postcode`, and `app.js` reads them; a `b=` in the link still wins. Everyone else starts
on 2 free range packs with Strathfield 2135 as before.

The shop's own visits (23 Nov 2026). The owner's devices are not visitors and are never logged.
Three things keep them out, and all three must stay: (1) `track.js` sends nothing from a browser
that has signed in to the Admin (`yolko_admin_key`, or the mark `yolko_own` the Admin and the
tracker leave behind, which outlives signing out); (2) the Worker drops a page view or report
whose address or visitor id is on the list in KV under `visits:own` (`{ ips, ids }`, see
`infra/visit-engagement.mjs`), before anything is written; (3) `/api/visits` leaves such rows out
of the Admin list and its counts. The list holds a home address on the internet and device ids:
it lives in KV only, never in this repo, a commit message or a PR. The checkout still gets its
visitor id on an own device.

Our own checks are not visitors either (23 Nov 2026). A page view from Anthropic's network (where
Claude's checks of the live site run, mostly in a headless browser) or one that names itself
`mr-yolko-check` is dropped by the Worker and left out of `/api/visits` (`isOwnAutomation` in
`infra/visit-engagement.mjs`). So a check from the cloud can no longer put a row in the log:
prove the log with the tests here, and by reading a real visitor's row after a deploy.

### Look (redesign, 31 Oct 2026; Figma file "YOLKO Website 2026")
Bold modern shop, replacing the earlier "Quiet local shop" look. One font (Plus Jakarta Sans):
big ExtraBold headings (hero up to 80px, tight letter spacing), sentence case, no trailing full
stop. Colours are tokens in `:root` of `styles-modern.css`: cream page `#faf7f0`, white cards,
ink `#14120e`, muted `#6b675e`, yolk `#ffd32a`, green `#1f7a4d` only for the stock dot. Yolk
yellow is for the logo's yolk, Order / Buy buttons (`.btn-solid`), price highlights, the timeline
dots and the closing band; no orange. Rounded cards and pill buttons, a black announcement bar
with the next Saturday date, and a black footer. Plain, short copy with no jargon. Never change,
swap or re-crop the site images unless Kanna asks for that picture by name. The homepage's first
screen is "the farm": moving art on the page itself, not a photo (see "Home page first screen"
below; beside its yolk hill the Order now button is the ink one, `.btn-ink`). Every other page's
hero keeps its photo; a page without its own picture shows the free range photo with its yolk
price tag. The order section shows `assets/brand/order-picture-*`
(Kanna asked for a new picture there on 13 Nov 2026 and turned down 3D drawings, photo edits,
made-up photos, logo artwork and illustrations): a real public-domain (CC0) photograph of a fried
egg on toast, with the YOLKO logo only as a small cream tag in the corner. It is not a photo of
YOLKO's own eggs, so never caption it as one, and never swap in a drawn or computer-made picture. It
has no price in it, so it does not swap with the tray price the way the hero does
(`orderBrandPicture` in `app.js`).

### Home page first screen: "the farm" (1 Dec 2026)
Kanna did not like the photo on the front page ("be more creative and amazing think diff"), then
asked for something other than a picture in a box: "Instead of image like carve an art on that
page not a photo but an art on the page itself", and then: "If the hens are animated and egg farm
as well then eggs on screen would be nice to watch". Two tries were turned down before this one:
pieces drawn in code ("So ugly not at all creative no taste"), and old wood engravings moved as
cut-outs ("So ugly animation and design ... no taste and creativity very weak design"). Do not go
back to either. The price mark the first try carried was turned down for good: "I dont likee the
price tag on that art never do that".

What it is, on the homepage only (`.hero.hero-farm`). The words keep the left. A flat yolk hill
with an ink edge climbs from the bottom left corner to the right, and the page's ink ground line
runs the full width under it. On the skyline: a rooster on a fence post, a windmill whose wheel
turns, a red barn. Three hens (two on a phone) in red sneakers stroll the hill on drawn legs,
peck and doze, and squat to lay: a brown hen a brown egg, the white hen a white one. Each egg hops out, rolls down and lines up along the ground line
from the heading's left edge; at 18 eggs, one pack, the rooster crows, the row hops in a wave,
rolls away, and it starts again. The three facts sit on their own strip under the ground line.
The drawings are in the Egg Crew's hand (bold even ink outline, flat colour, one darker tone).

Rules:
- Never a price tag, sticker or any price mark on the art. No words in the art at all. The price
  lives in the line under the heading (shop rule 11 checks this).
- The art is decoration (`aria-hidden`, empty `alt`). The hens, rooster and farm are drawings
  (`assets/farm/SOURCES.txt`): never call them YOLKO's hens or YOLKO's farm, in a caption, alt
  text or copy.
- Flat drawings in that one hand only. No hand-coded shapes standing in for drawings, no fake 3D
  (soft shadows, gloss, gradients), no engravings or collage, no photo or picture box here.
- This screen is the one place on the shop with motion that runs unasked, because Kanna asked
  for it. It is not a licence for moving decoration anywhere else.
- Share previews (`og:image`, `twitter:image`) and the JSON-LD images stay the free range photo.

How it holds together:
- `index.html` holds one empty box, `<div class="farm" data-farm aria-hidden="true">`, first
  inside `.hero-copy`, so the words always paint in front of it. `farm.js` (no library) waits for
  every drawing to load, then builds and moves the scene; with no script the first screen is just
  the words on cream. The heading and its two small scripts stay together, as the ad landing test
  needs.
- `farm.js` measures the heading, the line under it and the buttons, then fits the hill, the
  hens' size and where they may walk around them (`measure()`), so every ad heading works. In a
  short window the hill starts further right to stay clear of the buttons. It fits itself again
  when the window really changes, without its opening (see "The opening plays once" below).
- A hen is a body picture (one per pose, legs cut off) on two drawn "rubber hose" legs that end
  in sneaker pictures. The numbers in `M` and `SHOE` at the top of `farm.js` are each drawing's
  size, where its legs join and the leg gap; they belong to the pictures, so change both together.
- Her legs must look right in any single frame, because people screenshot it (Kanna, 1 Dec 2026,
  from a phone: "The chickens legs look wierd are they properly aligned??"; a hen that stopped
  used to stay frozen in mid stride, legs crossed, one sneaker on the other). Standing still she
  is as drawn: two legs under her hips, sneakers flat and side by side. Walking,
  the front foot steps out and the back foot follows on paths wider than the hips (`PATH`, the
  same for every hen), so the legs never cross and a sneaker never lands on the other. A walk
  starts and stops at a rest moment (`h.rest`), one foot flat under its hip, and the walk eases in
  and out over `SETTLE`. After touching any of it, look at close-ups of each hen, standing and
  frame by frame through a walk and a stop, at phone size (the project files' `legs.mjs`).
- Her legs keep step with her and with each other in every movement (Kanna, 1 Dec 2026: "Can u
  check the sync of white chickens legs please all the movements and how they working etc").
  Measuring every movement found three faults, fixed in build 293, and each has a number to hold:
  - Pecking, one leg went short and bowed while the other stretched straight, on every bob,
    because each leg hung from its own hip and the body tips. Both legs now hang from one level,
    the middle of her two hips (`level` in `draw`), so with both sneakers on the ground they are
    the same length and the same shape at every moment. `leg-sync.mjs` must print 0.
  - At the end of a walk she marked time on the spot until the next rest moment, and the planted
    sneaker slid back under her. She now keeps walking the way she set off and stops on a rest
    moment near the spot; `stride()` picks which rest moment to set off from so she ends as near
    it as she can, and she never steps past the edge of the hill (`pastEdge`). That can be a few
    pixels short of or past the spot, so a place to stop is judged where she will really end up
    (`landing`), not where she aimed.
  - On a short walk with a big change of depth she slid down the hill with a sneaker planted. A
    walk now climbs gently (`CLIMB`, `reach`), and a planted sneaker stays on the spot of ground
    where it came down (`grip` in `draw`). `slide.mjs` must show well under a pixel.
- A leg never comes away from the body (Kanna, 1 Dec 2026, of a pecking hen: "Bent is ok but there
  is a disconnect do u see that??"; the legs used to hang from one level line that stayed put
  while the body tipped, so a leg's round top floated under her). Both legs join the drawing under
  her, follow the body as it tips, squashes and leans (`spot` in `draw`), and start `TUCK` further
  back along the leg's own line, hidden behind the body (a start straight above the join put a
  knuckle there whenever the leg bent). Her feet stay where they stand when the pose changes.
- Her two legs match in every pose (Kanna, 1 Dec 2026, of the squat: "whats happening here looks
  wierd fix this bending is ok but has to aligned properly"; one leg started in a black lump and
  the two were different shapes). In every drawing the legs join the same distance either side of
  `ax` and at one level (`hy` in `M`), so in any pose she holds they are the same shape, side by
  side. The bend is liked: keep it. A short leg bends less (`BOW`) and the squat is not as deep
  as it was (`SQUAT`), so the squat's legs still read as legs. The white hen's drawings used to
  have a small square notch where her tail-side leg went in, so that leg's top looked different
  from the other (Kanna, 1 Dec 2026: "Also fix this white chick bending too"); the notch is
  closed in the drawings now (`sleeve.py`), and both her legs tuck in behind the same line.
- Fix a fault in a drawing in the drawing, never with a shape drawn in code. That lump was a
  hidden ink stroke filling a notch the squat drawing had where a thick thigh was cut out. The
  ten body drawings are now tidied at the source: the notch is redrawn as her underside, and the
  slabs of old leg ink that hung under each outline are trimmed off. The project files hold the
  tools (`retouch.py`, `stubs.py`, `sleeve.py`, and `wenlay.py` for the white hen's squat),
  `measure.py`, which prints `ax`, `ay` and `hy` for `M` from the drawings, and `reexport.py`,
  which writes the pictures. A new or changed pose: tidy it, measure it, bump `V` in `farm.js`, then look
  at a close-up of every moment of it (`poses.mjs`, `legzoom.py`, `act-film.mjs`).
- People zoom right in (Kanna, 1 Dec 2026, on an iPad, of the rooster: "What is that small line on
  top of its head"). His standing drawing had a stray ink stroke sticking up from his comb and a
  see-through speck in the ink on his chest, both left by the tracing. They are gone from the
  drawing (`tick.py` in the project files cuts a spike off an outline and covers a pin-hole with
  the drawing's own ink). Look at a new drawing enlarged, edge by edge, before it goes on the page.
- A hen keeps `EDGE` of her size from the side of the screen, so her tail stays on it when she
  leans back to cluck.
- Each hen lays her own colour (Kanna, 1 Dec 2026: "Why would white chicken given brown egg",
  then, when she laid nothing: "is it giving white eggs or not it supposed to be right fix it
  too"). A brown hen lays a brown egg and the white hen a white one (`EGG`, and `by` on each
  egg). `egg-white.webp` is the same egg drawing in the white hen's own white and grey. The white
  hen lays half as often as a brown one, so the row stays mostly brown, like the eggs the shop
  sells (`think()`; `S.layers` counts her as half a hen, so a row fills in the same time). A hen
  must never lay an egg of the other colour.
- Nothing stands on anything else (Kanna, 1 Dec 2026: "Check for any design issues before u put
  it live"). A hen picks a place to stop that is clear of the rooster and of the other
  hens: where a standing hen stands, and only where a walking hen is going (`clearSpot`,
  `onHerWay`, `apart`, `onRooster`; counting a walking hen's spot too left a phone's narrow hill
  with no clear place, and a hen stopped half behind the other); she turns away from the screen
  edge or a close neighbour before she pecks (`inTheWay`); the hop the row does at 18 eggs stays
  under the buttons (`g.hop`); in a short window, where the row sits beside the buttons, it rolls
  away to the right, never across them (`g.out`). A wide screen always has all three hens (Kanna, 1 Dec 2026, from
  an iPad: "Why do i only see 2 chickens laying eggs what happend to the other one"; on a
  tablet's taller screen the hens were drawn so big that the hill had room for two side by
  side, and the third was left out). A hen is at most `ROOM` of the width beside the words, so
  the hill has room for three; the old net stays for a hill that still cannot hold two side by
  side, which gets two hens. Hens walking past each other is fine.
- No hen stands on another's head. A hen that stops right above another keeps clear air between
  her sneakers and the head of the hen below (`apart`, `TALL`: 1.3 of the lower hen as drawn,
  feet to feet, which leaves about a third of a hen of air). The old rule cleared them at 0.9 of
  a hen, which is exactly where the upper hen's sneakers sit on the lower one's comb. A shallow
  hill never showed it, because hens there can only clear each other side by side; on a tablet
  held upright, where the hill is deep, a hen stood on another's head for about ten seconds in
  every three minutes, and on a phone about four. The long watch missed it, because it only
  looked for hens covering each other; it now also reports "hen 1 STANDS on hen 0's head" and the
  least clear air between two hens lined up one above the other.
- The cloud has clear sky round it (Kanna, 1 Dec 2026, from an iPad: "Is cloud being there
  correct"). It used to hang from the top of the scene just above the windmill: 40 px over the
  wheel on a tablet, touching it on a big desktop, and on a tablet held upright it floated under
  the menu, 340 px above the farm. Now it floats in the open sky between the windmill and the
  barn, level with the farm's skyline, `CLOUD` (0.65) of a hen wide: beside the wheel, clear of
  the barn's roof as drawn, and the taller the sky the higher above the skyline it sits (up to
  0.9 of its own height). `cloudair.mjs` and `cloudair.py` in the project files measure the least
  gap, ink to ink, between the cloud anywhere in its drift and everything else: at least half the
  cloud's height at every size (44 px at worst, at 1440 by 900). A phone has no cloud.
- The opening plays once in a page's life (Kanna, 1 Dec 2026: "When ever i scroll down and up
  the animation of coming up all the elements getting triggered of that art can u fix it to load
  only once per page load"). On a tablet the browser's bars slide away as you scroll and back as
  you return. Each slide changed the height the page can see, the first screen followed it
  (`--vvh`, `--frame-h`), and `farm.js` built the scene again from its opening, hens and eggs
  back at the start. Two things hold it now, and both must stay:
  - The first screen keeps one size. Inside `.hero-farm` the stylesheet sets `--vvh: 1svh` and
    `--frame-h: 100svh`, the height with the bars showing, so sliding bars change nothing there,
    and neither does a pinch to zoom (which used to shrink the heading and cut the art short on a
    tablet). Never size anything in this hero from the height you can see.
  - `farm.js` fits the scene again only when the picture's box or the words in it really moved
    (`fitKey`: a turned tablet, a dragged window). Built again after the opening has played
    (`OPENED`), it is quiet: no `is-in`, and the clock, the eggs in the row, the wheel and the
    cloud carry on. Each hen keeps her place on the hill; one who was on her way walks on, and
    one left too close to another moves to a clear spot at once. A full row that was on its way
    out is simply gone. Built again before the opening has played, it opens afresh.
  `npm run test:farm-once` holds all of it in a real browser (a tablet and a phone, the bars
  sliding, a pinch, the screen turned, a full row).
- Reduced motion gives a still scene with six eggs in the row. The loop pauses while the tab is
  hidden or the first screen is off screen.
- Phones and upright tablets (to 900px): the farm fills the first screen behind the words, the
  two buttons sit side by side on the hill, the egg row runs along the bottom under them, and the
  facts follow below the fold. From 600px a third hen joins.
- The pictures are `assets/farm/*.webp` (about 430 KB in all, loaded after the words). The
  source drawings and the scripts that cut them up are in the project files, not the repo.

Measure after touching it: from 320 by 568 up to 430 by 932 the egg row is on the first screen
and the button words fit; then look at 600 to 820 wide upright, 900 by 700, 1024 by 768, 1024 by
1366, 1100 by 600, 1440 by 900, 1920 by 1080 and 2560 by 1440, each of the four ad headings, and
once with reduced motion and once with scripts off. Let it run to 18 eggs once. Then watch it
move: a still cannot show a hen standing on another. The project files' `farm-film.mjs` has a
long watch (`WATCH=1`) that steps three minutes at a size, measures every hen, the rooster, the
eggs and the words four times a second, and reports anything standing on anything else. With
`REFIT="20:1024x1366,40:1366x892"` it changes the window at those seconds and keeps watching.

### Order section: "Big yolk" (13 Nov 2026)
Kanna called the old order card "old style and cluttered", picked this from three drawn
directions and then trimmed it by hand, so keep it this spare. A yolk poster (`.order-stage`)
holds the photo, the heading, one short line, one switch (`.picker`: 1 tray, 2 trays, Full box),
the price of what is picked in giant type (`#pick-price`, with `#pick-eggs` and `#pick-each`
beside it) and a foot row with the stock note and "$5 delivery". Under it, on the cream page:
Deliver to (the Saturday's date sits beside the heading), Your details, the Thursday reminder,
then the stepper beside a Buy now button that carries the total, and one line, "Secure payment
by Stripe". Kanna's notes, all 13 Nov:
- One short line under the heading, never a paragraph.
- Nothing under Buy now but the Stripe line: no price breakdown, no friend's link line, no
  receipt line. Messages still go in `#form-msg` and `#ref-note`, above the pay bar. No toasts.
- Example text in a box must not put an x next to digits ("04xx"): the font turns it into a
  small times sign. Use a real-looking example ("0412 345 678").
- The reminder is a white row with a switch (the checkbox draws itself as one), not a bare tick box.
- No tick list, no "Delivery day" box, no "Quantity" label, and no card inside a card.

How it holds together: names sit inside the boxes (`.field label` is placed over its input),
so `flagInvalid` still finds `.field`. Sizes inside the poster follow its own width (`cqw`), so
the words never grow taller than the square photo, which is never cropped. Under 700px the
photo sits on top; from 700px it sits beside the words in a yolk frame; from 1000px it runs to
the poster's edge, but only while the three tray sizes are the whole choice. When other trays or
dozens are on sale (`#tray-kinds`, `#dozen-pickers`) the words get taller, so the photo keeps its
frame. `refreshSubmitPrice()` in `app.js` sets the big price and the button's total, and
`placeThumbs()` slides the switch's ink pill; with no script the chosen option paints itself.
Each option keeps its eggs and price in hidden text (`.bo-eggs`, `.bo-price`) for screen readers
and for `setTrayVariety`.

Messages in the form (polish round 2, 15 Nov 2026, build 252). The form is `novalidate`: the
browser's own bubble never shows. Pressing Buy now checks the boxes top to bottom the way the form
reads; every box that needs fixing turns red at once and says what it needs on a `.field-error`
line right under it (`markInvalid`), and the first one is brought to the middle of the screen.
Suburb and postcode sit side by side, so they share the line under the address
(`#delivery-zone-hint`, `setZoneHint`), which is also where the delivery check speaks: "We deliver
to Strathfield", "We don't deliver to Penrith yet", or "We can't find that suburb" with the
WhatsApp and email links. That line never shows a distance and nothing a shopper can see names
Sydney Markets, including the errors `delivery-zones.mjs` sends back. `#form-msg`, above the pay
bar, is only for things no box can fix: the shop could not open payment, no connection, a variety
sold out, or the note that a reorder link filled the form. Never print the Worker's raw `error`
there; `startBuyNow` picks the words from its `code` (only the stock sentences from
`catalogue.mjs` are shown as sent). An address the shop turns away is said once, on the address
line, with the suburb and postcode boxes red. Buy now keeps what was typed in `sessionStorage`
(`yolko_form_draft`, this tab, one hour, dropped once paid), so stepping back from Stripe's page
does not empty the form. After paying, the sheet names the Saturday and the order
(`order: { when, item }` from `/api/confirm-payment`) before it asks to share the link. A long
stock note ("Sold out this week. Check back Wednesday.") wraps beside the fee, never under it.

### Brand and logo (12 Nov 2026)
The logo is the Brush egg: one brush stroke that draws an egg, a yellow yolk inside, and YOLKO in
Plus Jakarta Sans ExtraBold. Kanna picked it on 11 Nov 2026 and asked for it everywhere on 12 Nov.
Masters are in `assets/brand/` (`yolko-logo.svg`, `yolko-logo-white.svg`, `yolko-egg.svg`); the
paths every page uses live in `infra/brand.mjs` (a light copy, about 2 KB a logo). `build-pages.mjs`
writes the header logo, the footer logo (white, reusing the header's shapes) and the icon links
into every page, including `index.html`, between `brand`, `brand-foot` and `icons` markers (the
three plain pages get the whole header and footer from the build instead). The header logo draws itself once per visit ("Yolk pen", `LOGO_MOTION`): the
yolk paints the egg, glides to the centre and the name slides out. It never runs with reduced
motion, and the whole logo is in the HTML, so it shows without script. Icons: `favicon.ico`,
`assets/favicon.svg` (white egg on a black tile, stroke thickened for tab size),
`assets/brand/apple-touch-icon.png`, `icon-192` and `icon-512`, `site.webmanifest`, and
`assets/yolko-app-icon-1024.png` (the JSON-LD logo). The brush stroke (`.brush`, white on the
yellow closing panel) goes under one word a page. Customer emails (`emailFrame` in the Worker)
use PNGs in `assets/brand/email/` because mail apps do not draw SVG; a changed picture needs a
new file name. Gmail never loads a web font (it shows the phone's own font), so each email's
heading is a picture too: `infra/email-titles.mjs` lists the three headings and
`node infra/build-email-titles.mjs` draws them in Plus Jakarta Sans ExtraBold on a white plate
(`npm run test:email-titles`). A heading that is not in that list goes out as text. The words
under the heading use `EMAIL_FONT`: the brand font first (Apple Mail loads it), then `ui-rounded`,
Apple's rounded font, for Gmail on iPhone, iPad and Mac (Kanna picked Rounded from four drawn
options on 12 Nov 2026), then each device's own font. Only fonts a device already has can show
in Gmail, so a font change means a new name in that list, not a new font file. New words
need a new entry, a new file name and a merge before the Worker names the file, because the site
serves files from the pinned commit. The admin shows the logo in one colour (it stays black, white and greys); its
printed box cards follow the brand guide's delivery card, with the egg logo in the QR code. Rules: ink logo with a yellow yolk on white or cream, white with the same yolk
on black, all black on yellow; never stretch, tilt or recolour it; never under 24px tall. The
site photos stay as they are (see Look above for the one order-section picture Kanna changed).

QR codes (`infra/brand-qr.mjs`, used for the box cards): soft squares, rounded corner eyes and
the egg logo in the middle, at error level H. Scanning comes first. The egg is 25% of the code's
width and hides about 6.5% of it; whole squares make way for it. That size was picked by reading
rendered codes back with a scanner library at 600 to 100 pixels, blurred, turned, tilted, in low
contrast and with extra dirt: it reads wherever the old yolk-dot code read. `npm run
test:brand-qr` fails if the egg hides more than 8%. Do not colour the eyes or the squares yellow
(scanners need the contrast), and keep the 4-module white edge. `brand.mjs` and `brand-qr.mjs`
are not in the deploy workflow's path list: bump `X-Yolko-Build` in the Worker when you change
them so the change deploys.

Stripe's pay page is branded per checkout (`STRIPE_LOOK` in the Worker, sent as
`branding_settings`): cream background, yolk button, rounded corners, the logo from
`assets/brand/pay/logo-1.png` and the icon from `assets/brand/icon-512.png`. Stripe reads those
pictures by their public address, so they must be live before the Worker names them, and a
changed picture needs a new file name. If Stripe refuses the look, the checkout is made again
without it: the look must never stop a payment. The receipt page uses the Stripe account's own
branding (`STRIPE_ACCOUNT_LOOK`: brand colour cream, accent yolk), set by hand in the Stripe
dashboard on 12 Nov 2026; the Worker also tries to set the same. Stripe paints the page in the
brand colour, so never make it ink: the ink logo vanishes on it (Kanna rejected that on sight).

### Viewport fit (non-obvious)
`index.html` measures `visualViewport` (Chrome / Safari / iOS browser chrome) into
`--vvh` / `--app-height` before paint. Hero/showcase CSS uses `--frame-h` from that,
not raw `svh`/`dvh` alone. Chalk-tray heroes are **1:1**. keep `aspect-ratio: 1 / 1`
on `.showcase-card` (do not revert to `3/4`). After Worker deploys, bump
`X-Yolko-Build` and keep `CHALK_ASSETS_SHA` so the hero does not 404 black.

### Order cutoff (Kanna, 3 Nov 2026)
Orders close Thursday night, Sydney time. An order placed Sunday to Thursday is for that week's
Saturday run (6am to 12pm); from Friday it goes to the Saturday after. `deliverySaturday()` in the
Worker sets every order's `pickupDate` (the client's date is ignored), `nextPickupDate("Saturday")`
in `app.js` shows the same date on the form, and the announcement bar script in
`infra/build-pages.mjs` (`NEXT_RUN_SCRIPT`) uses the same rule. An unpaid order reopened at
`/api/checkout` after the cutoff moves to the next Saturday. All copy says "Order by Thursday night".

### Ordering flow works fully client-side (non-obvious)
`app.js` sets `API_BASE` to `https://getyolko.com` whenever the site is **not** served from a
`getyolko.com` host (i.e. always in local dev). The `/api/*` calls (`settings`, `orders`,
`checkout`) therefore hit production and fail silently in local dev. The booking flow
(fill form → **Reserve** → confirmation receipt with WhatsApp link) degrades gracefully and
works end-to-end locally **without** any backend. Use the "Reserve" button (not "Buy now") to
demonstrate the flow without needing Stripe.

### Optional backend (not needed to run/demo the site)
`infra/cloudflare-worker.mjs` is a Cloudflare Worker (config in `wrangler.toml`) providing
`/api/*` and an `/admin` dashboard. Run with `npx wrangler dev` (defaults to port 8787). It
needs a KV namespace bound as `DATA` (wrangler dev provides a local simulation) plus
`ADMIN_KEY` and `STRIPE_KEY` secrets; Stripe endpoints return 503 when `STRIPE_KEY` is unset.
`wrangler` is intentionally not a declared dependency. invoke via `npx`.

Order payments and emails: `POST /api/stripe-webhook` (Stripe events `checkout.session.completed`,
`checkout.session.async_payment_succeeded` and `charge.refunded`) marks orders paid and sends the confirmation
email through Zoho ZeptoMail. Secrets: `STRIPE_WEBHOOK_SECRET`, `ZEPTOMAIL_TOKEN`,
`ORDER_EMAIL_FROM`; optional `ORDER_NOTIFY_EMAIL` (shop copy) and `ZEPTOMAIL_API_URL`
(defaults to Zoho CPaaS `https://cpaas.zoho.com/v1.1/email`; same API as ZeptoMail). Without them the webhook
returns 503 and emails are skipped; `/api/confirm-payment` still marks orders paid and also
sends the email if the webhook has not. Admins can resend with `POST /api/admin/order-email {id}`.
Refunds email the customer once per refund (`email:refund:<refundId>` marker). The admin Refund
button sends for refunds it creates (tagged `metadata.orderId`); the webhook's `charge.refunded`
event (also on the live endpoint) records and emails refunds made in the Stripe dashboard after
`REFUND_EMAIL_LAUNCH`. A failed admin refund email is retried by the cron (it lists the
`email:refund:try:<refundId>` keys); a failed dashboard one
answers 502 so Stripe redelivers. For `WEBHOOK_GRACE_SEC` after a dashboard full refund,
`/api/refund` and `/api/order-status` leave the order to the webhook, so a stale KV copy never
returns stock twice. The confirmation and refund emails share `emailFrame()`.
The admin Emails page uses `GET /api/admin/emails`, `GET /api/admin/email-preview?id=` and
`POST /api/admin/test-email {to, kind?}` (`kind: "refund"` sends the refund sample). A sample's
subject carries the Sydney send time (`[Test 9:31pm] ...`, `testSubject`), so each one opens as its
own conversation: with a bare `[Test]`, Gmail put a second sample under the first and folded its
body away as a repeat. All shop email is orders@getyolko.com on Zoho (order emails
reply to it too); getyolkonow@gmail.com is only for Google sign-ins, never for mail.

An order row is written when the customer opens Stripe Checkout, so a row with status `new`, a
`sessionId` and no payment is not an order yet. The admin keeps these out of Upcoming, Waiting, the
widgets, the nav count, alerts, the delivery run and Customers, and lists them under Not paid for a
week ("Checkout open" for the first 24 hours, then "Didn't pay"). `markOrderPaid` writes
`orders:lastpaid`, which `GET /api/admin/orders-head` returns, so a checkout paid later still rings.

Zoho Mail (the admin Inbox, Sent, reply and compose) is an OAuth connection, not a pasted token.
Secrets `ZOHO_CLIENT_ID` and `ZOHO_CLIENT_SECRET` come from a Server-based app in
api-console.zoho.com (redirect `https://getyolko.com/api/zoho/callback`, scopes
`ZohoMail.accounts.READ,ZohoMail.folders.READ,ZohoMail.messages.ALL`). "Connect Zoho Mail" in the
admin calls `POST /api/admin/zoho/connect`, and the callback stores the refresh token in KV
(`zoho:mail:auth`) sealed with AES-GCM under a key derived from the client secret.
`POST /api/admin/zoho/disconnect` removes it. Mailbox endpoints: `GET /api/admin/mail?folder=inbox|sent`,
`GET /api/admin/mail/unread`, `GET /api/admin/mail/message?folderId=&messageId=&markRead=1`,
`GET /api/admin/mail/attachment`, `POST /api/admin/mail/flag {messageId, read}`,
`POST /api/admin/mail/send {to, subject, text, replyTo?, quote?}`. Optional `ZOHO_ACCOUNTS_URL` /
`ZOHO_MAIL_URL` override the Zoho hosts (used for local tests against a fake Zoho).
Sender name on mailbox emails (12 Nov 2026): the Thursday reminder and admin replies used to go out
as a bare `orders@getyolko.com`, so Gmail drew an "O" in its sender circle. `zohoMailSend` now sends
them as `YOLKO <orders@getyolko.com>`. Zoho's docs only promise a plain address in `fromAddress`,
so if Zoho answers the named form with an error the same email is sent again with the plain
address (`npm run test:mail-from`). Send every mailbox email through `zohoMailSend`, never straight
through `zohoMailFetch`. The picture in Gmail's sender circle is not ours to set from code: it
comes from a Google account made for the address, or from a paid logo certificate (BIMI).
Pictures and attachments in the mailbox (Nov 2026): Zoho's message HTML points inline pictures at
its own web app (`/mail/ImageDisplay?...&cid=`), which 404s on getyolko.com. `/api/admin/mail/message`
rewrites every picture (`<img src/srcset>`, `background=`, `url()` in styles) to the site:
`/api/admin/mail/inline` (from the Zoho API by Content-ID, then by attachment id) and
`/api/admin/mail/image` (a proxy for web pictures: no cookies or Referer, edge cached a day). Each
attachment comes with signed `url` / `download` links to `/api/admin/mail/file`: pictures, PDFs, text and
media open in the browser, anything else downloads with its real name. `<img>` can't send the Bearer
key, so these links carry an HMAC under a key derived from `ADMIN_KEY` (mailbox files expire after
about a week). Files are served with `nosniff` and, for pictures and text, a sandbox CSP, so nothing
runs as a page on getyolko.com. The admin shows attachments at the end of the message like Mail
(pictures as tiles that open in the lightbox, files as chips), tries a web picture straight from its
host if the proxy can't get it, and hides a picture that still won't load unless it has alt text.
Speed: every Zoho call crosses the Pacific, so a message's Zoho answers, its inline pictures and its
attachments (up to 25 MB) are kept in the Cloudflare Cache API for 30 days under signed keys
(messages don't change), and opening one again takes about 10 ms. Inline pictures up to 400 KB (2 MB
a message) come inside the message as `data:` URLs, so they show with the text; the message waits at
most 2 s for them, then sends links. The admin starts loading a message when the mouse rests on its
row or a finger presses it, reads the newest six ahead when the Inbox opens, and preloads web
pictures and photo tiles; marking read happens separately so the read-ahead doesn't mark anything.
Delivery status (delivered, opened, clicked, bounced, spam) comes from the Zoho CPaaS webhook
`POST /api/zoho/email-events` (set in CPaaS > Agents > agent_1 > Webhooks). Zoho webhooks carry no
credentials, so there is no token: an event only counts when its request id matches an
`email:req:<requestId>` key written when the Worker sent that email.

Thursday reorder reminders: the order form's "Email me a reminder each Thursday" box sends
`remind: true`; the order carries `remindOptIn`, and `markOrderPaid` signs the Stripe email up
(`remind:sub:<sha256(email) prefix>`, list in `remind:index`, link token in `remind:tok:<token>`).
The cron sends on Thursday (the last day to order) from 10am to 8pm Sydney time, 4 per tick, and the
email says orders close tonight. Its look (Kanna, 12 Nov 2026, who called the old one-sentence
opening ugly and picked this from three drawn options): a short hello, then one quiet list
with a row each for Delivery, Order by, Your order and Total, and a full-width Order again
button. The hello says "want the same again?" only when the list shows their last order, not
the one tray offered when that is sold out. Under every customer email: the site and the shop's
address as links, nothing else (Kanna did not like a "Saturday morning eggs" line there), and on
the reminder one line on why they got it with "Stop reminders". The order and refund emails are the
customer's receipt, so under those two links they also carry one quiet line,
"YOLKO · ABN 62 944 969 621" (`receipt: true` in `emailFrame`, `SHOP_ABN` in the Worker): YOLKO has been a registered
business name on that ABN since 14 Nov 2026, and Kanna picked this placement from two drawn
options. The reminder does not carry it. The order and refund emails use the same list (`emailList` in the
Worker): one short line, then Delivery, Address, Your order and Total paid with a full-width
View receipt button, or Your order, Refunded to and Refund with the bank timing as a quiet line
under it. Keep list names short (the name column never wraps, so a long name squeezes the
answers). Show Kanna a picture before changing how an email looks. It goes through the Zoho Mail
mailbox (never the CPaaS order sender, which forbids marketing). It skips sold-out weeks, people
who already ordered for that Saturday, and everything while `remind:off` is set (admin Pause).
"Order again" links to `/#reorder=<token>`: `index.html` lifts the token out of the URL before the
visit log or Meta pixel can read it, and `app.js` fills the form from `GET /api/reorder?t=`.
Unsubscribe is `/api/reminders/stop?t=` (GET asks, POST stops, so mail scanners can't unsubscribe).

Prices are fixed. Free range 18 packs, the only eggs on the shop since 30 Nov 2026: $12 a pack, $22
two packs, $90 a full box of 9 packs. Cage trays, off the shop, keep $13 one tray, $25 two trays,
$72 full box (Kanna, Nov 2026). Admin > Stock &
prices saves exactly what is typed in each field. Nothing derives one tray price from another or from
"A box of 6 costs you" (that field only changes the profit lines), and the Worker has no special cases
that rewrite them. Shop, checkout, Stripe and emails all read `settings.prices` from KV.

Free delivery (referrals and same building, Kanna's choice Oct 2026): each customer's share link
is `/r/<CODE>` (6 characters, `ref:code:<CODE>` -> phone and first name, `ref:mine:<phone>` -> code),
made on the paid screen (`/api/confirm-payment` returns `share`) and in reminder emails. It lands on
`/?ref=CODE`; `app.js` keeps the code 60 days and sends `ref` with the order. At order time
`deliveryPerk()` sets `deliveryFee` 0 for: another paid order to the same building that Saturday
(`bldg:<pickupDate>:<hash of street number + street + postcode, unit stripped>`), a friend's code on
a first order, or an earned credit (`ref:cust:<phone>`). `noteReferralOrder` (on paid) counts the
order, uses a credit, and gives one credit to the friend and to everyone who paid for delivery to a
shared building. A cron backfill (`ref:backfill`) counts orders paid before this existed.
Shop-wide offer (Kanna, 10 Nov 2026): `HOUSE_REF_CODES` in the Worker (`FRESH5`) works like a
friend's code on a first order (perk `offer`, order gets `refHouse: true`) but has no KV record and
earns nobody a credit. Share it as `getyolko.com/?ref=FRESH5&utm_source=<where>` so each channel
shows up separately in the visit log; `/api/referral` answers `house: true` so the shop words the
note as an offer.
Box cards: Admin > Delivery run > "Print box cards" calls `POST /api/admin/ref-cards {ids}`, which
makes a share code for each customer still to deliver and returns a QR code as SVG (built in the
Worker with the `qrcode-generator` package) for `/r/<CODE>?m=card`. The admin prints four A6 cards
per A4 sheet with print CSS; the `?m=card` tag shows card scans as `utm_medium=card`.

### Weekly and fortnightly orders (15 Nov 2026)
Kanna asked for a way to subscribe and settled on "weekly and fortnightly". Same prices as any
order, never a discount: the pull is free delivery. Trays and packs repeat (1, 2 or a full box,
`isSubBundle` in the Worker, `canRepeat` in app.js), dozens do not. Until 2 Dec 2026 only the main
cage tray did; after the free range switch Kanna chose weekly for the free range 18 packs too.

Packs are kept for subscribers (since 2 Dec 2026). The free range stock is limited, so every
running repeat order whose next delivery is the Saturday the shop is selling (or the one being
charged) has its packs kept back: `keepForSubs` writes `sub:kept` ({ variety: packs }) whenever a
repeat order changes and every Friday-morning cron tick, `getSettings` reads it as
`settings.kept`, and the shop offers and checks only `sellableOf` (stock less kept, catalogue.mjs).
Stock itself only moves when an order is paid, as before. Nothing is kept while the admin has
paused everyone. Admin > Stock & prices says "2 kept for weekly" beside the price line; the public
`/api/settings` never shows `kept`. A repeat order on a size that is off the shop (no price, or
cage trays with `mainOff`) is not charged and the shop gets the alert email.

How it works. It is a saved card that the Worker's own cron charges, not a Stripe Billing
subscription (Stripe bills on a fixed UTC clock that cannot follow "Thursday night, Sydney time"
through daylight saving, a one-week skip is awkward there, and it adds a fee to every charge).
The first order is an ordinary Checkout with `customer_creation=always` and
`payment_intent_data[setup_future_usage]=off_session`; `markOrderPaid` then starts the repeat
order (`startSubscription`). After that, each week:
- Thursday, 10am to 8pm Sydney: a notice email through the Zoho mailbox (CPaaS only as a fallback)
  says the eggs come on Saturday and what will be charged, with one Skip button.
- Friday, midnight to noon (`SUB_CHARGE_END_HOUR`), once orders have closed: the card is charged
  with an off-session PaymentIntent and a normal paid order is written through `markOrderPaid`, so
  stock, the confirmation email, the delivery run, receipts and refunds work as for any order.
  Customer copy calls this "Thursday night".
The schedule is one date on the record, `nextRun` (an anchor Saturday). `subNext` rolls it forward
by 7 or 14 days, so a fortnightly order keeps its weeks through a pause. A skip just moves it on.
A declined card writes no order, emails the customer an Update card button, and is not retried
by the cron; a new card entered before Friday noon is charged at once. Two failures in a row pause
the order (`pauseWhy: "card"`) until the card is updated. A Stripe outage blames nobody: the same
charge is retried with the same idempotency key until noon, and the shop gets one alert email.
Repeat orders are charged even when the shop shows sold out: their packs were kept, so set stock
to every pack you will have, subscribers' included.

KV: `sub:<id>`, `sub:index`, `sub:tok:<token>` (a plain id string, the secret in the customer's
links), `sub:run:<id>:<saturday>` (the order id a charge uses, so a retry never makes a second
order), `sub:off` (pause for everyone), `sub:lastrun`, `sub:alert:<saturday>`, `sub:kept`.

The customer's page is `/subscription?t=<token>` (`subPage`, the shop's cream look, noindex):
skip, undo, pause, start again, change (size, how many, how often), new card, cancel. A GET only
ever asks; the change happens on a POST and answers with a 303, so mail scanners cannot skip or
cancel for anyone. Cancelling detaches the saved card. The Change screen offers one to five of a
size and takes up to ten (`SUB_QTY_MAX`, the shop page's own limit); a change starts with the next
delivery and charges nothing. A new address or a bigger order is by reply, and the shop then makes
the change in the admin (up to `SUB_QTY_SHOP_MAX`, 20).

The order section: under Your details, one three-way switch (`#often-picker`: Once, Weekly,
Fortnightly), each option with its delivery cost under it. Kanna's plan said one "Make it weekly"
switch; with fortnightly added it became one switch with three choices, still no pop-up. Picking
a repeat swaps the Thursday reminder row for a note with no box (`#repeat-note`, since build 258:
"$25 every Thursday night" in bold, then "From 26 Nov. Skip or cancel any time."; the script
writes the amount, so the page's own HTML holds no price there; the date is the
first Thursday the saved card is charged, `repeatChargeDate` in app.js, counted the way the Worker
does; today's payment is on the button). Kanna found the first version, a grey box that read
"$25 today, then every Thursday night", unclear. It also drops the $5 and makes the button say Subscribe. The
switch hides itself for other trays and dozens. Measure after touching it: the button must fit
"Subscribe $720" on a 320px phone (`.pay-bar.is-tight`) and no option may wrap. The paid sheet
adds one line on when the next one comes. `terms.html` and `privacy.html` say how the saved card is used.

Across the site (build 259; Kanna, 15 Nov 2026: "Use the new subscribe option on every screen u
can"). The weekly order is said once on each screen it fits, in few words, and nowhere twice:
- First screen of every page with a photo hero: the third hero fact is "Free on weekly orders"
  (`HERO_FACTS` in `infra/build-pages.mjs`, by hand in `index.html`). It took the place of "Pay
  by card". The middle fact reads "$5 delivery", so the two read as one thought. (The egg prices
  page has a price poster for a first screen and no hero facts; its Prices switch says it.)
- Homepage, after "How Saturday delivery works": the weekly panel (`.weekly-run`, by hand in
  `index.html`; Kanna picked it on 2 Dec 2026, build 299, in place of the old `.weekly-band`).
  Words and a button on the left, four Saturdays of one order on the right (paid, due, skipped,
  due; `app.js` `fillWeeklyRun` writes the real dates from `data-run-week`, weeks from the next
  Saturday). It leads with 2 packs, fortnightly (Kanna's plan, 2 Dec 2026: "Make '2 packs,
  fortnightly' your main subscription"): "Eggs every second Saturday", Saturdays 0, 2, 4 and 6
  weeks on, and an "Order fortnightly" button (`/?repeat=2#order`, `data-repeat="2"`).
- Delivery, suburb and Prices pages: the order form's own switch (Once, Weekly, Fortnightly,
  each with its delivery cost) sits in the head of the Prices section (`priceCards`,
  `.price-head`, `.price-often` in the generator). It says what delivery costs, so the line
  under the heading does not. Picking Weekly or Fortnightly turns each card's "Order" into
  "Subscribe" and sends it to `/?b=<pack>&repeat=<1|2>#order` (`PRICE_OFTEN_SCRIPT`, an inline
  script: these pages do not load `app.js`, so the picked option paints itself and there is no
  sliding pill). The Bulk eggs page has its own wholesale card instead (round 5).
- Build 259 had one wide white card here and on the homepage ("Weekly or fortnightly ... Free
  delivery ... Order weekly"). Kanna, 15 Nov 2026: "it is a weak design u created fix that".
  Build 262 replaced it with the band and the switch. Do not bring back a pale strip with
  small words: a weekly element is either the real control or a block with one big figure.
- Every "Order weekly" link is `/?repeat=1#order` (the homepage panel's "Order fortnightly" is
  `/?repeat=2#order`). On the homepage the same links carry `data-repeat`, and `app.js` picks
  that option and scrolls to the form without a reload.
  `app.js` declares `DAY_INDEX` and `MONTHS` above `preselectRepeat` on purpose: arriving with
  `?repeat=` writes the repeat note's date while the file is still loading (builds 258 to 261
  threw a ReferenceError there; the form still ended up right).
- Step one of "How Saturday delivery works" says "once or every week"; the footer's Shop list
  has "Weekly orders".
- Suburb pages never ask anyone to message for a "standing order": they say to pick Weekly.
Not touched on purpose: the black bar, the yellow band at the foot of a page, the phone order
bar and the paid sheet (each already has one job).

In emails (build 261): a "Make it weekly" block (`emailWeeklyOffer`, the look of "Free delivery for a
neighbour") on the order email of a one-off order and on the Thursday reminder. Only people who
buy one order at a time get it: never a repeat order's own email, and never someone who already
has a repeat order (`repeatOrderPeople`). The order email's link is `/?repeat=1#order`; the
reminder's is its own reorder link with `repeat=1`, so the form opens filled in with Weekly
picked and the line above the button says "tap Subscribe".

People with a repeat order that is not cancelled (active or paused) are left out of the ordinary
Thursday "order again" reminder (`repeatOrderPeople`); it comes back after a cancel if they had
opted in.

Admin > Subscribers (`#subscribers`, `renderSubs`): three tiles (Active, the coming Saturday,
Worth a week), then one card a person in the Customers style, the ones needing attention first.
Manage opens a sheet with Skip (or Undo the skip), Pause or Resume, Change (`sbChange`: size, how
many, how often, with what it comes to; the toast offers Undo) and Cancel order (the only action
that asks first, because the card is let go). Pause all stops every charge. The nav badge
counts failed cards. The delivery run shows repeat orders that are not charged yet as one line
under "In the car"; once charged they are ordinary stops. Routes: `GET /api/admin/subscriptions`,
`POST /api/admin/subscriptions` (`{ on }` or `{ id, action, for? }`; `action: "change"` also
takes `bundle`, `quantity` and `every`, and a field left out stays as it was), and
`POST /api/admin/subscriptions/check`, which asks Stripe (without charging anything: it opens a
card-saving checkout and expires it, then sends an empty charge request that must be refused for
its missing amount) whether the key may do both. Run it once after a deploy that touches payments.

`npm run test:subscriptions` runs the whole Worker in Node against a pretend Stripe, Zoho and
clock: first order, notice, skip, charge, decline, card update, Stripe outage, pause, change,
cancel and the admin routes. Never test this against the real Stripe account.

### The shop phone line and its voice agent (Nov 2026)
The shop's own number is 0480 093 935 (Telnyx). `infra/phone-line.mjs` builds everything the
line says; the Worker serves it on `/api/line/voice/<key>` (calls) and `/api/line/sms/<key>`
(texts). The key and the shop phone a call is forwarded to live only in KV `line:config`
(`{ key, forwardTo, screen, agent }`): never write either in the repo, a log or a message.
`npm run test:phone-line` checks every builder and fails if the owner's personal mobile
appears in any page or Worker file.

What happens to a call, first match wins:
1. `agent` holds an assistant id: the call is connected to the voice agent, a talking assistant
   kept at Telnyx (Kanna, 16 Nov 2026: answer every call, ring the shop phone only when a person
   is needed). The assistant asks the Worker for the day's facts (`step=vars`: Sydney time, the
   Saturday a new order goes to, the order deadline, stock, whether the shop phone may be rung,
   8am to 8pm only), for suburb checks (`step=suburb`, the same check as checkout) and files a
   note after each call (`step=note`, an email "Call note: ..." in Admin > Emails, once per call).
   `step=agentend` runs when its part of a call is over: if it broke, the caller falls to step 2.
   `step=vars` also says how much stock is left in words, and labels the conversation with the
   caller's number (`yolko_caller`, digits only) so the assistant remembers its last three calls
   from the same number (Kanna rang back and it had forgotten the first call). When the assistant
   rings the shop phone it asks the owner privately: the owner can take the call, or give an
   answer that the assistant passes on to the caller (Kanna, 16 Nov 2026: "the owner said we can
   take the order ... the assistant should've ... talk back to customer to confirm that order").
   The shop phone ringing its own line is the owner trying it: the 8am to 8pm rule does not
   apply and its number is kept out of the note.
2. `screen: true`: the caller is asked their name and reason (recorded and written down), the
   shop phone rings showing the shop number, the owner hears the caller's number and recording
   and presses 1 to take the call. Otherwise the caller hears a short message.
3. A plain forward to the shop phone.

Also: `step=back` and `step=thanks` are a ring back (a call started through Telnyx's API where a
recorded voice asks what the person had called about; the words land in Admin > Emails as
"Rang back ..."). Every call and text is kept in KV `line:log` (last 100) and emailed to
orders@getyolko.com through the Zoho mailbox.

Tests never ring the shop phone: the line rings itself from its own number while KV `line:test`
(`{ at, until, mode }`, at most five minutes) says a test is on, and notes from such calls stay
in `line:testlog:*`. The assistant's wording, its set-up script and the test scripts are not in
this repo (they hold no secrets, but need the phone provider's API): they are in the project
files under `phone-line/voice-agent/`.

A change to `infra/phone-line.mjs` alone does not deploy: bump `X-Yolko-Build` in the Worker.

### Competitor egg prices (Admin > Competitors, Nov 2026)
No Australian supermarket has a price API. `infra/price-watch.mjs` reads public pages that the
shops' robots.txt allows, with an honest `YolkoPriceCheck` user agent: Coles
`/browse/dairy-eggs-fridge/eggs` (Next.js `__NEXT_DATA__`, every egg on one page), Aldi
`/products/dairy-eggs-fridge/eggs/k/1111111162` (server-rendered product tiles), one IGA product
page (JSON-LD) and Umall (Shopify `/products/<handle>.js`). Gourmet Grocer was dropped on 6 Nov 2026:
its domain gourmetgroceronline.com.au no longer exists (NXDOMAIN). Never read Coles
`/search/` or Aldi `/results` (robots.txt disallows them). Every egg is filed like YOLKO's own
catalogue (`groupOf`: dozen or tray, then cage / free range / cage free, then weight class; barn
laid is cage free), and from Coles and Aldi it keeps the cheapest egg in each group. The cron asks every 15
minutes but the shops are only read once every 6 hours. A shop that failed is read once more, on
its own, 30 minutes later (Umall's Shopify sometimes answers 429, Coles sometimes a bot check), then
waits for the next 6-hourly read. Never re-read every shop on every retry: that most likely got Coles to
bot-check us on 6 Nov while a dead shop kept the old rule retrying every 30 minutes (`pricewatch:v2:latest`); Check now in the
admin reads them at once (at most once a minute). A shop that fails keeps its last prices, marked
stale, and the page says so under the heading. Only real price and stock changes go to
`pricewatch:v2:events` ("added" and "removed" were mostly the cheapest pick moving to another egg).
Woolworths blocks every automated request (Akamai 403, even robots.txt, from Cloudflare and from
cloud servers) and Costco only sells eggs through DoorDash, which blocks bots and bans scraping, so
their prices are typed in from the admin (`pricewatch:v2:typed`, `POST /api/price-watch/typed`);
Costco starts with what Kanna saw on 3 Nov 2026 ($14.79, members $12.99), weight not shown. The
page (redesigned 6 Nov 2026 after Kanna called it ugly) is built like Stock & prices: three KPIs,
Trays / Dozens, then one card per kind (Cage, Free range, Cage free · barn laid, in that order, 6 Nov: Kanna asked to sort by variety) with its sizes inside in catalogue order, each size a plain list
cheapest first with YOLKO's own price for that variety in its place (a "You" tag, same row style,
no rank circles, no filler rows). Rows show shop, product name without the pack size, and price
with "$1.00 dearer" or "Out of stock" under it. Price changes below show 6 at a time, keep only the
latest stock flip per egg, and name the egg by its group ("Cage 1.5kg tray"). This is comparison only: nothing here may ever
change YOLKO's own prices. Routes: `GET /api/price-watch`, `POST /api/price-watch/poll`, both
admin only.

### Public egg price page (/egg-prices-sydney; Kanna approved naming the shops, 12 Nov 2026)
The first version (12 Nov) was two tables of other shops' packs with YOLKO's row highlighted
among them, red "Out of stock online" notes and a list of when each shop was "checked". Kanna
asked for a "massive reconstruction" so that YOLKO does not sound or look "like creeps". It is a
price guide now, sorted by the pack and the kind of egg, never shop against shop. Its look took
three rounds, all on 15 Nov 2026:
- Build 260: an ink board with an oval egg drawn in code for every pack, placed along a shelf
  by its price. Kanna: "i like the idea but can be improved a bit more nicely looks like current
  one is ai slop".
- The same board with photographed eggs on the shelves, never shipped: "No i dont like the way
  it looks change creative".
- Build 263: Kanna picked "Yolk poster" from three drawn directions (the others were a big
  photograph with a white price card, and white, yolk and ink colour blocks with no picture).

So no chart made of eggs, nothing drawn in code, and keep it this spare:
- The first screen is the order section's yolk poster (`.order-stage.guide-poster`), not the
  chalk hero: a real photograph of a tray of brown eggs, the heading, one short line, one
  switch (`.picker`: A dozen, 18 pack, Tray of 30), the lowest price of the picked pack in
  giant type with "to $7.50" and the price per egg beside it, and a foot row: "Online at Aldi,
  Coles and IGA" and "Updated Sunday, 9:53pm" (the whole date is the `<time>`'s title).
- Under it a white card for each kind of egg (`.kind-card`: Cage, Cage free, Free range) with
  that kind's range, its price per egg and its packs sorted by price. A row is the price, the
  pack's name and the shop, and the whole row opens the shop's own page. A kind with no pack
  of the picked size keeps its card and says "None online today."
- YOLKO is not in the poster or the cards at all. Its own prices are the next section
  (`priceCards`), then the questions and the yellow panel.
- A pack that is out of stock is left off. Nobody is told a shop has run out.
- One line says when the prices were updated. No "checked" time per shop, and no word like
  checking, watching or comparing shops. The small print (`.guide-note`) says where the prices
  come from and that YOLKO is not connected to the shops.
- Gone on purpose, to keep the page spare: the price per egg sum, the four drawn egg sizes, a
  shop's "2 per person" limit and the size words on each row. Do not bring them back unasked.
- The photograph is `assets/price-guide/tray-*` ("Eggs Chicken" by safaritravelplus on
  Wikimedia Commons, CC0, cut to 720, 1200 and 1800px). It is a real photograph but not of
  YOLKO's eggs, so nothing may caption it as one, and it must stay a real photograph.

How it is built. `infra/build-pages.mjs` (`pricesPage`) writes `egg-prices-sydney.html` with two
marked slots, `guide-poster` (inside the poster, under the heading) and `guide-kinds`, holding
"Today's prices are on their way", and the Worker fills them on every request from
`pricewatch:v2:latest` (`pricesPageHtml`); if KV fails the page goes out as built.
`infra/prices-page.mjs` holds the rules and the HTML of both slots and is shared by the build,
the Worker and `infra/prices-page-test.mjs` (`npm run test:prices`), so keep it free of Node and
Worker APIs. The page needs no script of its own: the radios are inside `.guide`, and the
stylesheet hides every `[data-pack]` but the picked one with `:has()`, so a new pack size needs
its line there too (the test checks). These pages do not load `app.js`, so the picked option
paints itself and there is no sliding pill.

What keeps the poster steady, so measure after touching it (every size from 320 to 2000px):
- The giant price has three sizes (`bigPrice`): "$5" is giant, "$13" and "$7.39" a step down
  (`.is-long`), "$11.99" a step below that (`.is-longer`), so the range beside it stays on its
  line. Today's prices and likely ones must never wrap; only a far-fetched one ("$25.40 to
  $40.40") may, on the narrowest phones.
- Every pack's price sits in a box as tall as the giant one (`min-height` on `.pick-price`), so
  the switch and the foot do not move when a tap changes the price.
- From 1000px the photo is a square half of the poster; in a short window it gives up height
  (`clamp(45.5cqw, 100vh - 10.5rem, 50cqw)`), never less than the words need, so the whole
  poster and the top of the cards fit a 1366x768 and a 1536x734 screen.
- Under 700px the photo is a band across the top (16 to 10, or 2 to 1 on a short phone) so the
  price is on the first screen. From 700 to 899px a card runs the full width with its packs
  beside its range; from 900px the three cards sit side by side, each as tall as its own list.
- The phone order bar waits until the poster has scrolled away (`data-order-bar-after`, read
  by `TOPBAR_SCRIPT`).

The slot names change whenever their markup does (`guide-board` and `guide-packs` in build 260,
`guide-poster` and `guide-kinds` since): the Worker goes live with the new module before the
site's pin moves, and it leaves an older pinned page alone instead of filling it with markup it
has no styles for. For those few minutes the old page says prices are on their way.

Rules that must hold: only prices the Worker read itself (`source: "auto"`, so never the typed-in
Woolworths or Costco), only from the last 24 hours (a shop that cannot be read drops off), only
packs in stock, the poster says when the prices were updated in Sydney time, every pack links to
the shop's own page (https and the shop's own host only), product names are escaped, and the
copy never says cheapest, best or beats: the numbers are sorted and left to speak, even when a
shop is cheaper than YOLKO. (The one question "What is the cheapest way to buy eggs?" is there
because people search for it; its answer is about pack sizes, not shops.) The page is served
without an ETag so nobody gets a stale 304, and `/sitemap.xml` is rewritten on the way out so
this page's `lastmod` is the day a price or stock last changed (`lastPriceChange`).

### Egg news (Admin > News, Nov 2026)
`infra/news-feed.mjs` gathers Australian egg news from public feeds: two Google News searches
(egg prices, supply and farms; bird flu on poultry farms), the ABC "Poultry and egg production"
(`/news/feed/2276/rss.xml`) and "Bird flu" (`/news/feed/1676/rss.xml`) topic feeds, NSW DPIRD's
bird flu updates (extensionAUS feed), Australian Eggs, Egg Farmers of Australia, Inside FMCG (egg
stories only), Reddit (below) and the general feeds of 7NEWS, The Guardian
Australia, the SMH, SBS News and Farm Online (filter `egg-local`: egg headlines, overseas ones only
if they also name Australia). The NSW bird flu page has no feed, so the Worker reads its "Latest
advice" box for the case count and whether NSW farms are clear, and adds a story when it changes.
The owner can paste more feeds (Google Alerts set to "Deliver to: RSS feed") in the Sources sheet
(`news:v1:custom`, up to 10). The cron asks every 15 minutes and reads at most 12 due sources a
tick (ABC every 15 minutes, others every 30 or 60); Refresh reads them all (at most once a minute).
Google News answers Cloudflare with HTTP 503, so `.github/workflows/news-relay.yml` (every 15
minutes, `node infra/news-relay.mjs`) reads the two `relay: true` sources from GitHub and posts
them to `POST /api/news/relay`. That route needs no secret: the Worker checks the GitHub Actions
OIDC token (issuer token.actions.githubusercontent.com, audience https://getyolko.com, repository
LitKanna/getyolko, `job_workflow_ref` news-relay.yml on refs/heads/main) against GitHub's keys.
The job reads its feeds one at a time, a few seconds apart, and tries a refused one once more
after 20 seconds: Google now and then answers a read with HTTP 429 (a "Sorry..." page), which
on 17 Nov 2026 had left the bird flu search unread for two runs in a row. Waiting clears it.
While the relay is fresh (a day, `RELAY_FRESH_MS`: GitHub runs this repo's scheduled jobs only
every few hours) the Worker doesn't try Google itself. Stories are kept 90
days, 500 at most, one row per headline (an outlet's own copy replaces the Google News one), all in
one KV key `news:v1`, written only when something changed or every half hour. Admin routes:
`GET /api/news`, `POST /api/news/poll`, `POST /api/news/feeds {url}` or `{id, remove: true}`. Run
`npm run test:news` after changing the parser. Nothing here is shown on the shop.

Reddit (rebuilt 17 Nov 2026, build 269). Reddit closed its search feed (`search.rss`) to readers
who are not signed in on 10 Nov 2026: it answers HTTP 403 with a feed titled "forbidden", from
Cloudflare and from anywhere else, and its `.json` pages answer 403 too. Kanna saw "Couldn't
read Reddit last time" for a week. The "new posts" feed still opens, so the source is now one
feed, `/r/<REDDIT_SUBS joined by +>/new/.rss?limit=100`: the newest 100 posts across 17
Australian subreddits (the country, the cities, money, Woolworths and Coles), about seven hours
of posts, read every 30 minutes and filtered here. A post stays when its title says egg or eggs
and is not about something else (`NOT_EGG_RE`, and `REDDIT_NOT_RE` for IVF, wildlife, sayings
and breakfast dishes); stored Reddit posts are checked against the rule again on every merge.
Egg posts are rare: a handful a month across all 17, so a quiet Reddit tab is normal.
- Two routes: the Worker reads the feed itself, and the GitHub relay sends a second copy
  (`relay: "backup"`). A copy GitHub could not read is ignored, never counted as a failure.
- Reddit now and then refuses a shared address with HTTP 429, so the admin only says "Couldn't
  read Reddit" when neither route has worked for a while (`grace: 180` minutes for the
  Worker's own read, a day for the relay's, `coveredAt`).
- Never go back to a search address, and do not page back through a subreddit to fill in old
  posts. A proper search needs a Reddit API app (an account, and Reddit's approval), which the
  shop does not have.
- From this cloud container curl can read the feed but Node's `fetch` is refused by the
  container's own proxy ("Blocked by egress policy"), so `node infra/news-relay.mjs` shows
  Reddit as failed here. That is not Reddit. To try the relay for real, run the News relay
  workflow on a branch: it prints what it read, and the site refuses the post (401) because
  the branch is not main.

Summaries (Kanna, 26 Nov 2026, builds 281 and 282). Tapping a story in Admin > News opens a
sheet with a short summary, Key facts, a "For YOLKO" line when the story matters to the shop, a
line on where it came from, and an Open link button; the arrow on the row still opens the
article. `infra/news-brief.mjs` (`npm run test:news-brief`) writes them with Workers AI (the
Worker's `AI` binding), 3 a cron tick, and at once when a story without one is opened
(`POST /api/news/brief {id}`). They live in KV `news:v1:briefs`, capped at 6,000 neurons a day
(`DAILY_NEURONS`, inside the free 10,000), and the admin never gets the stored article text.
- Accuracy comes first: the model gets only the article's own text, and a sentence or fact with a
  number that is not in the article, title or date is dropped. A paywalled page is summarised
  from its public opening and says so. The NSW bird flu story uses the page's own words.
- Pages are read only where robots.txt allows (`User-agent: *`).
- Google News links hide the article. Never decode them through Google's own endpoints. The
  outlet's site comes with the story (`site`, from the feed's `<source url>`), and
  `findOnSite` looks for the headline in its news sitemaps, its feeds, then its WordPress search
  feed (`/?s=...&feed=rss2`), for stories up to 14 days old. A story it can't find says "No
  summary" and keeps Open link.

### Egg varieties, stock and prices (Nov 2026)
`infra/catalogue.mjs` is the one list of everything YOLKO can sell, as Kanna set it out: trays
(cage 1.75kg, which is the main tray, cage 1.5kg, cage 1kg, cage 1kg 18 pack, free range and cage
free at 1.5kg and 1.75kg, free range 1kg 18 pack) and dozens (cage and free range 500 to 800g, cage free 600 to 800g).
Barn laid is cage free. Keys: the main tray keeps `tray1` / `tray2` / `box` and its stock stays
`traysAvailable`; other trays are `<id>-1`, `<id>-2`, `<id>-box` (e.g. `fr1500-2`); dozens are
`<id>` and `<id>case` (15 dozens). Every other variety's stock is `settings.stock[<id>]` and its
cost `trayCosts` (box of 6) or `dozenCosts` (case of 15). A price of 0 means that option isn't
sold. A variety shows on the shop only with stock and a price (`shopView`, sent as `shop` in
`GET /api/settings`); the order and checkout routes refuse anything else (`stockProblem`). The
main tray keeps its old rule: always orderable, the shop says when it's sold out. Paid orders take
stock from their own variety (`stockHeld: { variety, units }`; older `{ trays, dozens }` holds
still release). Admin > Stock & prices lists every variety under Trays or Dozens, then kind; stock
is typed in the row and saved from the save bar, prices open in a sheet that saves at once. Prices
never move by themselves (Kanna, 3 Nov 2026: $13 / $25 / $72 for the main tray, fixed).

Free range 1kg 18 pack (`fr1000x18`, 30 Nov 2026): Kanna's Canobolas free range test. Since 2 Dec
2026 it sells as 2 packs (`fr1000x18-2`, $22, the default), 3 packs (`fr1000x18-3`, $32) or the
supplier's full box of 9 packs (`fr1000x18-box`, $90; Kanna, 30 Nov 2026: "Full box has 9 packs"),
plus $5 delivery on a one-off order (Kanna's plan, 2 Dec 2026: "2 packs, 3 packs and the full box").
The sizes below a box are the tray's `sizes` in `infra/catalogue.mjs` (`[1, 2]` for every other
tray, `[1, 2, 3]` here; option names `one`, `two`, `three`). The 1 pack (`fr1000x18-1`, $12)
keeps its key and price for the ads and posts that sell it, but the order form only shows it on a
visit from a link to it: `index.html`'s first script sets `data-one-pack` for `?b=fr1000x18-1`
or an ad landing whose `bundle` is the 1 pack, and keeps it for the visit (`sessionStorage`
`yolko_one_pack`); the 1 pack card carries `data-link-only` and `app.js` (`ONE_PACK_VISIT`) shows
it only then, and the line under the heading reads the 1 pack's own words. To drop it for everyone,
empty its price in Admin. Weekly and fortnightly start at 2 packs (`repeatsFrom`, catalogue
`repeats`, the Worker's `isSubBundle`, app.js `canRepeat`): free delivery on one pack loses money,
so the How often switch hides on it, its emails never offer "Make it weekly", and an "Order
weekly" link from it moves the form to 2 packs. A variety's box size is `perBox` in `infra/catalogue.mjs` (6 for every other tray);
Admin keeps its own copy in `BOX_OF`, and shop rule 10 fails if the two differ. Its stock is counted
in packs, so the box shows only while 9 or more are left; its cost in Admin is "A box of 9 costs
you". On the shop an 18 pack reads "2 packs", "3 packs", "Full box", the line under
"Order your eggs" names the kind picked ("Free range eggs." in place of "Extra-large eggs."), and
the FAQ answer "What eggs are they?" gains one sentence per other tray on sale. Admin's price sheet
names each size from its key (`bundleInfo`), so a new size needs no Admin change. Posts link to it with `b=`, e.g.
`/?b=fr1000x18-2&utm_source=facebook&utm_medium=page&utm_campaign=free-range#order`: `app.js`
(`pickLinkedOption`) picks that kind and size once the settings arrive; if the kind is on sale but
not that size (a box link with fewer than 9 packs left), it opens the kind on 2 packs; when the kind
isn't on sale the form stays on the cage tray and the stock line says "Free range eggs aren't on
sale this week".

Free range only (Kanna, 30 Nov 2026: "our branding and our business model should be around free
range eggs only, and only around 1 kg eggs"). The site sells the 18 pack and nothing else:
- The cage trays are off the shop with `settings.mainOff` (Admin > Stock & prices > the cage tray >
  "On the shop"). `shopView` leaves them out and `stockProblem` refuses them; their prices stay saved.
- `index.html` carries `data-lead="fr1000x18"`: `app.js` starts the form on that tray (`homeTray`),
  keeps the page's free range words when nothing is on sale ("Sold out this week"), turns an old
  `?b=tray1|tray2|box` link into the same size of free range (2 packs for `tray1`, as the 1 pack
  is a link-only size), and updates only the free range
  JSON-LD (`applyLeadSeo`, by the `#product-<key>` at the end of each product's `@id`). The chalk
  price picture and the cage SEO swaps run only when the lead is the cage tray.
- `infra/build-pages.mjs` writes every page with `PRICE` / `PACKS` for the 18 pack: 2 packs,
  3 packs and the full box, never the 1 pack. `WEEKLY` is true since 2 Dec 2026 (every size on the
  pages repeats): the Prices switch, the "Free on weekly orders" fact, the footer link and the
  weekly FAQs. With it false they leave those out and the fact reads "1,500 hens a hectare".
- Words: "free range eggs", "18 eggs, 1 kg a pack". Never "extra large" (about 56 g an egg is
  large), never the farm's name and never the old supplier's. The free range hero photo (on the
  pages that show it, and in share previews) is a CC0 bowl of brown eggs, not YOLKO's own: swap it
  for Kanna's photo of an open pack (label out of shot) when it comes.
- The share link card (`referralCard`) names two free range packs at `prices["fr1000x18-2"]`.
- `npm run check:live` fails if the live homepage lacks $22 / $32 / $90 or "free range", if any page
  names the supplier or says extra large, or if cage trays are still on the shop.

`npm run test:variety-link` (a real browser, pretend settings; `SHOTS=dir` saves phone and
computer pictures) checks all of this.

### Admin page design (Apple HIG, Oct 2026)
`infra/admin.html` follows Apple's Human Interface Guidelines. Keep: 44 x 44 pt touch targets
under `(pointer:coarse)`, 4.5:1 text contrast, dark mode that follows the system, 16px inputs on
phones (no iOS zoom), safe-area padding. Prefer an Undo toast over a confirm dialog; dialogs say
Cancel, and a destructive button is never the default. Sheets have a grabber and swipe down to
close. The phone tab bar (Orders, Run, Stock, Emails, More) is navigation only, so everything else
lives on the More page. Buttons show a spinner while working. Page headings have no description
line (Kanna: it "sounds like ai"); the line under a heading only shows a live fact such as the next
delivery or a stop count, or a problem. On the Emails page the Zoho status (sending, delivery status,
mailbox, Thursday reminders) lives in the Settings sheet, never as a row on the page; only a
problem shows, as one line under the heading. The open email is a single scroll with the email
frame sized to its content (fitted as soon as it is parsed, and wide newsletters shrink to fit), so
there is no box inside a box. Reply always stays in reach: the subject row is pinned on wide
screens and the top bar holds it on phones. Under the subject, an open email shows one person row
like Mail (initials, name, address, time; order emails add their status chip) and the customer's
order as one button: no From/To/Received labels or raw headers. The stock page hides pickup days
while the shop is delivery only. Before calling an admin change live, look at full-page
screenshots at desktop and phone sizes in light and dark.

The look is iOS 27 (Figma file "YOLKO Admin", page "iOS 27 admin") in black, white and greys
only. Kanna's rule (Oct 2026): no colour at all, so never add hues, tinted glows or coloured icon
tiles; status shows by fill, weight and words (what needs you is solid black, white in dark mode).
Kanna also asked for it to be modern and creative, not plain kit defaults. All colours, radii, glass
and spring curves are tokens in `:root` (dark ones in `:root.dk`). The page is a flat grey; the
sidebar, tab bar, toolbar buttons and save bar are Liquid Glass; cards are crisp white with a
hairline shadow (`--card-shadow`); the chosen sidebar item and tab are a solid capsule that glides
(`glide()`); toasts are black capsules in both appearances. Emphasis uses `--sel`/`--on-sel` (black
in light, a mid grey in dark) so dark mode never shows big white blocks; the main action button is
the only white solid in dark. Kanna's polish rules (29 Oct 2026): every panel and the last card of a
page end on the sidebar's bottom line, 16px (`--edge`) from the screen edges; one type scale (page
titles 30, stat numbers 28, order total 40, card titles 17, body 15, labels 13, all sentence case);
check iPad sizes too (Kanna mostly uses an iPad Pro in dark). Appearance is Light, Dark or Auto from
the switch in the sidebar (More on phones), kept in `localStorage` (`yolko_theme`); the script in the
head puts `.dk` on `<html>` before the first paint. Plain customer emails read light on dark in Dark.
On screens under 820px tall the sidebar drops the week card so nothing squashes. Customer cards are
one quiet line under the name, a row of four facts and the next step, with no chips. Only the order
tabs that need you (Upcoming, Waiting, Not paid) show a count, so the tabs fit an iPad. An order reads
like a Wallet pass: big name and total, a progress track whose truck drives to the order's step, round
contact buttons, then the delivery as a ticket with a perforated tear line. Motion uses the spring
tokens (`--spring`, `--spring-bouncy`, `--spring-snappy` with `--t-*` durations): orders and emails
open out of their row on phones, sheets spring up and follow the finger, widgets roll changed
numbers, and the phone large title folds into a frosted top bar. Everything respects reduced
motion. Apple devices get SF Pro; others get the self-hosted Inter.

### Shop rules and checks (28 Nov 2026)
`npm run check` runs every `test:*` script, shop rules first, and prints one line each. The
`Checks` workflow (`.github/workflows/checks.yml`) runs the same on every pull request and every
push to main, so wait for it to go green before merging.

`infra/shop-rules-test.mjs` (`npm run test:rules`) holds Kanna's standing rules that a script can
see: fixed prices (free range $12, $22, $90 a box; cage $13, $25, $72; $5 delivery; a box is never
quoted with the delivery added), the private mobile never
shown, no Sydney Markets address or 2129, no pop-ups on the shop, no "cheapest" claims, plain
words (no "a real person", never "homes only"), no em dashes, Saturday 6am to 12pm delivery,
mail only from orders@getyolko.com, no price mark or words on the front page art, and no cage
tray price ($13, $25, $72) left in any page's HTML while the shop is free range only, hidden words
included (search engines read them), and no price at all on the cafés page (rule 14). If it goes red, fix the change, not the rule. When Kanna
corrects something new about the shop that a script could catch, add a rule there in the same PR.
Code comments are skipped, so notes about a rule do not trip it.

`npm run check:live` (`infra/live-site-check.mjs`) reads the LIVE getyolko.com pages from the
sitemap and `/api/settings` with plain GETs (no page scripts, so it is never counted as a visitor)
and checks the same facts there: prices 13/25/72 at checkout, no "$77" box, no private mobile or
place, Saturday 6am to 12pm on the home page, every page 200 on one build. Run it after a deploy pin
goes live; Mr Yolko's daily check runs it too.

There is no ESLint/Prettier/Ruff. `npm test` is a placeholder that intentionally fails
(`echo "Error: no test specified" && exit 1`); use `npm run check` instead.

### Other tooling (optional, ops-only)
- `infra/*.py` image generators need `pip install -r requirements.txt` (opencv, Pillow).
- `infra/meta-*.mjs` Meta ad automation uses Playwright (installed via `npm install`) and
  requires `npx playwright install chromium` plus a `META_ACCESS_TOKEN`.
