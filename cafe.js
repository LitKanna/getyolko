/* The café: the moving picture on the cafés page's first screen (5 Dec 2026).
   Kanna, of the cafés page: "just like main page i want an art work on the page of cafes the beginning".
   A café front in the Egg Crew's hand: a delivery egg wheels a trolley of two boxes to the café door,
   the door swings open and the boxes hop inside, the door shuts, and he wheels the empty trolley away
   for the next load. In the window the chef tosses an egg in his pan; by the table outside the waiter
   stands with two plates. Decoration only (aria-hidden): no words and no price on the art, and the
   café is a drawing, never anyone's real café.
   The drawings are flat pictures in assets/cafe/. The delivery egg is his body and trolley on two legs
   drawn here, ending in sneaker pictures, as the home page farm's hens are (farm.js), so his feet stay
   planted while he walks. No library, no network calls. */
(function () {
  "use strict";
  var root = document.querySelector("[data-cafe]");
  if (!root || root.cafe) return;
  var hero = root.closest(".hero") || root.parentNode;
  var BASE = "assets/cafe/", V = "?v=1";
  var INK = "#14120e";

  /* Sizes in each drawing's own pixels (the project files' art/parts/scene.json). These numbers belong to the
     pictures: change both together.
     The café front: its whole size, the ground line it stands on (base), the open shop window and the doorway
     (x, y, w, h). The door is its own picture and fills the doorway exactly. */
  var F = { w: 2336, h: 1599, base: 1590, win: [283, 620, 1052, 625], door: [1606, 616, 384, 908] };
  /* The chef in the window (Egg Crew big 52) and the egg he tosses: where the egg lies in his pan, and the spot
     in his hand his pan turns about. The waiter (cool 52), the table and its two chairs stand on their foot line. */
  var CHEF = { w: 1485, h: 1600, egg: [175, 548], hand: [318, 690] }, EGG = { w: 370, h: 230 };
  var WAITER = { w: 1541, h: 1600, foot: 1573 };
  var TABLE = { w: 937, h: 1153, foot: 1143 }, CHAIR = { w: 760, h: 1294, foot: 1284 };
  var CHAIR_DX = 827;      /* each chair's middle from the table's middle, as drawn together */
  /* The delivery egg (Egg Crew big 50, the trolley), drawn facing right: (ox, oy) is the ground midway under his
     feet, wheel the ground under the trolley's near wheel, which is nearer to us than his feet. HIPS: where each
     leg goes into the body, from (ox, oy). The two boxes: their boxes in the drawing (x0, y0, x1, y1). */
  var WK = { w: 1600, h: 1491, ox: 440, oy: 1372, wheel: 1467 };
  var HIPS = [[-125, -409], [125, -385]];
  var BOXES = [{ n: "box-top", b: [921, 591, 1465, 1002] }, { n: "box-bottom", b: [969, 886, 1553, 1326] }];
  /* The sneaker, toe to the right, as drawn on this pose: where the leg goes in (jx, jy), the points of heel and
     toe it rocks on, and its sole. It is worn at SHOE_K of that size, so his two sneakers keep clear of each other. */
  var SHOE_K = 0.85, SHOE = { w: 352, h: 239, jx: 119, jy: 20, heel: 70, toe: 290, sole: 236 };
  Object.keys(SHOE).forEach(function (k) { SHOE[k] *= SHOE_K; });
  var LEG_W = 50, TUCK = 46;
  /* The walk, in the drawing's pixels. He leans into the trolley as drawn: his back foot behind him and his front
     foot ahead, and he walks in short steps that never pass each other (HOME is where each foot stands, and the
     middle of its steps), so his legs never cross and one sneaker never lands on the other (the farm's rule,
     Kanna, 1 Dec 2026). The front sneaker stays clear of the trolley's wheel. STRIDE: one step's length, DUTY:
     the part of a step a foot is on the ground, LIFT: how high it lifts. A walk starts and ends on a rest
     moment (one foot flat on its spot, the other passing over its own in the air), so nothing slides when he stops. */
  var STRIDE = 130, DUTY = 0.56, CYCLE = STRIDE / DUTY, LIFT = 54, HOME = [-250, 130], REST = DUTY / 2;
  var SPEED = 1.7;         /* walking speed, in steps a second */
  var STOP_DX = (BOXES[0].b[0] + BOXES[1].b[2]) / 2 - WK.ox;   /* where he stops: his boxes in front of the door */
  var STOP_R = 330;
  var UNDER_R = 112;       /* how far his wheel and shadow reach below his feet */        /* his right side (or his shadow's) when he faces the door, from where he stands */
  var TILT = 0.21;         /* how far the boxes lean back with the trolley, as drawn (radians) */

  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(t) { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); }
  function easeIn(t) { t = clamp(t, 0, 1); return t * t; }
  function easeOut(t) { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t); }
  function el(tag, cls, parent) { var e = document.createElement(tag); if (cls) e.className = cls; if (parent) parent.appendChild(e); return e; }
  function pic(name, cls, parent) { var i = el("img", cls, parent); i.alt = ""; i.draggable = false; i.decoding = "async"; i.src = BASE + name + ".webp" + V; return i; }
  function px(n) { return (Math.round(n * 100) / 100) + "px"; }
  function box(e, x, y, w, h) { e.style.left = px(x); e.style.top = px(y); e.style.width = px(w); e.style.height = px(h); }

  var G = null, S = { time: 0 };

  /* Where everything goes. The words keep the left of a wide screen and the café stands on the right, its door
     clear of the edge; on a phone the café stands between the line under the heading and the buttons. The
     pavement runs along the bottom; the café's wall stands on its back edge. */
  function measure() {
    var r = root.getBoundingClientRect(), W = r.width, H = r.height, wide = window.matchMedia("(min-width: 901px)").matches;
    var at = function (s) { var e = hero.querySelector(s), b = e ? e.getBoundingClientRect() : null; return b ? { l: b.left - r.left, r: b.right - r.left, t: b.top - r.top, b: b.bottom - r.top } : null; };
    var h1 = at("h1"), sub = at(".hero-sub"), cta = at(".hero-cta");
    var g = { W: W, H: H, wide: wide, waiter: false };
    if (wide) {
      var words = Math.max(h1 ? h1.r : 0, sub ? sub.r : 0, cta ? cta.r : 0);
      g.pave = clamp(H * 0.11, 38, 92); g.base = H - g.pave;
      var avail = W * 0.975 - words - Math.max(W * 0.025, 24), cap = (g.base - Math.max(H * 0.1, 40)) * F.w / F.h;
      var withWaiter = avail / 1.42;
      if (H > W * 1.05 && cta) {
        /* a tablet stood upright: the room is under the buttons, across the screen, not beside the words */
        g.fw = Math.min(W * 0.78, (g.base - cta.b - Math.max(H * 0.05, 40)) * F.w / F.h);
      } else if (withWaiter >= cap * 0.78) { g.fw = Math.min(withWaiter, cap); g.waiter = true; }
      else g.fw = Math.min(avail / 1.08, cap);
      g.fx = W * 0.975 - g.fw;
    } else {
      /* as big as the room between the words and the buttons allows: wider than a narrow phone, then the
         window's left end runs off the screen, never the delivery egg where he stops beside the door (his
         right side, and his shadow's, is STOP_R of his drawing pixels right of where he stands) */
      var top = sub ? sub.b + 18 : H * 0.4, bottom = cta ? cta.t - 12 : H - 60;
      g.base = bottom; g.pave = H - bottom;
      g.fw = Math.min(W * (W < 600 ? 1.25 : 0.92), Math.max(bottom - top, 60) * F.w / F.h);   /* a tablet shows all of it */
      var gs = g.fw / F.w, reach = (F.door[0] + F.door[2] / 2) * gs + (STOP_DX + STOP_R) * gs * 0.5;
      g.fx = Math.min((W - g.fw) / 2, W - 6 - reach);
      /* his trolley's wheel and his shadow reach UNDER_R of his drawing pixels below his feet: lift the
         pavement's edge so they pass clear of the buttons */
      if (cta) { g.base = Math.min(bottom, cta.t - 6 - UNDER_R * gs * 0.5); g.pave = H - g.base; }
    }
    g.s = g.fw / F.w; g.fh = F.h * g.s; g.fy = g.base - F.base * g.s;
    g.k = g.s * 0.5;                                   /* the delivery egg's drawing pixels to the screen's */
    g.walkY = g.base + (wide ? g.pave * 0.3 : 1);      /* the ground under his feet: on the pavement, in front of the wall */
    g.doorX = g.fx + (F.door[0] + F.door[2] / 2) * g.s;
    return g;
  }

  /* ---- The delivery egg ---- */
  function Walker(g) {
    var me = this; this.k = g.k; this.x = g.W + 1300 * g.k; this.y = g.walkY; this.face = -1; this.flip = -1; this.air = 0;
    this.phase = REST; this.w = 0; this.full = true; this.state = "away"; this.t = 0;
    this.el = el("div", "cf-walker", G.stage); this.under = el("div", "cf-in", this.el); el("i", "cf-shadow", this.under); this.inn = el("div", "cf-in", this.el);
    var ns = "http://www.w3.org/2000/svg"; this.svg = document.createElementNS(ns, "svg"); this.svg.setAttribute("class", "cf-legs");
    this.svg.setAttribute("viewBox", "-800 -900 1600 1000"); this.inn.appendChild(this.svg);
    this.legs = [0, 1].map(function () {
      var p = document.createElementNS(ns, "path"); p.setAttribute("fill", "none"); p.setAttribute("stroke", INK); p.setAttribute("stroke-width", LEG_W);
      p.setAttribute("stroke-linecap", "round"); p.setAttribute("stroke-linejoin", "round"); me.svg.appendChild(p); return p;
    });
    this.shoes = [0, 1].map(function () { var s = pic("shoe", "cf-shoe", me.inn); s.style.width = SHOE.w + "px"; s.style.height = SHOE.h + "px"; s.style.transformOrigin = SHOE.jx + "px " + SHOE.jy + "px"; return s; });
    this.bodies = { full: pic("walker-full", "cf-body", this.inn), empty: pic("walker-empty", "cf-body", this.inn) };
    ["full", "empty"].forEach(function (n) { var b = me.bodies[n]; box(b, -WK.ox, -WK.oy, WK.w, WK.h); });
    this.setFull(true);
    this.feet = [{ x: HOME[0], y: -(SHOE.sole - SHOE.jy), r: 0 }, { x: HOME[1], y: -(SHOE.sole - SHOE.jy), r: 0 }];
  }
  Walker.prototype.setFull = function (on) { this.full = on; this.bodies.full.style.visibility = on ? "visible" : "hidden"; this.bodies.empty.style.visibility = on ? "hidden" : "visible"; };
  /* One foot of the walk, as on the farm: p runs 0..1, planted for the first DUTY of it (heel down first, then
     flat, then up on the toe), then swung forward through the air. Returns the ankle and the sneaker's turn. */
  function footAt(p, home) {
    var jx = SHOE.jx, up = SHOE.sole - SHOE.jy, a, s, c, X;
    if (p < DUTY) {
      X = home + STRIDE / 2 - STRIDE * (p / DUTY);
      if (p < 0.07) { a = -0.24 * (1 - p / 0.07); s = Math.sin(a); c = Math.cos(a); var hx = X + SHOE.heel - jx, dx = jx - SHOE.heel; return { x: hx + dx * c + up * s, y: dx * s - up * c, r: a }; }
      if (p > 0.38) { a = 0.42 * easeIn((p - 0.38) / (DUTY - 0.38)); s = Math.sin(a); c = Math.cos(a); var tx = X + SHOE.toe - jx, d2 = jx - SHOE.toe; return { x: tx + d2 * c + up * s, y: d2 * s - up * c, r: a }; }
      return { x: X, y: -up, r: 0 };
    }
    var q = (p - DUTY) / (1 - DUTY), from = footAt(DUTY - 1e-6, home), to = footAt(0, home), e = ease(q);
    return { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - LIFT * Math.sin(Math.PI * Math.pow(q, 0.85)), r: lerp(from.r, to.r, ease(q * 1.15)) };
  }
  /* A walk to x. Its length is a whole number of half steps, so he sets off and stops on a rest moment. */
  Walker.prototype.walk = function (to, exact) {
    var half = CYCLE * this.k / 2, d = to - this.x;
    if (exact) { var n = Math.max(1, Math.round(Math.abs(d) / half)); this.from = to - (d < 0 ? -1 : 1) * n * half; this.x = this.from; d = to - this.x; }
    this.from = this.x; this.to = to; this.dir = d < 0 ? -1 : 1; this.v = 0; this.moving = true;
  };
  Walker.prototype.update = function (dt) {
    if (this.moving) {
      var full = SPEED * CYCLE * this.k, left = (this.to - this.x) * this.dir;
      /* gentle start, gentle stop: the speed never runs ahead of what is left to go */
      this.v = Math.min(this.v + full * dt * 2.2, full, Math.sqrt(2 * full * 1.6 * Math.max(left, 0)) + full * 0.06);
      var step = Math.min(this.v * dt, Math.max(left, 0));
      this.x += this.dir * step;
      /* the feet keep time with the ground he covers, never with the clock, so a planted sneaker does not slide */
      this.phase = (this.phase + step / (CYCLE * this.k)) % 1;
      if (left - step <= 0.01) { this.x = this.to; this.moving = false; this.phase = Math.abs(this.phase - REST) < 0.25 || Math.abs(this.phase - REST - 1) < 0.25 ? REST : (REST + 0.5) % 1; }
    }
    this.w = clamp(this.w + (this.moving ? dt : -dt) / 0.18, 0, 1);
  };
  Walker.prototype.draw = function () {
    var k = this.k, amp = ease(this.w), walk = amp > 0, ph = this.phase;
    this.el.style.transform = "translate(" + px(this.x) + "," + px(this.y) + ")";
    this.inn.style.transform = "translateY(" + px(-this.air * k) + ") scale(" + (k * this.flip).toFixed(4) + "," + k.toFixed(4) + ")";
    this.under.style.transform = "scale(" + (k * this.flip).toFixed(4) + "," + k.toFixed(4) + ")";      /* his shadow stays on the ground when he hops */
    for (var i = 0; i < 2; i++) {
      var f = { x: HOME[i], y: -(SHOE.sole - SHOE.jy), r: 0 };
      if (walk) { var c = footAt((ph + (i ? 0.5 : 0)) % 1, HOME[i]); f = { x: lerp(f.x, c.x, amp), y: lerp(f.y, c.y, amp), r: lerp(f.r, c.r, amp) }; }
      if (this.air) f.r += 0.2 * Math.sin(Math.PI * Math.min(this.air / 40, 1));
      /* the leg: out of the body at the hip (starting TUCK further up, hidden behind it), a gentle bow forward at the knee */
      var hx = HIPS[i][0], hy = HIPS[i][1], dx = f.x - hx, dy = f.y - hy, d = Math.sqrt(dx * dx + dy * dy) || 1;
      var rest = -HIPS[i][1] - (SHOE.sole - SHOE.jy) + 14, sag = d < rest ? Math.min(Math.sqrt(0.4 * d * (rest - d)), 34) : 0;
      var nx = -dy / d, ny = dx / d; if (nx < 0) { nx = -nx; ny = -ny; }
      var cx = (hx + f.x) / 2 + nx * sag * 2, cy = (hy + f.y) / 2 + ny * sag * 2;
      var tx = cx - hx, ty = cy - hy, tl = Math.sqrt(tx * tx + ty * ty) || 1, ix = hx - tx / tl * TUCK, iy = hy - ty / tl * TUCK;
      this.legs[i].setAttribute("d", "M" + ix.toFixed(1) + " " + iy.toFixed(1) + "L" + hx.toFixed(1) + " " + hy.toFixed(1) + "Q" + cx.toFixed(1) + " " + cy.toFixed(1) + " " + f.x.toFixed(1) + " " + f.y.toFixed(1));
      this.shoes[i].style.transform = "translate(" + px(f.x - SHOE.jx) + "," + px(f.y - SHOE.jy) + ") rotate(" + (f.r * 57.3).toFixed(2) + "deg)";
      this.feet[i] = f;
    }
  };

  /* ---- A box hopping off the trolley and in through the door ---- */
  function Box(b, w) {
    var g = G, k = w.k, cx = (b.b[0] + b.b[2]) / 2 - WK.ox, cy = (b.b[1] + b.b[3]) / 2 - WK.oy;
    this.w = (b.b[2] - b.b[0]) * k; this.h = (b.b[3] - b.b[1]) * k; this.face = w.face;
    this.x0 = w.x + w.face * cx * k; this.y0 = w.y + cy * k;
    /* it lands inside the doorway, on the floor just past the step, upright and a little further off */
    this.x1 = g.doorX + w.face * (b.n === "box-top" ? 0.12 : -0.12) * F.door[2] * g.s; this.y1 = g.fy + (F.door[1] + F.door[3]) * g.s - this.h * 0.36;
    this.el = pic(b.n, "cf-box", g.fly); this.el.style.width = px(this.w); this.el.style.height = px(this.h);
    this.t = 0; this.inside = false; this.done = false; this.draw();
  }
  Box.prototype.update = function (dt) {
    this.t += dt; var T = 0.78;
    if (!this.inside && this.t > T * 0.5) { this.inside = true; G.doorway.appendChild(this.el); }      /* past the top of its hop it is through the door, behind the frame */
    if (this.t > T + 0.35) { this.done = true; this.el.remove(); }
  };
  Box.prototype.draw = function () {
    var T = 0.78, u = clamp(this.t / T, 0, 1), e = ease(u);
    var x = lerp(this.x0, this.x1, e), y = lerp(this.y0, this.y1, e) - Math.sin(Math.PI * u) * this.h * 1.05;
    var rot = this.face * TILT * ease(u * 1.6), s = lerp(1, 0.84, ease(u * 1.4));
    var gone = clamp((this.t - T) / 0.35, 0, 1), sIn = s * (1 - 0.3 * gone);
    var ox = 0, oy = 0;
    if (this.inside) { ox = G.doorRect[0]; oy = G.doorRect[1]; }
    this.el.style.opacity = (1 - gone).toFixed(3);
    this.el.style.transform = "translate(" + px(x - ox - this.w / 2) + "," + px(y + gone * this.h * 0.05 - oy - this.h / 2) + ") rotate(" + (rot * 57.3).toFixed(2) + "deg) scale(" + (sIn * this.face).toFixed(4) + "," + sIn.toFixed(4) + ")";
  };

  /* ---- The scene ---- */
  function build() {
    G = measure(); var g = G; fit = fitKey(); timers.length = 0;
    while (root.firstChild) root.removeChild(root.firstChild);
    root.classList.toggle("is-wide", g.wide);
    var pave = el("i", "cf-pave", root); pave.style.top = px(g.base);
    /* the café front: the rooms you see through its window and door behind it, then the wall, then the door */
    var house = el("div", "cf-house cf-piece", root); box(house, g.fx, g.fy, g.fw, g.fh); house.style.setProperty("--d", "0.1s");
    var s = g.s, wr = F.win, dr = F.door;
    var room = el("div", "cf-room", house); box(room, wr[0] * s, wr[1] * s, wr[2] * s, wr[3] * s);
    g.doorRect = [g.fx + dr[0] * s, g.fy + dr[1] * s];
    g.doorway = el("div", "cf-room cf-doorway", house); box(g.doorway, dr[0] * s, dr[1] * s, dr[2] * s, dr[3] * s);
    /* a gap between the leaves and the frame would show the room through it; the room reaches a hair under the wall */
    var wall = pic("facade", "cf-facade", house); box(wall, 0, 0, g.fw, g.fh);
    g.door = pic("door", "cf-door", house); box(g.door, dr[0] * s, dr[1] * s, dr[2] * s, dr[3] * s);
    /* the chef stands at the right of the window, the table sits in front of its left */
    var kc = s * 0.5, chef = el("div", "cf-chef", room), cw = CHEF.w * kc, ch = CHEF.h * kc;
    box(chef, wr[2] * s * 0.6 - cw * 0.5, wr[3] * s * 0.08, cw, ch); pic("chef", "", chef).style.cssText = "width:100%;height:100%";
    chef.style.transformOrigin = px(CHEF.hand[0] * kc) + " " + px(CHEF.hand[1] * kc);
    var egg = pic("fried-egg", "cf-egg", chef); egg.style.width = px(EGG.w * kc); egg.style.height = px(EGG.h * kc);
    g.chef = { el: chef, egg: egg, k: kc, next: 1.6 };
    /* the table and its chairs on the pavement, a little nearer than the wall */
    var kt = s * 0.5, tx = Math.max(g.fx + g.fw * 0.15, (CHAIR_DX + CHAIR.w * 0.42) * kt), ty = g.wide ? g.base + g.pave * 0.62 : g.base + 4;
    /* a phone has no room for it beside the chef: the café there is the window, the door and the delivery */
    var set = el("div", "cf-set cf-piece", root); set.style.setProperty("--d", "0.35s"); if (!g.wide) set.hidden = true;
    [["chair-left", -CHAIR_DX, CHAIR], ["table", 0, TABLE], ["chair-right", CHAIR_DX, CHAIR]].forEach(function (p) {
      var i = pic(p[0], "", set), w = p[2].w * kt, h = p[2].h * kt; box(i, tx + p[1] * kt - w / 2, ty - p[2].foot * kt, w, h);
    });
    g.setLeft = tx - (CHAIR_DX + CHAIR.w / 2) * kt;
    if (g.waiter) {
      /* the waiter, nearest of all, beside the table with his plates */
      var kw = g.k * 1347 / 1547 * 1.06, ww = WAITER.w * kw, wh = WAITER.h * kw, wx = g.setLeft - ww * 0.38, wy = g.base + g.pave * 0.82;
      var waiter = el("div", "cf-waiter cf-piece", root); box(waiter, wx - ww / 2, wy - WAITER.foot * kw, ww, wh); waiter.style.setProperty("--d", "0.5s");
      g.waiterEl = pic("waiter", "", waiter); g.waiterEl.style.cssText = "width:100%;height:100%";
    }
    g.stage = el("div", "cf-stage", root); g.fly = el("div", "cf-fly", root);
    S.walker = new Walker(g); S.boxes = []; S.time = 0;
    var w = S.walker;
    /* where he stops: the boxes on his trolley right in front of the door */
    g.stopX = g.doorX + STOP_DX * g.k;
    if (reduce) {
      /* motion turned off: a still picture, the delivery egg at the door with his boxes */
      root.classList.add("is-still"); w.x = g.stopX; w.state = "still";
    } else {
      root.classList.remove("is-still");
      w.state = "away"; w.t = opened ? 0.6 : 1.2;
    }
    root.classList.toggle("is-in", !opened); opened = true;
    w.draw(); drawChef(0); drawDoor(0);
  }
  var opened = false;

  /* The door swings open into the café, on its hinges at the left. */
  var doorOpen = 0, doorTo = 0;
  function drawDoor() { G.door.style.transform = doorOpen > 0.001 ? "perspective(" + px(G.fw * 0.9) + ") rotateY(" + (doorOpen * 74).toFixed(2) + "deg)" : ""; }

  /* The chef's toss: the pan dips and flicks up, the egg turns over once in the air and lands back in the pan. */
  function drawChef(dt) {
    var c = G.chef, t = S.time - c.at, k = c.k, T = 0.95;
    if (c.at == null || t > T + 0.4) { c.el.style.transform = ""; c.egg.style.transform = "translate(" + px((CHEF.egg[0] - EGG.w / 2) * k) + "," + px((CHEF.egg[1] - EGG.h / 2) * k) + ") rotate(-10deg)"; return; }
    var dip = t < 0.18 ? Math.sin(Math.PI * t / 0.18) : 0, catchIt = t > T - 0.05 && t < T + 0.25 ? Math.sin(Math.PI * (t - T + 0.05) / 0.3) : 0;
    c.el.style.transform = "rotate(" + (-dip * 5 + catchIt * 3).toFixed(2) + "deg)";
    var u = clamp(t / T, 0, 1), up = Math.sin(Math.PI * u) * 330;
    var turn = Math.cos(2 * Math.PI * ease(u));
    c.egg.style.transform = "translate(" + px((CHEF.egg[0] - EGG.w / 2 + Math.sin(Math.PI * u) * 30) * k) + "," + px((CHEF.egg[1] - EGG.h / 2 - up) * k) + ") rotate(" + (-10 + 14 * Math.sin(Math.PI * u)).toFixed(2) + "deg) scaleY(" + (Math.abs(turn) < 0.08 ? 0.08 * (turn < 0 ? -1 : 1) : turn).toFixed(3) + ")";
  }

  /* What the delivery egg does, one thing after another, round and round. */
  function run(dt) {
    var w = S.walker, g = G;
    w.t -= dt;
    if (w.state === "away" && w.t <= 0) {
      w.setFull(true); w.face = -1; w.flip = -1; w.x = g.W + 1300 * w.k; w.walk(g.stopX, true); w.state = "in";
    } else if (w.state === "in" && !w.moving) { w.state = "open"; w.t = 0.35; }
    else if (w.state === "open" && w.t <= 0) { doorTo = 1; w.state = "unload"; w.t = 0.7; w.n = 0; }
    else if (w.state === "unload" && w.t <= 0) {
      if (w.n === 0) { w.setFull(false); S.boxes.push(new Box(BOXES[0], w)); S.bottom = new Box(BOXES[1], w); S.bottom.t = -1; S.bottomWait = 0.62; }
      w.n++; w.state = "unloading";
    } else if (w.state === "unloading") {
      if (S.bottom && S.bottomWait != null) { S.bottomWait -= dt; if (S.bottomWait <= 0) { S.bottom.t = 0; S.boxes.push(S.bottom); S.bottomWait = null; } }
      if (S.bottomWait == null && !S.boxes.length) { doorTo = 0; w.state = "shut"; w.t = 0.75; G.chef.next = Math.min(G.chef.next, S.time + 0.3); }
    } else if (w.state === "shut" && w.t <= 0) { w.state = "turn"; w.t = 0; w.tt = 0; }
    else if (w.state === "turn") {
      /* a little hop swings him and the trolley round to face the way out */
      w.tt += dt; var u = clamp(w.tt / 0.34, 0, 1); w.air = Math.sin(Math.PI * u) * 46; w.flip = w.face * Math.cos(Math.PI * u);
      if (u >= 1) { w.face = -w.face; w.flip = w.face; w.air = 0; w.walk(g.W + 400 * w.k); w.state = "out"; }
    } else if (w.state === "out" && !w.moving) { w.state = "away"; w.t = 3.2; }
    /* the bottom box waits on the trolley until its turn, drawn where the trolley holds it */
    if (S.bottom && S.bottom.t < 0) S.bottom.draw();
  }

  var timers = [];
  function tick(dt) {
    S.time += dt;
    run(dt);
    var w = S.walker; w.update(dt); w.draw();
    S.boxes.forEach(function (b) { b.update(dt); if (!b.done) b.draw(); });
    S.boxes = S.boxes.filter(function (b) { return !b.done; });
    if (S.bottom && S.bottom.done) S.bottom = null;
    doorOpen += (doorTo - doorOpen) * Math.min(1, dt * 7); drawDoor();
    var c = G.chef; if (S.time >= c.next) { c.at = S.time; c.next = S.time + 3.6 + (S.time % 1.7); }
    drawChef(dt);
    if (G.waiterEl) { var b = Math.sin(S.time * 2.2); G.waiterEl.style.transform = "rotate(" + (b * 0.8).toFixed(2) + "deg) scaleY(" + (1 + Math.sin(S.time * 4.4) * 0.008).toFixed(4) + ")"; }
  }

  function fitKey() {
    var r = root.getBoundingClientRect(), k = [Math.round(r.width), Math.round(r.height), window.matchMedia("(min-width: 901px)").matches ? 1 : 0];
    ["h1", ".hero-sub", ".hero-cta"].forEach(function (s) { var e = hero.querySelector(s), b = e ? e.getBoundingClientRect() : r; k.push(Math.round(b.left - r.left), Math.round(b.right - r.left), Math.round(b.top - r.top), Math.round(b.bottom - r.top)); });
    return k.join(",");
  }
  var fit = "";

  var raf = 0, last = 0, seen = true, shown = true;
  function frame(now) {
    raf = 0; var dt = Math.min((now - last) / 1000, 0.05); last = now;
    if (dt > 0) tick(dt);
    if (seen && shown) raf = requestAnimationFrame(frame);
  }
  function wake() { root.classList.toggle("is-asleep", !(seen && shown)); if (seen && shown && !raf && !reduce) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  /* Nothing shows until every drawing has arrived, so the café never comes up in pieces. If one fails to load,
     the page simply stays as it is without the art. */
  function preload(done) {
    var names = ["facade", "door", "chef", "fried-egg", "table", "chair-left", "chair-right", "walker-full", "walker-empty", "shoe", "box-top", "box-bottom"].concat(window.matchMedia("(min-width: 901px)").matches ? ["waiter"] : []);
    var left = names.length, bad = false;
    names.forEach(function (n) { var i = new Image(); i.onload = function () { if (--left === 0 && !bad) done(); }; i.onerror = function () { bad = true; }; i.src = BASE + n + ".webp" + V; });
  }
  function begin() {
    build();
    if (reduce) return;
    if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { seen = en[0].isIntersecting; wake(); }).observe(root);
    document.addEventListener("visibilitychange", function () { shown = !document.hidden; wake(); });
    wake();
  }
  /* Fit the scene again when the window changes, but only if the picture's box or the words in it really moved:
     the first screen keeps its size while a tablet's or a phone's bars slide (svh in the stylesheet). The opening
     plays once in a page's life; built again, the café is simply there and the delivery egg sets off again. */
  var lastW = window.innerWidth, rt = 0;
  window.addEventListener("resize", function () {
    if (window.innerWidth === lastW && !window.matchMedia("(min-width: 901px)").matches) return;
    lastW = window.innerWidth; clearTimeout(rt); rt = setTimeout(function () { if (fitKey() !== fit) build(); }, 180);
  });
  root.cafe = { state: S, geo: function () { return G; }, rebuild: build };
  if (document.fonts && document.fonts.ready && document.fonts.status !== "loaded") { var go = false, once = function () { if (!go) { go = true; preload(begin); } }; document.fonts.ready.then(once); setTimeout(once, 900); }
  else preload(begin);
})();
