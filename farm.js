/* The farm: the moving picture on the home page's first screen (1 Dec 2026).
   Hens stroll a yolk-yellow hill, peck, and lay; each egg rolls down to a row along the bottom,
   and at 18 (one pack) the rooster crows and the row rolls away. Decoration only (aria-hidden):
   it never shows words or a price, and it never says whose hens or farm these are.
   The drawings are flat pictures in assets/farm/. A hen is a body picture on two drawn legs
   that end in sneaker pictures; this file moves them. No library, no network calls. */
(function () {
  "use strict";
  var root = document.querySelector("[data-farm]");
  if (!root || root.farm) return;
  var hero = root.closest(".hero") || root.parentNode;
  var BASE = "assets/farm/", V = "?v=4";
  var INK = "#14120e";
  var PACK = 18;

  /* Sizes in each drawing's own working pixels. Bodies: ax, ay = the point of the drawing that sits
     midway between her feet, hip = how high that point is over the ground as drawn, gap = how far
     apart her feet stand (the same in every pose, so it is only on the standing drawing).
     hy = where both legs join the body, measured down from ay. Her two legs join gap/2 either side
     of ax and at this one level, so in any pose she holds they are the same shape, side by side
     (Kanna, 1 Dec 2026, of the squat: "bending is ok but has to aligned properly"). The level is
     the higher of the two places where the drawing's bottom outline crosses those lines, so the
     top of each leg is behind the body. The white hen was drawn with a small square notch where
     her tail-side leg went in; it is closed in the drawings now, so both her legs tuck in behind
     the same line, and her ax still puts that leg there. These numbers belong to the pictures:
     the project files' measure.py prints them from the drawings.
     Whole birds (the rooster): ax, ay = the ground under the middle of his two sneakers. */
  var M = {
    "hen-stand": { w: 898, h: 1028, ax: 469, ay: 1002, hip: 256, gap: 137, hy: -10 },
    "hen-peck": { w: 1118, h: 1095, ax: 371, ay: 896, hip: 229, hy: -21 },
    "hen-lay": { w: 1035, h: 894, ax: 598, ay: 842, hip: 196, hy: 1 },
    "hen-look": { w: 974, h: 1071, ax: 525, ay: 1043, hip: 268, hy: -11 },
    "hen-proud": { w: 963, h: 1094, ax: 500, ay: 1068, hip: 276, hy: -13 },
    "hen-cluck": { w: 1092, h: 1061, ax: 499, ay: 1031, hip: 256, hy: -8 },
    "wen-stand": { w: 929, h: 1009, ax: 487, ay: 975, hip: 268, gap: 167, hy: -4 },
    "wen-peck": { w: 1011, h: 1030, ax: 349, ay: 804, hip: 250, hy: -16 },
    "wen-lay": { w: 1057, h: 881, ax: 543, ay: 850, hip: 196, hy: 0 },
    "wen-look": { w: 940, h: 1013, ax: 472, ay: 981, hip: 268, hy: -2 },
    "wen-doze": { w: 989, h: 942, ax: 492, ay: 911, hip: 262, hy: -4 },
    "roo-stand-full": { w: 897, h: 1374, ax: 586, ay: 1356 },
    "roo-breath-full": { w: 983, h: 1385, ax: 587, ay: 1367 },
    "roo-crow-full": { w: 1021, h: 1421, ax: 552, ay: 1403 },
    "roo-tired-full": { w: 1088, h: 1216, ax: 582, ay: 1198 },
    "roo-point-full": { w: 1124, h: 1357, ax: 575, ay: 1339 }
  };
  /* The sneaker, toe to the right: where the leg goes in, and where heel and toe touch the ground. */
  var SHOE = { w: 281, h: 183, jx: 112, jy: 52, heel: 42, toe: 247, sole: 178 };
  var LEG_W = 40;
  var LEG = 62;            /* the legs are drawn this much longer than in the sheets, so the walk reads */
  var STRIDE = 150, DUTY = 0.56, CYCLE = STRIDE / DUTY, LIFT = 54;
  /* Standing still, a hen's feet are flat, side by side under her own hips, as she was drawn
     (Kanna, 1 Dec 2026: "The chickens legs look wierd are they properly aligned??": a hen that
     stopped used to stay frozen in mid stride, legs crossed and one sneaker on top of the other).
     The legs join the body under her (hy in M) and start TUCK further back, hidden behind it.
     PATH: how far each foot's path sits from the middle of her while she walks. Her legs are drawn
     one in front of the other along the way she walks, so the paths sit wider than the hips: the
     front foot steps out, the back foot follows, the legs never cross and one sneaker never lands
     on the other. It is the same for every hen, so the white hen, whose hips are drawn wider, does
     not walk with her legs thrown wider than the brown ones. Keep 2 * PATH - 0.9 * STRIDE at about
     a third of a sneaker or more.
     A walk begins and ends at a rest moment (h.rest), when one foot is flat under its hip and the
     other is in the air beside it: that foot comes down next to the first, and nothing slides. */
  var PATH = 110, SETTLE = 0.16, TUCK = 44, BOW = 0.22, SQUAT = 0.5;
  /* A walk is steps along the hill, so it climbs or drops gently: at most this much up or down for
     each step across. (On a short walk with a big change of depth she slid down the hill with a
     sneaker planted.) */
  var CLIMB = 0.14;
  var ROOM = 0.32;       /* the most of the hill's width one hen may take (a wide screen) */
  var CLOUD = 0.65;      /* the cloud's width, in hens */
  var TALL = 1.3;        /* a hen stopping right above another keeps this much of the lower hen between their feet */
  /* Each hen's egg: the one egg drawing in two pairs of flat colours. */
  var EGG = { hen: "egg", wen: "egg-white" };
  /* How close to the side of the screen a hen may stand, in hen sizes: far enough that her tail stays
     on the screen when she leans back to cluck (at 0.5 its tip was cut off on a 412 wide phone). */
  var EDGE = 0.58;

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var rnd = Math.random;
  function rand(a, b) { return a + (b - a) * rnd(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function easeIn(t) { t = clamp(t, 0, 1); return t * t; }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); }
  function backOut(t) { t = clamp(t, 0, 1); var c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); }
  function el(tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  function pic(name, cls, parent) {
    var i = el("img", cls, parent); i.alt = ""; i.decoding = "sync"; i.draggable = false; i.src = BASE + name + ".webp" + V; return i;
  }
  function px(n) { return (Math.round(n * 100) / 100) + "px"; }

  /* ---------- the lie of the land ---------- */
  var G = null;
  function ground(x) { var d = x - G.cx; return G.cy - Math.sqrt(Math.max(G.R * G.R - d * d, 1)); }
  function slope(x) { var d = x - G.cx; return Math.atan2(d, Math.sqrt(Math.max(G.R * G.R - d * d, 1))); }
  /* A spot on the hill: t = 0 on the skyline, t = 1 on the front edge where the eggs line up. */
  function laneY(x, t) { var g = ground(x); return g + t * (G.floor - g); }
  function depthScale(t) { return 0.74 + 0.26 * t; }

  function measure() {
    var r = root.getBoundingClientRect(), W = r.width, H = r.height;
    var wide = window.matchMedia("(min-width: 901px)").matches;
    var g = { W: W, H: H, wide: wide }, box = {};
    ["h1", ".hero-sub", ".hero-cta"].forEach(function (s) { var e = hero.querySelector(s), b = e ? e.getBoundingClientRect() : r; box[s] = { l: b.left - r.left, r: b.right - r.left, t: b.top - r.top, b: b.bottom - r.top }; });
    var sub = box[".hero-sub"], cta = box[".hero-cta"], dy, i;
    g.floor = root.clientHeight;
    if (wide) {
      /* the words keep the left; the hill climbs from the bottom left corner to a top right of them */
      var right = Math.max(box.h1.r, sub.r, cta.r), xl = Math.min(right + W * 0.03, W * 0.6), free = W - xl;
      /* a hen is at most ROOM of the width beside the words, so the hill always has room for three hens side by side
         (at 0.36, and 0.45 on an upright screen, a tablet's hill had room for two and the third hen was left out) */
      g.hen = clamp(Math.min(H * 0.33, free * ROOM), 120, 330);
      g.eggH = clamp(g.hen * 0.21, 30, 62); g.eggW = g.eggH * 0.74; g.row0 = box.h1.l;
      g.out = -1;
      if (cta.b > H - g.eggH - 8) { g.row0 = cta.r + g.eggW; g.out = 1; }      /* a very short window: the eggs line up beside the buttons, not behind them, and roll away from them */
      g.px = xl + free * 0.56; g.py = H * 0.56;
      /* the hill starts at the bottom left corner; in a short window it sinks a little, then starts further right, to stay clear of the buttons */
      var ax = box.h1.l - g.eggW * 1.4, needX = cta.r + W * 0.02, needY = Math.min(cta.b + H * 0.03, H - 2);
      for (i = 0; i < 40; i++) {
        dy = H - g.py; g.R = ((g.px - ax) * (g.px - ax) + dy * dy) / (2 * dy); g.cx = g.px; g.cy = g.py + g.R;
        G = g; var miss = needY - ground(needX);
        if (miss <= 0 || ax >= needX) break;
        if (g.py < H * 0.66) g.py = Math.min(g.py + miss * 1.2, H * 0.66); else ax = Math.min(ax + (needX - ax) * 0.2 + 3, needX);
      }
      g.lo = xl + g.hen * 0.42; g.hi = W - g.hen * EDGE; g.edge = xl - g.hen * 0.1; g.tlo = 0.08; g.thi = 0.72;
    } else {
      /* a phone: the hill sits between the line under the heading and the buttons, with the eggs under those */
      var room = Math.max(cta.t - sub.b, 60);
      g.hen = clamp(room * 0.56, 70, Math.max(170, W * 0.3));
      g.eggH = (W - 32) / 13.54; g.eggW = g.eggH * 0.74; g.row0 = 16; g.out = -1;
      g.px = W * 0.68; g.py = sub.b + room * 0.3; dy = room * 0.14; g.R = (g.px * g.px + dy * dy) / (2 * dy); g.cx = g.px; g.cy = g.py + g.R;
      g.lo = g.hen * EDGE; g.hi = W - g.hen * EDGE; g.edge = 0;
      g.tlo = clamp((sub.b + g.hen + 4 - g.py) / (H - g.py), 0.05, 0.6); g.thi = clamp((cta.t - 5 - g.py) / (H - g.py), g.tlo + 0.04, 0.8);
      g.skyTop = sub.b + 4;
    }
    g.pitch = g.eggW * 0.99; g.u = g.hen / 240;
    /* the hop the row does when the pack is full: under the buttons it stays short of them */
    g.hop = g.eggH * 0.55; if (g.row0 < cta.r && cta.b < g.floor) g.hop = clamp(g.floor - g.eggH - cta.b - 3, g.eggH * 0.2, g.hop);
    return g;
  }

  /* ---------- a hen ---------- */
  function Hen(kind, size, x, t, face) {
    var st = M[kind + "-stand"], me = this;
    this.kind = kind; this.size = size; this.k0 = size / (st.ay + st.hip + LEG);
    this.x = x; this.t = t; this.face = face; this.flip = face;
    this.rest = [DUTY * (0.5 + (st.gap / 2 - PATH) / STRIDE), 0.5 + DUTY * (0.5 - (st.gap / 2 - PATH) / STRIDE)]; this.phase = this.rest[rnd() < 0.5 ? 0 : 1]; this.speed = 0; this.moving = false; this.pace = 1; this.w = 0;
    this.pose = "stand"; this.hip = st.hip + LEG; this.gap = st.gap; this.hipTo = st.hip + LEG; this.hy = st.hy;
    this.rot = 0; this.rotTo = 0; this.q = 0; this.qv = 0; this.lift = 0; this.shake = 0; this.air = 0;
    this.acts = []; this.act = null; this.idle = 0; this.clock = 0; this.sinceLay = rand(2, 9);
    this.el = el("div", "fa", G.stage); this.shadow = el("i", "fa-shadow", this.el); this.inn = el("div", "fa-in", this.el);
    var ns = "http://www.w3.org/2000/svg"; this.svg = document.createElementNS(ns, "svg"); this.svg.setAttribute("class", "fa-legs");
    this.svg.setAttribute("viewBox", "-600 -700 1200 800"); this.inn.appendChild(this.svg);
    this.legs = [0, 1].map(function () {
      var p = document.createElementNS(ns, "path"); p.setAttribute("fill", "none"); p.setAttribute("stroke", INK); p.setAttribute("stroke-width", LEG_W);
      p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round"); me.svg.appendChild(p); return p;
    });
    this.shoes = [0, 1].map(function () { var s = pic("shoe", "fa-shoe", me.inn); s.style.width = SHOE.w + "px"; s.style.height = SHOE.h + "px"; return s; });
    this.body = el("div", "fa-body", this.inn); this.imgs = {};
    ["stand", "peck", "lay", "look", kind === "hen" ? "proud" : "doze", kind === "hen" ? "cluck" : null].forEach(function (p) {
      if (!p) return; var m = M[kind + "-" + p], i = pic(kind + "-" + p, "fa-pose", me.body);
      i.style.width = m.w + "px"; i.style.height = m.h + "px"; i.style.left = -m.ax + "px"; i.style.top = -m.ay + "px";
      if (p !== "stand") i.style.visibility = "hidden"; me.imgs[p] = i;
    });
    this.feet = [{ x: 0, y: 0, r: 0 }, { x: 0, y: 0, r: 0 }]; this.grip = [{ at: null, off: 0 }, { at: null, off: 0 }];
  }
  Hen.prototype.setPose = function (p, kick) {
    if (!this.imgs[p]) p = "stand";
    if (p !== this.pose) { this.imgs[this.pose].style.visibility = "hidden"; this.imgs[p].style.visibility = "visible"; this.pose = p; }
    /* the legs join the new drawing at once, so they stay joined to it; her feet stay where they stand */
    var m = M[this.kind + "-" + p]; this.hipTo = m.hip + (p === "lay" ? LEG * SQUAT : LEG); this.hy = m.hy;
    if (kick) this.qv += kick;
  };
  /* One foot of the walk. p runs 0..1: planted for the first DUTY of it, then swung forward.
     Returns the ankle joint and the sneaker's turn, in the hen's own pixels (x forward, y down). */
  function footAt(p, home) {
    var jx = SHOE.jx, up = SHOE.sole - SHOE.jy, a, s, c, X;
    if (p < DUTY) {
      X = home + STRIDE / 2 - STRIDE * (p / DUTY);
      if (p < 0.07) { a = -0.26 * (1 - p / 0.07); s = Math.sin(a); c = Math.cos(a); var hx = X + SHOE.heel - jx, dx = jx - SHOE.heel; return { x: hx + dx * c + up * s, y: dx * s - up * c, r: a }; }
      if (p > 0.38) { a = 0.5 * easeIn((p - 0.38) / (DUTY - 0.38)); s = Math.sin(a); c = Math.cos(a); var tx = X + SHOE.toe - jx, d2 = jx - SHOE.toe; return { x: tx + d2 * c + up * s, y: d2 * s - up * c, r: a }; }
      return { x: X, y: -up, r: 0 };
    }
    var q = (p - DUTY) / (1 - DUTY), from = footAt(DUTY - 1e-6, home), to = footAt(0, home), e = ease(q);
    return { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - LIFT * Math.sin(Math.PI * Math.pow(q, 0.85)), r: lerp(from.r, to.r, ease(q * 1.15)) };
  }
  /* The depth a walk to x can end at: as near the one she fancied as a gentle climb allows (CLIMB). */
  function reach(h, x, t) { var room = CLIMB * Math.abs(x - h.x) / Math.max(G.floor - ground((x + h.x) / 2), 1); return clamp(t, h.t - room, h.t + room); }
  Hen.prototype.walkTo = function (x, t, pace) { t = t == null ? this.t : reach(this, x, t); this.dest = this.landing(x); this.destT = t; this.acts.push({ kind: "walk", x: x, t: t, pace: pace || 1 }); return this; };
  /* Where a walk can end. She only ever stops on a rest moment, and a stride has two, unevenly spaced; standing
     still she looks the same at either, so she can set off from either. This works out which to set off from and
     how many rest moments to pass, so that she stops as near the spot as she can and inside the hill's edges.
     Her feet never run on after her body has stopped (they used to: she marked time on the spot until the next
     rest moment came round, and the planted sneaker slid back under her). */
  Hen.prototype.stride = function (to) {
    var C = CYCLE * this.k0 * depthScale(this.t), dir = to >= this.x ? 1 : -1, dist = Math.abs(to - this.x), best = null, s, i, d, g, n;
    for (s = 0; s < 2; s++) {
      for (i = s, d = dist, n = 0; n < 400; n++) {
        g = ((this.rest[1 - i] - this.rest[i] + 1) % 1) * C;
        if (d <= g / 2 || pastEdge(this.x + dir * (dist - d + g), dir)) break;
        d -= g; i = 1 - i;
      }
      if (!best || Math.abs(d) < Math.abs(best.miss)) best = { from: s, steps: n, miss: d };
    }
    return best;
  };
  function pastEdge(x, dir) { return dir > 0 ? x > G.hi + 1 : x < G.lo - 1; }
  /* Where a walk towards x really ends: on the rest moment nearest it, a few pixels short or past. */
  Hen.prototype.landing = function (to) { var p = this.stride(to); return Math.abs(to - this.x) < 6 || !p.steps ? this.x : to - (to >= this.x ? 1 : -1) * p.miss; };
  Hen.prototype.then = function (kind, o) { o = o || {}; o.kind = kind; this.acts.push(o); return this; };

  Hen.prototype.update = function (dt) {
    var a = this.act, me = this, kEff = this.k0 * depthScale(this.t);
    this.clock += dt; this.sinceLay += dt;
    if (!a) { a = this.act = this.acts.shift() || null; if (a) { a.time = 0; a.step = 0; } }
    if (!a) { this.idle += dt; if (this.idle > 0.2) { this.idle = 0; think(this); } }
    else {
      a.time += dt;
      if (a.kind === "walk") {
        var dir = a.step ? a.dir : a.x >= this.x ? 1 : -1;
        if (a.step === 0) {
          var plan = this.stride(a.x);
          if (Math.abs(a.x - this.x) < 6 || !plan.steps) { this.act = null; }                 /* too near to be worth a step */
          else if (dir !== this.face) { this.acts.unshift(a); this.acts.unshift({ kind: "turn" }); this.act = null; }
          else { a.step = 1; a.dir = dir; a.t0 = this.t; a.x0 = this.x; if (!this.w) this.phase = this.rest[plan.from]; this.moving = true; this.pace = a.pace; }
        } else {
          /* she keeps going the way she set off until a rest moment, so left can run a little past nought */
          var full = (CYCLE * kEff) / (0.74 / this.pace), left = (a.x - this.x) * dir;
          this.speed = Math.min(this.speed + full * dt * 5, full);
          var stepd = this.speed * dt, before = this.phase;
          this.phase = (this.phase + stepd / (CYCLE * kEff)) % 1; this.x += dir * stepd;
          this.t = lerp(a.t0, a.t, ease(1 - Math.max(left, 0) / Math.max(Math.abs(a.x - a.x0), 1)));
          /* stop with one foot flat under its hip: the foot in the air comes down beside it, and nothing slides */
          var now = this.phase, wrap = now < before, mid = 0, next = 0;
          for (var ri = 0; ri < 2; ri++) { var rr = this.rest[ri]; if (wrap ? before < rr || now >= rr : before < rr && now >= rr) { mid = rr; next = (this.rest[1 - ri] - rr + 1) % 1; } }
          /* the two rest moments are not evenly spaced: take this one when it is nearer the spot she is going to than the next would be, or when the next would be past the edge of the hill */
          if (mid && (left <= next * CYCLE * kEff * 0.5 || pastEdge(this.x + dir * next * CYCLE * kEff, dir))) { this.phase = mid; this.speed = 0; this.moving = false; this.qv -= 1.1; this.act = null; }
        }
      } else if (a.kind === "turn") {
        /* the head goes first (the look-back drawing), then a small hop swaps the body round */
        if (a.step === 0) { this.setPose("look", 1.6); a.step = 1; }
        else if (a.step === 1 && a.time > 0.24) { a.step = 2; a.t1 = a.time; this.qv -= 2.2; }
        else if (a.step === 2) {
          var u = (a.time - a.t1) / 0.2; this.air = Math.sin(Math.PI * clamp(u, 0, 1)) * 34; this.flip = this.face * Math.cos(Math.PI * clamp(u, 0, 1));
          if (u >= 0.5 && this.pose === "look") { this.setPose("stand"); }
          if (u >= 1) { this.face = -this.face; this.flip = this.face; this.air = 0; this.qv += 2.4; this.phase = Math.abs(this.phase - this.rest[1]) < Math.abs(this.phase - this.rest[0]) ? this.rest[1] : this.rest[0]; this.act = null; }
        }
      } else if (a.kind === "wait") {
        if (a.time > a.d) this.act = null;
      } else if (a.kind === "pose") {
        if (a.step === 0) { this.setPose(a.p, a.kick == null ? 1.6 : a.kick); a.step = 1; }
        if (a.time > a.d) { if (!a.keep) this.setPose("stand", 1.2); this.act = null; }
      } else if (a.kind === "peck") {
        /* tip forward into the pecking drawing, bob at the ground, come back up */
        if (a.step === 0 && !a.faced) {
          a.faced = true;
          if (inTheWay(this, this.face) > inTheWay(this, -this.face)) { this.acts.unshift(a); this.acts.unshift({ kind: "turn" }); this.act = null; return; }
        }
        if (a.step === 0) { this.rotTo = 0.2; if (a.time > 0.13) { this.setPose("peck", 1.2); this.rot = -0.22; this.rotTo = 0; a.step = 1; a.n = a.n || 3; a.t1 = a.time + 0.25; } }
        else if (a.step === 1) {
          var tp = a.time - a.t1, per = 0.42, i = Math.floor(tp / per), f = (tp - i * per) / per;
          if (tp < 0) { /* settle */ }
          else if (i >= a.n) { a.step = 2; a.t1 = a.time; this.rotTo = -0.2; }
          else { if (a.i !== i) { a.i = i; this.qv += 1.3; } this.rot = f < 0.3 ? 0.2 * easeIn(f / 0.3) : 0.2 * (1 - easeOut((f - 0.3) / 0.7)); }
        } else if (a.time - a.t1 > 0.12) { this.setPose("stand", 1.3); this.rot = 0.16; this.rotTo = 0; this.act = null; }
      } else if (a.kind === "lay") {
        if (a.step === 0) { this.setPose("lay", 2.2); a.step = 1; this.sinceLay = 0; }
        else if (a.step === 1) { this.shake = Math.min(1, a.time / 0.9); if (a.time > 1.25) { a.step = 2; a.t1 = a.time; this.shake = 0; this.qv -= 4.2; this.lift = 1; spawnEgg(this); this.setPose("look", 0); } }
        else if (a.step === 2) { this.lift = Math.max(0, 1 - (a.time - a.t1) / 0.22); if (a.time - a.t1 > 1.15) { a.step = 3; a.t1 = a.time; this.setPose(this.kind === "hen" ? "proud" : "stand", 2); } }
        else if (a.time - a.t1 > (this.kind === "hen" ? 0.95 : 0.2)) { this.setPose("stand", 1.2); this.act = null; }
      }
    }
    /* how much of the walk shows: it eases in as she sets off and out as her last foot comes down */
    this.w = clamp(this.w + (this.moving ? dt : -dt) / SETTLE, 0, 1);
    /* springs: squash and stretch, the body's turn, and the pose's own leg length */
    var kq = 260, cq = 17; this.qv += (-kq * this.q - cq * this.qv) * dt; this.q += this.qv * dt * 0.06; this.q = clamp(this.q, -0.3, 0.3);
    this.rot += (this.rotTo - this.rot) * Math.min(1, dt * 16);
    this.hip += (this.hipTo - this.hip) * Math.min(1, dt * 12);
  };

  Hen.prototype.draw = function () {
    var k = this.k0 * depthScale(this.t), y = laneY(this.x, this.t), sl = slope(this.x) * 0.55 * this.face;
    var ph = this.phase, amp = ease(this.w), walk = amp > 0;
    /* body: lowest on each footfall, highest mid step; a small forward nod with it */
    var bobc = Math.cos(4 * Math.PI * ph);
    var hip = this.hip + amp * (-12 * bobc + 5) + this.lift * 34 + (this.pose === "stand" && !walk ? Math.sin(this.clock * 2.1) * 2.2 : 0);
    var q = this.q - amp * 0.022 * bobc, sy = 1 + q, sx = 1 - q * 0.75;
    var rot = this.rot + amp * (0.035 + 0.03 * Math.sin(4 * Math.PI * ph + 0.9)), skew = amp * 2.6 * Math.sin(4 * Math.PI * ph - 0.7);
    var jit = this.shake ? Math.sin(this.clock * 64) * 5 * this.shake : 0;
    this.el.style.transform = "translate(" + px(this.x) + "," + px(y) + ") rotate(" + (sl * 57.3).toFixed(2) + "deg)";
    this.el.style.zIndex = 20 + Math.round(this.t * 60);
    this.inn.style.transform = "translateY(" + px(-this.air * k) + ") scale(" + (k * this.flip).toFixed(4) + "," + k.toFixed(4) + ")";
    this.body.style.transform = "translate(" + px(jit) + "," + px(-hip) + ") rotate(" + (rot * 57.3).toFixed(2) + "deg) skewX(" + skew.toFixed(2) + "deg) scale(" + sx.toFixed(4) + "," + sy.toFixed(4) + ")";
    var sh = 1 - this.air / 120 - amp * 0.03 * bobc; this.shadow.style.transform = "translate(-50%,-50%) scale(" + (k * sh * 5.6).toFixed(3) + "," + (k * sh * 1.25).toFixed(3) + ")";
    /* Where a spot on the body drawing is now. The body tips, squashes and leans, and both legs must stay joined
       to it under her (Kanna, 1 Dec 2026, of a pecking hen: "Bent is ok but there is a disconnect do u see
       that??": the legs were joined to a level line that stayed put while the body tipped away from it). */
    var cr = Math.cos(rot), sr = Math.sin(rot), tk = Math.tan(skew * Math.PI / 180), shy = M[this.kind + "-stand"].hy;
    var spot = function (lx, ly) { var bx = lx * sx + ly * sy * tk, by = ly * sy; return [jit + bx * cr - by * sr, -hip + bx * sr + by * cr]; };
    /* Both legs hang from one level: the middle of her two hips. When the body tips (every bob of a peck), one hip
       dips and the other rises; joined each at its own hip, one leg went short and bowed while the other stretched
       straight, turn about, out of step with each other (Kanna, 1 Dec 2026: "check the sync of white chickens legs
       please all the movements"). From one level the two stay the same length and the same shape whenever both
       sneakers are on the ground. Each still follows the body sideways, and still starts hidden behind it. */
    var hips = [spot(-this.gap / 2, this.hy), spot(this.gap / 2, this.hy)], level = (hips[0][1] + hips[1][1]) / 2;
    for (var i = 0; i < 2; i++) {
      var home = (i ? 1 : -1) * this.gap / 2, f = { x: home, y: -(SHOE.sole - SHOE.jy), r: 0 }, c, gr = this.grip[i];
      if (walk) {
        var pi = (ph + (i ? 0.5 : 0)) % 1; c = footAt(pi, (i ? 1 : -1) * PATH);
        /* A planted sneaker stays on the spot of ground where it came down while she walks on over it, up the
           hill or down: the leg gives, the sneaker does not slide. In the air it lets go as it swings to the next spot. */
        var here = y + Math.sin(sl) * k * this.face * c.x;
        if (pi < DUTY) { if (gr.at == null) gr.at = here; gr.off = (gr.at - here) / (k * Math.cos(sl)); c.y += gr.off; }
        else { gr.at = null; c.y += gr.off * (1 - ease((pi - DUTY) / (1 - DUTY))); }
        f = { x: lerp(f.x, c.x, amp), y: lerp(f.y, c.y, amp), r: lerp(f.r, c.r, amp) };
      } else { gr.at = null; gr.off = 0; }
      if (this.air) { f = { x: f.x, y: f.y, r: f.r + 0.25 * Math.sin(Math.PI * this.air / 34) }; }
      /* The leg comes out of the body at the hip. A short leg bends less (BOW), so the squat's legs stay legs. */
      var at = hips[i], deep = Math.max(0, level - at[1]);
      var hx = at[0], hy = level, dx = f.x - hx, dy = f.y - hy, d = Math.sqrt(dx * dx + dy * dy) || 1;
      var rest = 256 + LEG - (SHOE.sole - SHOE.jy) + 9 - shy, sag = d < rest ? Math.min(Math.sqrt(0.375 * d * (rest - d)), 30, d * BOW) : 0;
      var nx = -dy / d, ny = dx / d; if (nx < 0) { nx = -nx; ny = -ny; }
      var cx = (hx + f.x) / 2 + nx * sag * 2, cy = (hy + f.y) / 2 + ny * sag * 2;
      /* It starts TUCK further back along its own line, hidden behind the body, so no gap can open at the top
         and it leaves the body in one smooth piece: a start straight above the hip put a knuckle there whenever the leg bent. */
      var tx = cx - hx, ty = cy - hy, tl = Math.sqrt(tx * tx + ty * ty) || 1, ix = hx - tx / tl * (TUCK + deep), iy = hy - ty / tl * (TUCK + deep);
      this.legs[i].setAttribute("d", "M" + ix.toFixed(1) + " " + iy.toFixed(1) + "L" + hx.toFixed(1) + " " + hy.toFixed(1) + "Q" + cx.toFixed(1) + " " + cy.toFixed(1) + " " + f.x.toFixed(1) + " " + f.y.toFixed(1));
      this.shoes[i].style.transform = "translate(" + px(f.x - SHOE.jx) + "," + px(f.y - SHOE.jy) + ") rotate(" + (f.r * 57.3).toFixed(2) + "deg)";
      this.feet[i] = f;      /* where each foot is now, for the checks that watch the legs */
    }
  };

  /* The rooster's patch: a hen never stops where she would cover him or stand tucked under his feet. */
  function onRooster(h, x, t) {
    var r = G.roo, sz = h.size * depthScale(t);
    return !!r && Math.abs(x - r.x) < r.s * 0.42 + sz * 0.42 && laneY(x, t) - sz < r.y + sz * 0.08;
  }
  /* How far apart two hens stand, in hen sizes: 1 or more means neither covers the other.
     Side by side they need most of a hen between them. One up the hill from the other is clear only with air between
     her sneakers and the head of the hen below: `low` is the lower hen as drawn, and she is about as tall as she is big,
     so TALL of her leaves a third of a hen of air (at 0.9 of a hen the upper one stood on the lower one's head). */
  function apart(x, y, ox, oy, s, low) { var dx = (x - ox) / (s * 0.95), dy = (y - oy) / Math.max(s * 0.9, low * TALL); return Math.sqrt(dx * dx + dy * dy); }
  /* A place to stop: clear of the other hens and of the rooster. A hen who is standing counts where she stands;
     a hen on her way counts only where she is going, because she will have left the spot she is passing
     (on a phone's narrow hill, counting both left no clear place, and a hen stopped half behind the other).
     It tries the spot she fancied, then looks right across the hill for the emptiest one. */
  function onHerWay(o) { return o.dest != null && ((o.act && o.act.kind === "walk") || o.acts.some(function (a) { return a.kind === "walk"; })); }
  function clearSpot(h, want, t) {
    var best = want, score = -1e9, N = 24, n, aim, x, te, y, i, o, s, d, near;
    for (n = 0; n <= N; n++) {
      /* each place is judged where she would really stop (landing) and at the depth she can reach by then */
      aim = n ? lerp(G.lo, G.hi, (n - 1 + rnd()) / N) : want; x = h.landing(aim); te = reach(h, x, t); y = laneY(x, te); near = 1;
      for (i = 0; i < S.hens.length; i++) {
        o = S.hens[i]; if (o === h) continue; s = Math.max(h.size, o.size);
        var mine = h.size * depthScale(te), oy = laneY(o.x, o.t), dt = o.destT == null ? o.t : o.destT, dy = o.dest != null ? laneY(o.dest, dt) : 0;
        d = onHerWay(o) ? 9 : apart(x, y, o.x, oy, s, y > oy ? mine : o.size * depthScale(o.t)); if (o.dest != null) d = Math.min(d, apart(x, y, o.dest, dy, s, y > dy ? mine : o.size * depthScale(dt)));
        if (d < near) near = d;
      }
      d = near * h.size - Math.abs(aim - want) * 0.05 - (onRooster(h, x, te) ? h.size * 4 : 0);
      if (d > score) { score = d; best = aim; }
    }
    return best;
  }
  /* Is something in the way of a peck to that side: the edge of the screen (2), another hen close by (1), or nothing (0)? */
  function inTheWay(h, dir) {
    if ((dir > 0 ? G.W - h.x : h.x - G.edge) < h.size * 0.8) return 2;
    var y = laneY(h.x, h.t);
    return S.hens.some(function (o) { var d = (o.x - h.x) * dir; return o !== h && d > 0 && d < h.size * 1.05 && Math.abs(laneY(o.x, o.t) - y) < h.size * 0.6; }) ? 1 : 0;
  }

  /* What a hen does next when she has nothing queued. */
  function think(h) {
    var r = rnd(), span = G.hi - G.lo;
    if (S.leaving) { h.then("wait", { d: rand(0.6, 1.4) }); return; }
    /* Every hen lays, and each lays her own colour: a brown hen a brown egg, the white hen a white one (spawnEgg).
       The white hen lays half as often as a brown one, so the row stays mostly brown, like the eggs the shop sells.
       S.layers counts her as half a hen, which keeps a row filling in the same time whoever is on the hill. */
    if (h.sinceLay > 7 * S.layers / S.hens.length * (h.kind === "hen" ? 1 : 2) && S.laid < PACK && r < 0.5 && !S.laying) { S.laying = true; h.then("lay"); h.then("wait", { d: rand(0.2, 0.6) }); return; }
    if (r < 0.62) {
      var x = clamp(h.x + rand(-0.5, 0.5) * span, G.lo, G.hi);
      if (Math.abs(x - h.x) < h.size * 0.5) x = clamp(h.x + (h.x > (G.lo + G.hi) / 2 ? -1 : 1) * h.size * rand(0.6, 1.3), G.lo, G.hi);
      var t = clamp(h.home + rand(-0.08, 0.08), G.tlo, G.thi); x = clearSpot(h, x, t);
      h.walkTo(x, t); if (rnd() < 0.6) h.then("peck", { n: 2 + Math.floor(rnd() * 3) }); else h.then("wait", { d: rand(0.4, 1.2) });
    } else if (r < 0.84) h.then("peck", { n: 2 + Math.floor(rnd() * 3) }).then("wait", { d: rand(0.3, 0.9) });
    else if (h.kind === "hen") h.then("pose", { p: rnd() < 0.5 ? "cluck" : "proud", d: rand(0.9, 1.4) }).then("wait", { d: rand(0.3, 0.8) });
    else h.then("pose", { p: "doze", d: rand(1.8, 3), kick: 0.8 }).then("wait", { d: rand(0.3, 0.8) });
  }

  /* ---------- eggs ---------- */
  function spawnEgg(h) {
    /* The egg is the colour of the hen that laid it (Kanna, 1 Dec 2026: "Why would white chicken given brown egg",
       then of the white hen: "is it giving white eggs or not it supposed to be right"). */
    var k = h.k0 * depthScale(h.t), e = { el: pic(EGG[h.kind], "farm-egg", G.stage), by: h.kind, slot: S.laid++, state: "pop", time: 0 };
    e.x = h.x - h.face * 330 * k; e.y = laneY(h.x, h.t) - 150 * k; e.vx = -h.face * 70 * G.u; e.vy = -250 * G.u; e.rot = 0; e.s = 0; e.q = 0; e.wob = 0; e.wt = 9; e.t0 = h.t; e.y0 = e.y;
    e.el.style.width = px(G.eggW); e.el.style.height = px(G.eggH); e.sh = el("i", "farm-egg-shadow", G.stage);
    S.eggs.push(e); S.laying = false;
  }
  function slotX(i) { return G.row0 + G.eggW / 2 + i * G.pitch; }
  function updateEgg(e, dt) {
    var half = G.eggH / 2, fy = G.floor - half, tx = slotX(e.slot);
    e.time += dt; e.wt += dt;
    if (e.state === "pop") {
      e.s = backOut(e.time / 0.22); e.vy += 1500 * G.u * dt; e.x += e.vx * dt; e.y += e.vy * dt;
      if (e.y >= fy && e.vy > 0) { e.y = fy; if (!e.bounced) { e.bounced = true; e.vy = -e.vy * 0.36; e.q = 0.2; } else { e.state = "roll"; e.x0 = e.x; e.turns = Math.max(1, Math.round(Math.abs(e.x - tx) / (Math.PI * G.eggH * 0.92))); e.v = 0; e.time = 0; } }
    } else if (e.state === "roll") {
      var dir = tx < e.x ? -1 : 1, left = Math.abs(tx - e.x), vmax = 250 * G.u, lim = Math.sqrt(2 * 420 * G.u * left) + 26 * G.u;
      /* never roll through the egg ahead */
      for (var i = 0; i < S.eggs.length; i++) { var o = S.eggs[i]; if (o !== e && o.slot < e.slot && o.state === "roll") lim = Math.min(lim, Math.max(Math.abs(o.x - e.x) - G.pitch, 0) * 5 + (o.v || 0)); }
      e.v = Math.min(e.v + 340 * G.u * dt, vmax, lim); e.x += dir * e.v * dt;
      var total = Math.abs(tx - e.x0) || 1, done = 1 - Math.abs(tx - e.x) / total; e.rot = dir * done * e.turns * 2 * Math.PI;
      e.y = G.floor - Math.sqrt(Math.pow(half * Math.cos(e.rot), 2) + Math.pow(G.eggW / 2 * Math.sin(e.rot), 2));
      if (left < 1.2 || (tx - e.x) * dir < 0) { e.x = tx; e.rot = 0; e.y = fy; e.state = "rest"; e.wob = 0.3 * -dir; e.wt = 0; S.settled++; var p = S.eggs.filter(function (o) { return o.slot === e.slot - 1 && o.state === "rest"; })[0]; if (p) { p.wob = 0.13 * -dir; p.wt = 0; } }
    } else if (e.state === "rest") {
      e.rot = e.wob * Math.exp(-5.5 * e.wt) * Math.cos(15 * e.wt);
      if (e.hop != null) { e.hop += dt; var hp = e.hop / 0.42; e.y = fy - (hp > 0 && hp < 1 ? Math.sin(Math.PI * hp) * G.hop : 0); if (hp >= 1 && !e.landed) { e.landed = true; e.q = 0.16; } }
    } else if (e.state === "leave") {
      if (e.time > 0) { e.v = (e.v || 0) + 620 * G.u * dt; e.x += G.out * e.v * dt; e.rot += G.out * e.v * dt / (half * 0.9); e.y = G.floor - Math.sqrt(Math.pow(half * Math.cos(e.rot), 2) + Math.pow(G.eggW / 2 * Math.sin(e.rot), 2)); }
      if (e.x < -G.eggW * 2 || e.x > G.W + G.eggW * 2) { e.gone = true; e.el.remove(); e.sh.remove(); }
    }
    e.q += (0 - e.q) * Math.min(1, dt * 11);
  }
  function drawEgg(e) {
    var s = e.s == null ? 1 : e.s;
    e.el.style.transform = "translate(" + px(e.x - G.eggW / 2) + "," + px(e.y - G.eggH / 2 + e.q * G.eggH * 0.5) + ") rotate(" + (e.rot * 57.3).toFixed(1) + "deg) scale(" + (s * (1 + e.q * 0.6)).toFixed(3) + "," + (s * (1 - e.q)).toFixed(3) + ")";
    /* on its way down the hill an egg passes behind the hens standing nearer the front */
    var fy = G.floor - G.eggH / 2, z = e.state === "pop" && !e.bounced ? String(21 + Math.round(lerp(e.t0, 1, clamp((e.y - e.y0) / Math.max(fy - e.y0, 1), 0, 1)) * 60)) : "";
    if (e.z !== z) { e.z = z; e.el.style.zIndex = z; }
    var lift = clamp((G.floor - G.eggH / 2 - e.y) / G.eggH, 0, 1.5);
    e.sh.style.transform = "translate(" + px(e.x) + "," + px(G.floor) + ") translate(-50%,-50%) scale(" + (G.eggW / 20 * s * (1 - lift * 0.4)).toFixed(3) + ")"; e.sh.style.opacity = (1 - lift / 1.5).toFixed(2);
  }

  /* ---------- the rooster on the fence ---------- */
  function Roo(size, x, y, face) {
    var me = this, st = M["roo-stand-full"]; this.k = size / st.ay; this.x = x; this.y = y; this.face = face; this.q = 0; this.qv = 0; this.clock = 0; this.hopT = -1;
    this.el = el("div", "fa farm-roo", G.back); this.inn = el("div", "fa-in", this.el); this.imgs = {}; this.pose = "stand"; this.acts = []; this.act = null; this.shake = 0;
    ["stand", "breath", "crow", "tired", "point"].forEach(function (p) {
      var m = M["roo-" + p + "-full"], i = pic("roo-" + p + "-full", "fa-pose", me.inn); i.style.width = m.w + "px"; i.style.height = m.h + "px"; i.style.left = -m.ax + "px"; i.style.top = -m.ay + "px";
      if (p !== "stand") i.style.visibility = "hidden"; me.imgs[p] = i;
    });
  }
  Roo.prototype.setPose = function (p, kick) { if (p !== this.pose) { this.imgs[this.pose].style.visibility = "hidden"; this.imgs[p].style.visibility = "visible"; this.pose = p; } this.qv += kick == null ? 1.8 : kick; };
  Roo.prototype.crow = function () { this.acts.push({ p: "breath", d: 0.62, kick: 2.4 }, { p: "crow", d: 1.45, kick: -4.6, shake: 1 }, { p: "tired", d: 0.9, kick: 2.6 }, { p: "stand", d: 0.1, kick: 1.6 }); };
  Roo.prototype.point = function () { this.acts.push({ p: "point", d: 2.4, kick: -2.2 }, { p: "stand", d: 0.1, kick: 1.6 }); };
  Roo.prototype.update = function (dt) {
    this.clock += dt;
    if (!this.act && this.acts.length) { this.act = this.acts.shift(); this.act.time = 0; this.setPose(this.act.p, this.act.kick); this.shake = this.act.shake || 0; }
    if (this.act) { this.act.time += dt; if (this.act.time > this.act.d) { this.act = null; this.shake = 0; } }
    this.qv += (-260 * this.q - 15 * this.qv) * dt; this.q = clamp(this.q + this.qv * dt * 0.06, -0.3, 0.3);
    if (this.hopT >= 0) this.hopT += dt;
  };
  Roo.prototype.draw = function () {
    var q = this.q + Math.sin(this.clock * 2) * 0.008, k = this.k, jit = this.shake ? Math.sin(this.clock * 58) * 7 * this.shake : 0;
    var up = this.hopT >= 0 && this.hopT < 0.5 ? (1 - backOut(this.hopT / 0.5)) * this.k * 2400 : (this.hopT < 0 ? this.k * 2400 : 0);
    this.el.style.transform = "translate(" + px(this.x) + "," + px(this.y + up) + ")";
    this.inn.style.transform = "scale(" + (k * this.face * (1 - q * 0.75)).toFixed(4) + "," + (k * (1 + q)).toFixed(4) + ") translateX(" + px(jit) + ")";
  };

  /* ---------- the scene ---------- */
  var S = { hens: [], eggs: [], laid: 0, settled: 0, laying: false, leaving: false, time: 0, roo: null, nextCrow: 26, layers: 1 };

  function place(img, wpx, x, bottom) { var r = img.naturalWidth ? img.naturalHeight / img.naturalWidth : +img.dataset.r; img.style.width = px(wpx); img.style.left = px(x - wpx / 2); img.style.top = px(bottom - wpx * r); return wpx * r; }

  /* The opening (the hill coming up, the farm standing up behind it, the hens setting off one by one) plays once in a page's
     life (Kanna, 1 Dec 2026: "fix it to load only once per page load"). On a tablet the browser's bars slide away as you scroll
     and back as you return; each slide is a new window height, and the scene used to be built again from the start every time,
     opening, hens, eggs and all. Built again after the opening has played, the scene is simply there, fitted to the new size,
     and the hens and the eggs carry on from where they were. */
  var OPENED = 1.6;      /* seconds of the scene's own clock: by now the opening has played */
  function fitKey() {    /* what the scene is fitted to: the picture's box and where the words sit in it */
    var r = root.getBoundingClientRect(), k = [Math.round(r.width), Math.round(r.height), root.clientHeight, window.matchMedia("(min-width: 901px)").matches ? 1 : 0];
    ["h1", ".hero-sub", ".hero-cta"].forEach(function (s) { var e = hero.querySelector(s), b = e ? e.getBoundingClientRect() : r; k.push(Math.round(b.left - r.left), Math.round(b.right - r.left), Math.round(b.top - r.top), Math.round(b.bottom - r.top)); });
    return k.join(",");
  }
  var fit = "";
  function restEgg(by, slot) {
    var g = G, e = { el: pic(EGG[by], "farm-egg", g.stage), by: by, sh: el("i", "farm-egg-shadow", g.stage), slot: slot, state: "rest", time: 0, x: slotX(slot), y: g.floor - g.eggH / 2, rot: 0, s: 1, q: 0, wob: 0, wt: 9 };
    e.el.style.width = px(g.eggW); e.el.style.height = px(g.eggH); S.eggs.push(e); drawEgg(e);
  }

  function build() {
    var was = G, keep = null;
    if (was && !reduce && S.time > OPENED) {
      keep = { time: S.time, nextCrow: S.leaving ? S.time + 30 : S.nextCrow, laid: S.leaving ? 0 : S.laid,
        /* each hen's place, as a share of the hill she may walk; each egg goes to its place in the row (a full row on its way out has gone) */
        hens: S.hens.map(function (h) {
          var sx = Math.max(was.hi - was.lo, 1), st = Math.max(was.thi - was.tlo, 0.01);
          return { kind: h.kind, u: (h.x - was.lo) / sx, v: (h.t - was.tlo) / st, face: h.face, sinceLay: h.sinceLay, to: onHerWay(h) ? [(h.dest - was.lo) / sx, ((h.destT == null ? h.t : h.destT) - was.tlo) / st] : null };
        }),
        eggs: S.leaving ? [] : S.eggs.filter(function (e) { return !e.gone && e.state !== "leave"; }).map(function (e) { return { by: e.by, slot: e.slot }; }) };
    }
    timers.length = 0;
    G = measure(); var g = G, hen = g.hen; fit = fitKey();
    while (root.firstChild) root.removeChild(root.firstChild); root.classList.toggle("is-wide", g.wide);
    g.sky = el("div", "farm-sky", root); g.back = el("div", "farm-back", root);
    var hill = el("i", "farm-hill", root); hill.style.cssText = "left:" + px(g.cx - g.R) + ";top:" + px(g.cy - g.R) + ";width:" + px(2 * g.R) + ";height:" + px(2 * g.R);
    g.stage = el("div", "farm-stage", root);
    /* the farm on the skyline, sunk a little behind the hill; on a phone it is small and far off, clear of the words */
    var bw, bx, tw, tx, th, fw = 0, fx = 0, rooX, rooY, rooS, rooFace, pieces = [];
    if (g.wide) {
      /* left to right: the fence the rooster stands on, the windmill, and the barn running off the edge */
      var room = Math.max(g.py - 8, 60), start = g.lo - hen * 0.32, span = g.W - start;
      fw = Math.min(hen * 0.98, span * 0.34); fx = start + fw / 2;
      tw = Math.min(hen * 0.62, room * 0.42, span * 0.2); tx = start + fw + tw * 0.62;
      bw = Math.min(hen * 1.62, room * 1.04); bx = Math.max(tx + tw * 0.62 + bw / 2, g.W - bw * 0.14);
    } else {
      bx = g.W * 0.86; bw = clamp((ground(bx) - g.skyTop) / 0.9, 30, hen * 0.95);
      tx = g.W * 0.56; tw = clamp((ground(tx) - g.skyTop) / 2.36, 14, hen * 0.4);
    }
    var barn = pic("barn", "farm-piece", g.back); barn.dataset.r = 815 / 879; place(barn, bw, bx, ground(bx) + bw * 0.07);
    var tower = pic("tower", "farm-piece", g.back); tower.dataset.r = 829 / 419; th = place(tower, tw, tx, ground(tx) + tw * 0.14);
    var wheel = el("div", "farm-wheel", g.back), ww = tw * 1.16; wheel.style.cssText = "width:" + px(ww) + ";height:" + px(ww) + ";left:" + px(tx - ww / 2) + ";top:" + px(ground(tx) + tw * 0.14 - th - ww * 0.36); var spin = pic("wheel", "", wheel);
    if (keep) spin.style.animationDelay = (-(keep.time % 8)).toFixed(2) + "s";      /* the wheel and the cloud carry on from where they were in their own slow loops */
    pieces = [barn, tower, wheel];
    if (g.wide) {
      /* the fence runs up the slope, and the rooster stands on its lower post */
      var ga = ground(fx - fw / 2), gb = ground(fx + fw / 2), tilt = clamp(Math.atan2(gb - ga, fw), -0.36, 0.36), fy = (ga + gb) / 2 + fw * 0.07;
      var fence = pic("fence", "farm-piece", g.back); fence.dataset.r = 319 / 700; var fh = place(fence, fw, fx, fy); pieces.push(fence);
      fence.style.transformOrigin = "50% 100%"; fence.style.rotate = tilt.toFixed(4) + "rad";
      var dx = -fw * 0.433, dy = -fh * 0.965;      /* the top of the fence's left post, as drawn */
      rooX = fx + dx * Math.cos(tilt) - dy * Math.sin(tilt); rooY = fy + dx * Math.sin(tilt) + dy * Math.cos(tilt); rooS = hen * 1.04; rooFace = -1;
      /* The one cloud floats in the open sky between the windmill and the barn, level with the farm's skyline: clear of the wheel, of
         the barn's roof and of the menu above, and it stays with the farm when the sky is tall (a tablet held upright). */
      var cloud = pic("cloud", "farm-cloud", g.sky), cw = hen * CLOUD, ch = cw * 277 / 520, bh = bw * 815 / 879;
      var wheelTop = ground(tx) + tw * 0.14 - th - ww * 0.36, barnTop = ground(bx) + bw * 0.07 - bh, sky = Math.min(wheelTop, barnTop);
      var cx = Math.min((tx + ww / 2 + bx) / 2, g.W - cw * 0.65), rf = clamp((cx + cw / 2 - (bx - bw / 2)) / bw, 0.05, 0.5);
      var roof = barnTop + bh * (rf < 0.175 ? 0.2 + (0.175 - rf) * 2 : 0.015 + (0.5 - rf) * 0.56);      /* the barn's roof under the cloud's barn-side end, as drawn */
      var cb = Math.min(sky - clamp(sky - ch * 1.6, 0, ch * 0.9), roof - cw * 0.3);                       /* the cloud's underside: the more sky, the higher it floats */
      if (cx - cw / 2 < tx + ww / 2 + cw * 0.15) cb = Math.min(cb, wheelTop - cw * 0.3);                   /* no room beside the wheel: then well above it */
      cloud.style.width = px(cw); cloud.style.left = px(cx - cw / 2); cloud.style.top = px(Math.max(cb - ch, g.H * 0.025));
      if (keep) cloud.style.animationDelay = (-(keep.time % 96)).toFixed(2) + "s";
    } else {
      rooX = hen * 0.4; rooS = clamp(ground(rooX) - g.skyTop - 2, 30, hen * 0.8); rooY = ground(rooX) + rooS * 0.03; rooFace = 1;
    }
    pieces.forEach(function (p, i) { p.style.setProperty("--d", (0.22 + i * 0.12) + "s"); });
    /* the cast */
    S.hens = []; S.eggs = []; S.laid = 0; S.settled = 0; S.laying = false; S.leaving = false; S.time = 0; S.nextCrow = 26;
    S.roo = new Roo(rooS, rooX, rooY, rooFace); g.roo = { x: rooX, y: rooY, s: rooS };
    if (keep) { S.time = keep.time; S.nextCrow = keep.nextCrow; S.roo.hopT = 9; }      /* the rooster is on his post already */
    var cast = g.wide ? [["hen", 1, 0.56, 0.86], ["wen", 0.84, 0.24, 0.42], ["hen", 0.8, 0.88, 0.06]] : [["hen", 1, 0.7, 0.8], ["wen", 0.86, 0.3, 0.2]].concat(g.W >= 600 ? [["hen", 0.8, 0.52, 0.5]] : []);
    if ((g.hi - g.lo) / hen < 2) cast.length = 2;      /* a narrow hill: two hens, so they are not on top of each other */
    S.layers = cast.reduce(function (n, c) { return n + (c[0] === "hen" ? 1 : 0.5); }, 0);
    cast.forEach(function (c, i) {
      /* the hens come up with the hill, already on it, then set off one after another */
      var old = keep && keep.hens[i] && keep.hens[i].kind === c[0] ? keep.hens[i] : null, home = lerp(g.tlo, g.thi, c[3]);
      var x = lerp(g.lo, g.hi, old ? clamp(old.u, 0, 1) : c[2]), h = new Hen(c[0], hen * c[1], x, old ? lerp(g.tlo, g.thi, clamp(old.v, 0, 1)) : home, old ? old.face : i === 1 ? 1 : -1); h.home = home;
      if (old) { h.sinceLay = old.sinceLay; h.going = old.to; }
      if (!reduce && !keep) h.then("wait", { d: 1.1 + i * 0.7 });
      S.hens.push(h);
    });
    if (keep) {
      keep.eggs.forEach(function (e) { restEgg(e.by, e.slot); }); S.laid = keep.laid; S.settled = keep.eggs.length;
      /* a hen who was on her way walks on to where she was going; one who now stands too close to another, or under the rooster
         (the hill is another shape), moves to a clear spot at once; the rest stand a moment and carry on */
      S.hens.forEach(function (h, i) {
        var y = laneY(h.x, h.t), mine = h.size * depthScale(h.t);
        var crowded = onRooster(h, h.x, h.t) || S.hens.some(function (o, j) { var oy = laneY(o.x, o.t); return j < i && apart(h.x, y, o.x, oy, Math.max(h.size, o.size), y > oy ? mine : o.size * depthScale(o.t)) < 1; });
        if (h.going) h.walkTo(lerp(g.lo, g.hi, clamp(h.going[0], 0, 1)), lerp(g.tlo, g.thi, clamp(h.going[1], 0, 1)));
        else if (crowded) h.walkTo(clearSpot(h, h.x, h.t), h.t);
        else h.then("wait", { d: 0.3 + i * 0.3 });
        h.going = null;
      });
    }
    if (reduce) {
      /* motion turned off: a still picture, with a few eggs already in the row */
      S.roo.hopT = 9; root.classList.add("is-still");
      for (var n = 0; n < 6; n++) restEgg(n === 3 ? "wen" : "hen", S.laid++);
    } else { root.classList.remove("is-still"); }
    root.classList.toggle("is-in", !keep);
    S.hens.forEach(function (h) { h.draw(); }); S.roo.draw();
  }

  function finale() {
    S.leaving = true; S.roo.crow();
    var rest = S.eggs.filter(function (e) { return e.state === "rest"; }).sort(function (a, b) { return a.slot - b.slot; });
    rest.forEach(function (e, i) { e.hop = -1.1 - i * 0.055; e.landed = false; });
    setTimer(1.1 + PACK * 0.055 + 0.9, function () { rest.forEach(function (e, i) { e.state = "leave"; e.time = -(G.out < 0 ? i : rest.length - 1 - i) * 0.07; e.v = 0; }); });      /* the egg nearest the way out goes first */
    setTimer(1.1 + PACK * 0.055 + 0.9 + PACK * 0.07 + 2.2, function () { S.laid = 0; S.settled = 0; S.leaving = false; S.nextCrow = S.time + 30; });
  }
  var timers = [];
  function setTimer(d, fn) { timers.push({ at: S.time + d, fn: fn }); }

  function tick(dt) {
    S.time += dt;
    for (var i = timers.length - 1; i >= 0; i--) if (S.time >= timers[i].at) { var t = timers.splice(i, 1)[0]; t.fn(); }
    S.hens.forEach(function (h) { h.update(dt); h.draw(); });
    S.eggs.forEach(function (e) { updateEgg(e, dt); if (!e.gone) drawEgg(e); });
    S.eggs = S.eggs.filter(function (e) { return !e.gone; });
    var r = S.roo; if (r.hopT < 0 && S.time > 0.95) { r.hopT = 0; r.qv -= 3; setTimer(0.75, function () { r.crow(); }); setTimer(7.5, function () { r.point(); }); }
    if (!S.leaving && S.settled >= PACK) { S.settled = 0; setTimer(0.9, finale); }
    if (!S.leaving && S.time > S.nextCrow && !r.act) { S.nextCrow = S.time + rand(24, 36); if (rnd() < 0.5) r.crow(); else r.point(); }
    r.update(dt); r.draw();
  }

  var raf = 0, last = 0, seen = true, shown = true;
  function frame(now) {
    raf = 0; var dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (dt > 0) tick(dt);
    if (seen && shown) raf = requestAnimationFrame(frame);
  }
  function wake() { root.classList.toggle("is-asleep", !(seen && shown)); if (seen && shown && !raf && !reduce) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  /* Nothing shows until every drawing has arrived, so the farm never comes up in pieces.
     If one fails to load, the page simply stays as it is without the art. */
  function preload(done) {
    var names = Object.keys(M).concat(["shoe", "egg", "egg-white", "barn", "tower", "wheel"], window.matchMedia("(min-width: 901px)").matches ? ["fence", "cloud"] : []);
    var left = names.length, bad = false;
    names.forEach(function (n) {
      var i = new Image(); i.onload = function () { if (--left === 0 && !bad) done(); }; i.onerror = function () { bad = true; }; i.src = BASE + n + ".webp" + V;
    });
  }
  function start() { preload(begin); }
  function begin() {
    build();
    if (reduce) return;
    if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; wake(); }).observe(root);
    document.addEventListener("visibilitychange", function () { shown = !document.hidden; wake(); });
    wake();
  }
  /* Fit the scene again when the window changes, but only if the picture's box or the words in it really moved: the first
     screen keeps its size while a tablet's or a phone's bars slide (svh in the stylesheet), so a slide changes nothing here.
     (On a phone a change of height alone is not even looked at.) */
  var lastW = window.innerWidth, rt = 0;
  window.addEventListener("resize", function () {
    if (window.innerWidth === lastW && !window.matchMedia("(min-width: 901px)").matches) return;
    lastW = window.innerWidth; clearTimeout(rt); rt = setTimeout(function () { if (fitKey() !== fit) build(); }, 180);
  });
  root.farm = { state: S, geo: function () { return G; }, rebuild: build };
  if (document.fonts && document.fonts.ready && document.fonts.status !== "loaded") { var go = false, once = function () { if (!go) { go = true; start(); } }; document.fonts.ready.then(once); setTimeout(once, 900); }
  else start();
})();
