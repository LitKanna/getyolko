/* The range: the strip of land along the bottom of the home page's first screen (1 Dec 2026).
   Engraved hens walk, peck and lay along the horizon, and the eggs stay where they fall. At 18 eggs,
   one pack, the rooster crows, the eggs roll off to the right and it starts again.
   This file is motion only. Every picture is in index.html and placed by styles-modern.css, so with
   no script, or with reduced motion, the scene is a still. Nothing here runs while the tab is hidden
   or the strip is off screen. Where the hens may walk comes from --walk-lo / --walk-hi in the CSS. */
(function () {
  "use strict";
  var MAX = 18;
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  var ease = function (p) { return p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2; };
  var bell = function (p) { return Math.sin(Math.PI * p); };

  function start(land) {
    var opt = { lo: 0.05, hi: 0.95 };
    var eggsEl = land.querySelector(".hl-eggs");
    var cockEl = land.querySelector(".hl-cock");
    var nestEl = land.querySelector(".hl-nest");
    var henEls = [].slice.call(land.querySelectorAll(".hl-hen"));
    if (!eggsEl || !henEls.length) return;
    var W = 0, eggW = 0, eggs = [], rolling = false, rollEnd = 0, rollAt = 0, nestEggs = 0, nestAt = 0;
    var clock = 0, last = 0, raf = 0, seen = true, live = false;
    var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function actor(el) {
      var cs = getComputedStyle(el);
      return { el: el, face: parseFloat(el.getAttribute("data-face")) || 1, fx: parseFloat(cs.getPropertyValue("--x")) / 100 || 0.5,
        dir: (parseFloat(cs.getPropertyValue("--fx")) || 1) * (parseFloat(el.getAttribute("data-face")) || 1),
        x: 0, y: 0, r: 0, sx: 1, sy: 1, flip: 1, step: 1, w: 0, h: 0, q: [], cur: null, t: 0, lay: false, goal: 0 };
    }
    var hens = henEls.map(actor), cock = cockEl ? actor(cockEl) : null;
    var cast = cock ? hens.concat(cock) : hens;

    function measure() {
      var w = land.clientWidth; if (!w) return;
      cast.forEach(function (a) { a.x = W ? a.x * w / W : a.fx * w; a.w = a.el.offsetWidth; a.h = a.el.offsetHeight; a.goal = a.x; });
      W = w;
      var cs = getComputedStyle(land);
      opt.lo = parseFloat(cs.getPropertyValue("--walk-lo")) || 0.05; opt.hi = parseFloat(cs.getPropertyValue("--walk-hi")) || 0.95;
      var probe = document.createElement("i"); probe.className = "hl-egg hl-egg-still"; probe.style.visibility = "hidden";      // an egg's real width, in pixels
      eggsEl.appendChild(probe); eggW = probe.offsetWidth || 20; eggsEl.removeChild(probe);
      eggs.forEach(function (e) { e.el.style.left = (e.f * W).toFixed(1) + "px"; });
    }
    function draw(a) {
      a.el.style.transform = "translate3d(" + (a.x - a.w / 2).toFixed(1) + "px," + (-a.y).toFixed(1) + "px,0) rotate(" + a.r.toFixed(2) + "deg) scale(" +
        (a.sx * a.dir * a.face * a.flip).toFixed(3) + "," + a.sy.toFixed(3) + ")";
    }

    // ---- the moves: small timed pieces, played one after another from each bird's queue
    function hop(a, dx, ms) { var x0; return { dur: ms, enter: function () { x0 = a.x; a.step = -a.step; },
      update: function (p) { a.x = x0 + dx * ease(p); a.y = a.h * 0.04 * bell(p); a.r = a.step * 2.4 * bell(p); }, exit: function () { a.y = 0; a.r = 0; } }; }
    function rest(ms) { return { dur: ms }; }
    function turn(a) { return { dur: 190, update: function (p) { a.flip = Math.cos(Math.PI * p); }, exit: function () { a.dir = -a.dir; a.flip = 1; } }; }
    function peck(a) { return { dur: 430, update: function (p) { var k = bell(p); a.r = a.dir * 14 * k * k; }, exit: function () { a.r = 0; } }; }
    function squat(a) { return { dur: 300, update: function (p) { var e = ease(p); a.sy = 1 - 0.1 * e; a.sx = 1 + 0.05 * e; } }; }
    function shimmy(a) { return { dur: 780, update: function (p) { a.r = 1.7 * Math.sin(p * Math.PI * 7); }, exit: function () { a.r = 0; } }; }
    function rise(a, fn) { return { dur: 280, enter: fn, update: function (p) { var e = ease(p), k = bell(p); a.sy = 0.9 + 0.1 * e + 0.06 * k; a.sx = 1.05 - 0.05 * e; a.y = a.h * 0.05 * k; },
      exit: function () { a.sy = 1; a.sx = 1; a.y = 0; a.lay = false; } }; }
    function crow(a) { return { dur: 1800, update: function (p) { var up = p < 0.16 ? ease(p / 0.16) : p > 0.82 ? 1 - ease((p - 0.82) / 0.18) : 1;
      a.r = -a.dir * (8 * up + (up === 1 ? 0.7 * Math.sin(p * 70) : 0)); a.sy = 1 + 0.05 * up; }, exit: function () { a.r = 0; a.sy = 1; } }; }
    function walkTo(a, x) {
      var dx = x - a.x; if (Math.abs(dx) < 2) return;
      if ((dx > 0 ? 1 : -1) !== a.dir) a.q.push(turn(a));
      var n = Math.max(1, Math.round(Math.abs(dx) / (a.h * 0.17)));
      for (var i = 0; i < n; i++) a.q.push(hop(a, dx / n, rnd(215, 265)));
      a.goal = x;
    }

    // ---- eggs
    function nestSpan(pad0, pad1) { if (!nestEl || !nestEl.offsetWidth) return null; var nw = nestEl.offsetWidth, nl = nestEl.offsetLeft - nw / 2; return [nl - pad0, nl + nw + pad1]; }
    function eggFree(x, gap) {
      var n = nestSpan(eggW * 3.6, eggW * 0.6); if (n && x > n[0] && x < n[1]) return false;      // not behind the straw, not where the nest eggs go
      for (var i = 0; i < eggs.length; i++) if (Math.abs(eggs[i].f * W - x) < eggW * gap) return false;
      return true;
    }
    function dropEgg(x, cls) {
      var el = document.createElement("i"); el.className = "hl-egg" + (cls ? " " + cls : "");
      var tilt = rnd(-9, 9), flip = Math.random() < 0.5 ? -1 : 1;
      el.style.left = x.toFixed(1) + "px"; el.style.setProperty("--t", tilt.toFixed(1) + "deg"); el.style.setProperty("--f", flip);
      eggsEl.appendChild(el); eggs.push({ el: el, f: x / W, t: tilt, s: flip });
      if (eggs.length >= MAX && !rollAt) rollAt = clock + 1500;
    }
    function owed() { var n = eggs.length; hens.forEach(function (h) { if (h.lay) n++; }); return n; }
    function rollOff() {
      rolling = true; rollAt = 0;
      if (cock) { cock.q = [crow(cock)]; }
      var sorted = eggs.slice().sort(function (a, b) { return b.f - a.f; }), longest = 0;
      sorted.forEach(function (e, i) {
        var d = W - e.f * W + eggW * 2, ms = 700 + d / 0.55, wait = i * 85, turns = d / (Math.PI * eggW * 0.8);
        e.el.style.animation = "none";
        var a = "rotate(" + e.t.toFixed(1) + "deg) scaleX(" + e.s + ")", b = "rotate(" + (e.t + turns * 360).toFixed(0) + "deg) scaleX(" + e.s + ")";
        if (e.el.animate) e.el.animate([{ transform: "translateX(0px) " + a }, { transform: "translateX(" + d.toFixed(0) + "px) " + b }],
          { duration: ms, delay: wait, easing: "cubic-bezier(.5,0,.9,.55)", fill: "forwards" });
        longest = Math.max(longest, ms + wait);
      });
      rollEnd = clock + longest + 500;
    }
    function clearEggs() { eggs.forEach(function (e) { e.el.remove(); }); eggs = []; nestEggs = 0; rolling = false; nestAt = clock + rnd(2500, 5000); }

    // ---- what each bird does next
    function spot(a, lay) {
      // each hen keeps to her own stretch of the range, with some overlap, so they meet now and then but do not walk through each other all day
      var L = W * opt.lo, H = W * opt.hi, n = hens.length, i0 = hens.indexOf(a), lap = (H - L) * (W < 700 ? 0.2 : 0.07);
      var lo = Math.max(L, L + (H - L) * i0 / n - lap), hi = Math.min(H, L + (H - L) * (i0 + 1) / n + lap), nest = nestSpan(a.w * 0.55, a.w * 0.55);
      function ok(x, strict) {
        if (nest && x > nest[0] && x < nest[1]) return false;                                       // do not stand on the nest
        if (!strict) return true;
        if (Math.abs(x - a.x) < a.w * 0.9 || Math.abs(x - a.x) > Math.max(a.w * 2.2, W * 0.3)) return false;
        return !hens.some(function (h) { return h !== a && Math.abs(h.goal - x) < a.w * 1.05; });
      }
      var x, i, c;
      if (lay) {                                                                                    // find ground with room for an egg: roomy first, then closer together
        for (var g = 0, gaps = [1.15, 0.75, 0]; g < gaps.length; g++) {
          c = []; for (x = lo; x <= hi; x += eggW * 0.5) if (eggFree(x, gaps[g])) c.push(x);
          var near = c.filter(function (e) { return ok(e + (e > a.x ? 1 : -1) * a.w * 0.08, true); });
          if (!near.length) near = c.filter(function (e) { return ok(e + (e > a.x ? 1 : -1) * a.w * 0.08, false) && Math.abs(e - a.x) > a.w * 0.5; });
          if (near.length) { x = near[Math.floor(Math.random() * near.length)]; return { x: x + (x > a.x ? 1 : -1) * a.w * 0.08, lay: true }; }
        }
      }
      for (i = 0; i < 24; i++) { x = rnd(lo, hi); if (ok(x, true)) return { x: x, lay: false }; }
      for (i = 0; i < 24; i++) { x = rnd(lo, hi); if (ok(x, false)) return { x: x, lay: false }; }
      return { x: rnd(lo, hi), lay: false };
    }
    function planHen(a) {
      if (rolling) { a.q.push(rest(350)); return; }
      var s = spot(a, owed() < MAX && Math.random() < 0.75);
      walkTo(a, s.x);
      if (s.lay) { a.lay = true; a.q.push(rest(140), squat(a), shimmy(a), rise(a, function () { dropEgg(a.x - a.dir * a.w * 0.08); }), rest(240)); }
      else if (Math.random() < 0.72) { for (var n = 1 + Math.floor(Math.random() * 3); n > 0; n--) a.q.push(peck(a), rest(rnd(90, 240))); a.q.push(rest(rnd(150, 600))); }
      else a.q.push(rest(rnd(500, 1300)));
    }
    function planCock(a) { a.q.push(rest(rnd(6000, 10000)), crow(a)); }

    function run(a, dt, plan) {
      var guard = 0;
      while (dt > 0 && guard++ < 50) {
        if (!a.cur) { if (!a.q.length) plan(a); a.cur = a.q.shift(); a.t = 0; if (a.cur.enter) a.cur.enter(); }
        var use = Math.min(a.cur.dur - a.t, dt); a.t += use; dt -= use;
        if (a.cur.update) a.cur.update(a.cur.dur ? Math.min(1, a.t / a.cur.dur) : 1);
        if (a.t >= a.cur.dur) { if (a.cur.exit) a.cur.exit(); a.cur = null; }
      }
    }
    function frame(now) {
      raf = requestAnimationFrame(frame);
      var dt = Math.min(60, now - last); last = now; if (dt <= 0) return;
      clock += dt;
      hens.forEach(function (h) { run(h, dt, planHen); draw(h); });
      if (cock) { run(cock, dt, planCock); draw(cock); }
      if (rollAt && clock >= rollAt && !rolling) rollOff();
      if (rolling && clock >= rollEnd) clearEggs();
      if (nestEl && nestEl.offsetWidth && !rolling && clock >= nestAt) {
        nestAt = clock + rnd(6500, 10500);
        if (nestEggs < 3 && owed() < MAX) {
          var nw = nestEl.offsetWidth, nl = nestEl.offsetLeft - nw / 2;                    // the nest hen's tail is at the left end of the straw
          dropEgg(nl - eggW * 0.2 - nestEggs * eggW * 1.02, "hl-egg-nest"); nestEggs++;
        }
      }
    }
    function go() { if (live || still) return; if (!seen || document.hidden) return; live = true; last = performance.now(); raf = requestAnimationFrame(frame); }
    function halt() { live = false; cancelAnimationFrame(raf); }

    measure();
    for (var i = 0; i < 8; i++) {                                                          // a few already on the ground, so the range never opens empty
      for (var k = 0; k < 20; k++) { var x = rnd(W * opt.lo, W * opt.hi); if (eggFree(x, 1.6)) { dropEgg(x, "hl-egg-still"); break; } }
    }
    window.addEventListener("resize", measure);
    if (still) return;
    land.classList.add("is-live");
    cast.forEach(draw);
    if (cock) cock.q.push(rest(900), crow(cock));
    hens.forEach(function (h, i) { h.q.push(rest(600 + i * 500)); });
    nestAt = rnd(3500, 6000);
    cast.forEach(function (a) { if (!a.el.complete) a.el.addEventListener("load", measure); });
    document.addEventListener("visibilitychange", function () { if (document.hidden) halt(); else go(); });
    if ("IntersectionObserver" in window) new IntersectionObserver(function (es) { seen = es[es.length - 1].isIntersecting; if (seen) go(); else halt(); }).observe(land);
    go();
  }
  var land = document.querySelector(".hero-land");
  if (land) start(land);
})();
