"use strict";
/* A small Rocade board that plays itself. The look, the motions and their timings are the game's own (BoardView.cs in
   its Unity client), drawn on a canvas. Sizes are in squares and times in seconds, as they are there. Each round deals a
   board, finds a shortest solution with a breadth-first search over all four robots, and plays it. */
{
const TAU = Math.PI * 2, { sin, cos, abs, min, max, hypot, floor, round } = Math;
const clamp = x => min(1, max(0, x)), lerp = (a, b, t) => a + (b - a) * clamp(t), smooth = t => (t = clamp(t), t * t * (3 - 2 * t));
const rand = (a, b) => a + Math.random() * (b - a);
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), css = (c, a = 1) => `rgba(${c.map(round)},${a})`;
const BLACK = [0, 0, 0], WHITE = [255, 255, 255], TILE = [230, 196, 142], GROUT = [195, 150, 97], WALNUT = [90, 54, 27], WALNUT_TOP = [125, 77, 38],
  FRAME = [110, 69, 36], SHADOW = [13, 10, 26], DUST = [158, 133, 102], OUTLINE = [64, 33, 13], PUPIL = [41, 23, 8], GOLD = [217, 163, 0];
const COLORS = [[230, 71, 77], [61, 122, 250], [46, 179, 107], [245, 184, 46]];       // red, blue, green, yellow
const wood = i => i === 3 ? GOLD : COLORS[i];                                         // yellow gets lost on the wood
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];                                      // up, right, down, left

const EDGE = .3, WALL = .2, TARGET = .66, GROW = .22;
const SQUASH = .25, WINCE = .28, SWELL = .1, POP_IN = .3, POP_GAP = .06, GHOST_GAP = .35;
const WAVE_GAP = .095, WAVE_TILE = .6, HOP = .84, SMILE = 1.5, SHAKE = .3, STEP = .6, BEAT = .4;
const DRAG = -Math.log(.04), drift = age => (1 - Math.exp(-DRAG * age)) / DRAG;

/* ---------- shapes ---------- */
const disc = (g, x, y, rx, ry = rx) => { g.beginPath(); g.ellipse(x, y, max(0, rx), max(0, ry), 0, 0, TAU); g.fill(); };
const box = (g, x, y, w, h, r) => { g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, r); g.fill(); };
// A robot's target symbol: diamond, circle, triangle, star. s is half its size, grow makes the outline under it.
function symbol(g, i, x, y, s, grow = 0) {
  if (i === 1) return disc(g, x, y, (.8 + grow) * s);
  const r = .4 + grow, d = 1 + grow / .75;
  const pts = i === 0 ? [[0, -d], [d, 0], [0, d], [-d, 0]] : i === 2 ? [[0, .15 - 2 * r], [r * 1.732, .15 + r], [-r * 1.732, .15 + r]]
    : Array.from({ length: 10 }, (_, k) => { const q = (k % 2 ? .42 : .95) + grow, a = k * TAU / 10; return [sin(a) * q, -cos(a) * q]; });
  g.beginPath(); for (const [a, b] of pts) g.lineTo(x + a * s, y + b * s); g.fill();
}
const glows = {};
function soft(g, c, a, x, y, w, h = w) {                          // a blurred disc, for shadows, glows, dust and smoke
  const s = glows[c] ??= (() => {
    const k = document.createElement("canvas"), n = k.width = k.height = 128, q = k.getContext("2d"), f = q.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (let i = 0; i <= 16; i++) f.addColorStop(i / 16, css(c, 1 - smooth(i / 16)));
    q.fillStyle = f; q.fillRect(0, 0, n, n); return k;
  })();
  g.globalAlpha = clamp(a); g.drawImage(s, x - w / 2, y - h / 2, w, h); g.globalAlpha = 1;
}

window.Rocade = class {
  constructor(el, { cell, plate, html, walls, seed = 7 }) {
    this.el = el; this.seed = seed; this.plate = plate; this.walls = walls;
    const w = el.clientWidth, h = el.clientHeight, dpr = min(2, devicePixelRatio || 1);
    // The number of columns near the wanted square size that leaves the least over, with the plate in the middle.
    let best = Infinity;
    for (let n = plate[0] + 2; n < 40; n += 2) {
      const c = w / (n + 2 * EDGE), rows = max(plate[1] + 2, floor(h / c - 2 * EDGE)), left = h / c - rows - 2 * EDGE;
      const cost = abs(c / cell - 1) * 6 + abs(left) + (rows - plate[1]) % 2 * .7;
      if (cost < best) { best = cost; this.cols = n; this.rows = rows; this.c = c; }
    }
    const { c, cols, rows } = this;
    this.ox = EDGE; this.oy = (h / c - rows) / 2;                 // the board's corner, in squares
    this.w = w / c; this.h = h / c; this.px = (cols - plate[0]) / 2; this.py = floor((rows - plate[1]) / 2);
    this.speed = 50 * cols / 16;
    el.classList.add("rocade");
    el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="plaque" style="--c:${c}px;left:${(this.ox + this.px) * c}px;top:${(this.oy + this.py) * c}px;width:${plate[0] * c}px;height:${plate[1] * c}px">${html}</div>`;
    this.text = el.lastChild;
    const layer = k => { k.width = round(w * dpr); k.height = round(h * dpr); const g = k.getContext("2d"); g.setTransform(c * dpr, 0, 0, c * dpr, 0, 0); return g; };
    this.canvas = el.firstChild; this.g = layer(this.canvas);
    this.floor = layer(document.createElement("canvas")); this.fence = layer(document.createElement("canvas"));
    this.t = 0; this.still = true;
    this.deal();
    this.draw();
  }

  /* ---------- the board and its puzzle ---------- */
  rnd(n) { this.seed = (this.seed * 48271) % 2147483647; return this.seed % n; }
  inPlate(x, y) { return x >= this.px && x < this.px + this.plate[0] && y >= this.py && y < this.py + this.plate[1]; }

  deal() {
    const { cols, rows } = this, n = cols * rows;
    for (let tries = 0; ; tries++) {
      this.blocked = Array.from({ length: n }, (_, i) => { const x = i % cols, y = i / cols | 0; return [y === 0, x === cols - 1, y === rows - 1, x === 0]; });
      this.bars = this.makeWalls(this.walls);
      const at = [];
      while (at.length < 4) { const k = this.rnd(n); if (!this.inPlate(k % cols, k / cols | 0) && !at.includes(k) && !this.nooks.has(k)) at.push(k); }
      const found = this.solve(at);
      if (!found && tries < 60) continue;
      Object.assign(this, found ?? { goal: at[0], moves: [] });
      this.first = at;
      this.bots = at.map((k, i) => ({ i, x: k % cols + .5, y: (k / cols | 0) + .5, k, look: [0, 0], blink: this.t + rand(1.5, 5), popped: this.t + POP_GAP * i,
        hit: -9, along: [0, 1], wince: -9, push: [0, 0], hop: 1e9, smile: 1e9, gone: 1e9, ghost: 0 }));
      break;
    }
    this.gx = this.goal % cols + .5; this.gy = (this.goal / cols | 0) + .5;
    Object.assign(this, { bits: [], lit: [], played: 0, moving: null, reached: 1e9, shake: -9, dealt: this.t, next: this.t + 1.3, redeal: 1e9, chosen: this.moves[0]?.[0] ?? 0 });
    this.paint();
  }

  // L-shaped corners, like the real boards, kept apart so none of them closes off a square. On an edge row the edge is
  // one of the two sides. Targets only go inside these: walled one way on each axis, so no robot can slide across one.
  makeWalls(n) {
    const out = [], used = [];
    this.nooks = new Set();
    for (let tries = 0; used.length < n && tries < 400; tries++) {
      const x = 1 + this.rnd(this.cols - 2), y = this.rnd(this.rows), edge = y === 0 || y === this.rows - 1, v = edge ? (y && 2) : this.rnd(2) * 2, s = 1 + this.rnd(2) * 2;
      if (this.inPlate(x, y) || used.some(u => abs(u[0] - x) < 2 && abs(u[1] - y) < 2)) continue;
      const dy = v === 0 ? -1 : 1, dx = s === 1 ? 1 : -1;
      if (this.inPlate(x, y + dy) || this.inPlate(x + dx, y)) continue;
      const full = (x, y) => this.blocked[y * this.cols + x].filter(Boolean).length > 1;
      if (full(x + dx, y) || (!edge && full(x, y + dy))) continue;
      const k = y * this.cols + x, wall = on => {
        if (!edge) this.blocked[k][v] = this.blocked[k + dy * this.cols][2 - v] = on;
        this.blocked[k][s] = this.blocked[k + dx][4 - s] = on;
      };
      wall(true);
      if (!this.joined()) { wall(false); continue; }
      used.push([x, y]); this.nooks.add(k);
      if (!edge) out.push([x + .5, v === 0 ? y : y + 1, 1 + WALL, WALL]);
      out.push([s === 1 ? x + 1 : x, y + .5, WALL, 1 + WALL]);
    }
    return out;
  }

  // Whether every square can still be walked to from every other, so no robot is shut in.
  joined() {
    const { cols, rows } = this, seen = new Set([0]);
    for (const k of seen) DIRS.forEach(([dx, dy], d) => {
      const n = k + dx + dy * cols;
      if (!this.blocked[k][d] && !this.inPlate(n % cols, n / cols | 0)) seen.add(n);
    });
    return seen.size === cols * rows - this.plate[0] * this.plate[1];
  }

  slide(at, i, d) {
    const [dx, dy] = DIRS[d], s = dx + dy * this.cols;
    let k = at[i];
    while (!this.blocked[k][d] && !this.inPlate((k + s) % this.cols, (k + s) / this.cols | 0) && !at.includes(k + s)) k += s;
    return k;
  }

  // Goes through every position up to four moves away. The first time a robot stops on a square is a shortest way there.
  solve(start) {
    const seen = new Set([start.join()]), first = new Set(start.map((k, i) => i + ":" + k)), ends = [];
    let level = [{ at: start }];
    for (let depth = 1; depth <= 4 && seen.size < 9000; depth++) {
      const next = [];
      for (const from of level) for (let i = 0; i < 4; i++) for (let d = 0; d < 4; d++) {
        const k = this.slide(from.at, i, d);
        if (k === from.at[i]) continue;
        const at = from.at.slice(); at[i] = k;
        const key = at.join();
        if (seen.has(key)) continue;
        seen.add(key);
        const node = { at, from, move: [i, d], depth };
        next.push(node);
        if (!first.has(i + ":" + k)) { first.add(i + ":" + k); if (this.nooks.has(k)) ends.push(node); }
      }
      level = next;
    }
    const path = n => { const m = []; for (; n.move; n = n.from) m.unshift(n.move); return m; };
    const all = ends.filter(n => n.depth > 2 || (n.depth > 1 && this.cols < 12)).map(n => ({ goal: n.at[n.move[0]], moves: path(n), n }))
      .filter(s => { for (let n = s.n.from; n; n = n.from) if (n.at.includes(s.goal)) return false; return true; });  // nobody else stops there first
    const team = all.filter(s => new Set(s.moves.map(m => m[0])).size > 1), from = team.length && this.rnd(3) ? team : all;
    return from[this.rnd(from.length || 1)];
  }

  // What stays put during a round, drawn once: the wood under everything, and the walls over the target.
  paint() {
    const { floor: f, fence: w, cols, rows, ox, oy } = this, [pw, ph] = this.plate;
    for (const g of [f, w]) { g.clearRect(0, 0, this.w, this.h); g.save(); g.translate(ox, oy); }
    f.fillStyle = css(GROUT); box(f, cols / 2, rows / 2, cols + WALL, rows + WALL, .12);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (this.inPlate(x, y)) continue;
      f.save(); f.translate(x + .5, y + .5);
      f.fillStyle = css(TILE); box(f, 0, 0, .96, .96, .03);
      if ((x + y) % 2) f.rotate(TAU / 4);                         // the grain turns on every other square, like parquet
      f.strokeStyle = "rgba(110,61,20,.1)"; f.lineWidth = .018; f.beginPath();
      for (let n = 0; n < 7; n++) for (let q = -4; q <= 4; q++) f[q === -4 ? "moveTo" : "lineTo"](q * .118, (n + .5) / 7.3 - .48 - .016 * sin(q * .54 + n * .5));
      f.stroke(); f.restore();
    }
    const bx = this.px + pw / 2, by = this.py + ph / 2;
    f.fillStyle = css(SHADOW, .35); box(f, bx + .06, by + .12, pw - .1, ph - .1, .25);
    f.fillStyle = css(WALNUT); box(f, bx, by, pw - .14, ph - .14, .25);
    f.fillStyle = css(WALNUT_TOP); box(f, bx, by - .04, pw - .3, ph - .3, .2);
    const all = [...this.bars, [cols / 2, 0, cols + WALL, WALL], [cols / 2, rows, cols + WALL, WALL], [0, rows / 2, WALL, rows + WALL], [cols, rows / 2, WALL, rows + WALL]];
    for (const [x, y, a, b] of all) {
      w.fillStyle = css(SHADOW, .45); box(w, x + .03, y + .08, a, b, .1);
      w.fillStyle = css(WALNUT); box(w, x, y, a, b, .06);
      w.fillStyle = css(WALNUT_TOP); box(w, x, y - .025, a - .07, b - .07, .05);
    }
    f.restore(); w.restore();
  }

  /* ---------- playing ---------- */
  play() {
    if (this.on || matchMedia("(prefers-reduced-motion:reduce)").matches) return;
    this.on = true; this.still = false;
    let last = performance.now();
    const frame = now => { if (!this.on) return; this.tick(min(.05, max(0, now - last) / 1000)); last = now; this.draw(); this.raf = requestAnimationFrame(frame); };
    this.raf = requestAnimationFrame(frame);
  }
  stop() { this.on = false; cancelAnimationFrame(this.raf); }
  // An empty board, whose robots pop in once it plays.
  clear() { this.still = false; this.bots.forEach((b, i) => b.popped = this.t + .02 + POP_GAP * i); this.draw(); }

  tick(dt) {
    const t = this.t += dt;
    if (t >= this.redeal) return this.deal();
    if (!this.moving && t >= this.next && this.played < this.moves.length) this.setOff();
    const b = this.moving;
    if (b) {
      const [dx, dy] = b.along, left = abs(b.tx - b.x) + abs(b.ty - b.y), go = min(left, this.speed * dt);
      b.x += dx * go; b.y += dy * go;
      for (b.ghost += go; b.ghost >= GHOST_GAP;) {                // faint copies, so a fast move reads as motion
        b.ghost -= GHOST_GAP;
        this.spawn("disc", COLORS[b.i], .28, b.x - dx * b.ghost, b.y - dy * b.ghost, 0, 0, .62, .4, .2, true);
      }
      if (go === left) { b.x = b.tx; b.y = b.ty; this.moving = null; this.land(b); }
    }
    this.bits = this.bits.filter(p => t - p.born < p.life);
    this.lit = this.lit.filter(l => t - l.at < .5);
  }

  setOff() {
    const [i, d] = this.moves[this.played++], b = this.bots[i], at = this.bots.map(b => b.k), k = this.slide(at, i, d);
    const cells = (a, z) => abs(a % this.cols - z % this.cols) + abs((a / this.cols | 0) - (z / this.cols | 0));
    const time = cells(b.k, k) / this.speed;
    b.k = at[i] = k; b.tx = k % this.cols + .5; b.ty = (k / this.cols | 0) + .5;
    b.along = b.look = DIRS[d]; b.ghost = 0; b.stop = d;
    this.moving = b; this.chosen = i;
    // Landings on an even beat, so a longer slide sets off earlier.
    const after = this.moves[this.played];
    this.next = this.t + STEP + time - (after ? cells(at[after[0]], this.slide(at, ...after)) / this.speed : 0);
  }

  land(b) {
    const { t } = this, [dx, dy] = b.along;
    b.hit = t;
    for (let n = 0; n < 6; n++) {                                 // a puff of dust, out along the wall
      const s = (n % 2 ? -1 : 1) * rand(.8, 1.8), back = rand(.3, .8);
      this.spawn("soft", DUST, .6, b.x + dx * .3 - dy * s * .08, b.y + dy * .3 + dx * s * .08, -dy * s - dx * back, dx * s - dy * back, .3, .6, .4);
    }
    if (!this.blocked[b.k][b.stop]) {                             // stopped by another robot, which squeezes its eyes shut
      const o = this.bots.find(o => o.k === b.k + dx + dy * this.cols);
      if (o) { o.wince = t; o.push = b.along; }
    }
    if (this.played === this.moves.length) this.celebrate(b);
  }

  celebrate(b) {
    const { t } = this, color = COLORS[b.i], light = mix(color, WHITE, .35), x = b.x, y = b.y;
    let far = 0;
    for (const cx of [.5, this.cols - .5]) for (const cy of [.5, this.rows - .5]) far = max(far, hypot(cx - x, cy - y));
    this.reached = t; this.winner = b.i; this.wave = max(1.3, far * WAVE_GAP + WAVE_TILE);
    b.gone = t; this.shake = t;
    for (const o of this.bots) if (o !== b) {                     // the others turn to look, then smile and hop as the wave passes
      const d = hypot(o.x - x, o.y - y) || 1;
      o.look = [(x - o.x) / d, (y - o.y) / d]; o.hop = o.smile = t + d * WAVE_GAP;
    }
    this.spawn("soft", WHITE, .9, x, y, 0, 0, .8, 4.5, .35);
    this.spawn("ring", color, 1, x, y, 0, 0, .9, 6, .6, false, .1);
    this.spawn("ring", light, 1, x, y, 0, 0, .6, 9, .85, false, .06);
    for (let n = 0; n < 44; n++) {
      const a = rand(0, TAU), v = rand(6, 15), kind = n % 4, c = [WHITE, color, light, COLORS[(n / 4 | 0) % 4]][kind];
      this.spawn(kind ? "star" : "disc", c, 1, x + cos(a) * .3, y + sin(a) * .3, cos(a) * v, sin(a) * v, kind ? rand(.28, .5) : .16, .04, rand(.6, 1.1));
    }
    for (let n = 0; n < 10; n++) {
      const a = rand(0, TAU), v = 2.2 * Math.sqrt(Math.random()), vx = cos(a) * v, vy = sin(a) * v;
      this.spawn("soft", DUST, .6, x + vx * .15, y + vy * .15, vx, vy, .6, 1.8, rand(.7, 1));
    }
    // The solve's tune in the game lights the square of each move on its beat. Same lights here, no sound.
    const beats = this.moves.length < 3 ? 2 : 4, at = this.first.slice(), n = this.moves.length;
    this.moves.forEach(([i, d], m) => { at[i] = this.slide(at, i, d); this.lit.push({ k: at[i], c: wood(i), at: t + BEAT * (beats - n + m + 1) - .06 }); });
    this.redeal = t + max(this.wave, beats * BEAT + .6) + .7;
  }

  spawn(shape, color, alpha, x, y, vx, vy, from, to, life, under = false, band = 0) {
    this.bits.push({ shape, color, alpha, x, y, vx, vy, from, to, life, under, band, born: this.t });
  }

  /* ---------- drawing ---------- */
  draw() {
    const { g, t, ox, oy } = this, since = t - this.reached, won = since >= 0;
    const paint = won ? smooth((since / this.wave - .35) / .4) : 0;             // the wave paints the frame when it gets there
    g.fillStyle = css(mix(FRAME, wood(this.winner ?? 0), paint)); g.fillRect(0, 0, this.w, this.h);
    g.save();
    const shake = max(0, 1 - (t - this.shake) / SHAKE) * .14, sa = rand(0, TAU), sr = Math.sqrt(Math.random()) * shake, sx = cos(sa) * sr, sy = sin(sa) * sr;
    if (shake || this.shook) this.text.style.transform = shake ? `translate(${sx * this.c}px,${sy * this.c}px)` : "";
    this.shook = shake > 0;
    g.translate(sx, sy);
    g.drawImage(this.floor.canvas, 0, 0, this.w, this.h);
    g.translate(ox, oy);

    const tile = (x, y, q, c, a) => { const on = clamp(q / .2); g.fillStyle = css(c, a * on * clamp((1 - q) / .65)); const s = .96 * lerp(.55, 1, on * (2 - on)); box(g, x, y, s, s, .03); };
    if (won && since < this.wave) for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
      const d = hypot(x + .5 - this.gx, y + .5 - this.gy), q = (since - d * WAVE_GAP) / WAVE_TILE;
      if (q > 0 && q < 1 && !this.inPlate(x, y)) tile(x + .5, y + .5, q, wood(this.winner), .9 * (1 - d / 30));
    }
    for (const l of this.lit) if (t > l.at) tile(l.k % this.cols + .5, (l.k / this.cols | 0) + .5, (t - l.at) / .5, l.c, .95);
    this.drawTarget(won ? since : 0, won);
    g.drawImage(this.fence.canvas, -ox, -oy, this.w, this.h);
    for (const p of this.bits) if (p.under) this.drawBit(p);
    const chosen = this.bots[this.chosen], size = this.scale(chosen);
    for (const b of this.bots) this.drawShade(b);
    if (size > 0) {                                               // the dashed ring round the robot whose turn it is
      const r = .56 * size;
      g.save(); g.translate(chosen.x, chosen.y + .0225); g.rotate(t * TAU / 6);
      g.strokeStyle = css(mix(COLORS[chosen.i], BLACK, .15)); g.lineWidth = r * .09; g.setLineDash([TAU * r * .955 / 36]);
      g.beginPath(); g.arc(0, 0, r * .955, 0, TAU); g.stroke(); g.restore();
    }
    for (const b of this.bots) this.drawBot(b);
    for (const p of this.bits) if (!p.under) this.drawBit(p);
    g.restore();
  }

  drawTarget(since, won) {
    const { g, t, gx: x, gy: y } = this, i = this.moves.at(-1)?.[0] ?? 0, color = COLORS[i], age = t - this.dealt;
    const faded = won ? .5 * clamp((since - .5) / .5) : 0;
    g.fillStyle = css(color, .28 * (1 - faded)); box(g, x, y, .96, .96, .08);
    // A new target glows brighter for three slow beats, so the eye finds it.
    const boost = age < 3 ? (.5 - .5 * cos(age * TAU)) * smooth(1 - age / 3 * .6) : 0;
    soft(g, color, (.55 + .45 * boost) * (won ? 1 - clamp(since / .3) : 1), x, y, 1.5 * (1 + .12 * sin(t * 3)) + 2.6 * boost);
    const s = TARGET / 2 * (won ? 1 + .35 * sin(clamp(since / .3) * Math.PI) : 1);
    g.fillStyle = css(mix(OUTLINE, TILE, faded)); symbol(g, i, x, y, s, GROW);
    g.fillStyle = css(mix(color, TILE, faded)); symbol(g, i, x, y, s);
  }

  // A robot's size as it pops in (with a little overshoot) and as the burst takes it.
  scale(b) {
    const gone = this.t - b.gone;
    if (gone >= 0) return gone < SWELL ? 1 + .3 * gone / SWELL : 0;
    const p = (this.t - b.popped) / POP_IN - 1;
    return p >= 0 || this.still ? 1 : p <= -1 ? 0 : max(0, 1 + 2.70158 * p ** 3 + 1.70158 * p * p);
  }

  drawShade(b) {
    const s = this.scale(b), { g, t } = this;
    if (!s) return;
    soft(g, SHADOW, .35, b.x + .05 * s, b.y + .16 * s, .95 * s, .6 * s);
    if (b.i === this.moves.at(-1)?.[0]) soft(g, COLORS[b.i], .4 + .15 * sin(t * 2.5), b.x, b.y, 1.45 * s);
  }

  drawBot(b) {
    const s = this.scale(b), { g, t } = this, c = COLORS[b.i];
    if (!s) return;
    // Stretched as it slides, squashed against what stops it, then a small wobble back.
    const hit = (t - b.hit) / SQUASH, stretch = b === this.moving ? .12 : hit < 1 ? -.3 * sin(hit * Math.PI * 1.5) * (1 - hit) : 0;
    const long = 1 + stretch, wide = 1 - stretch * .7, flat = abs(b.along[0]) > .5;
    const w = (t - b.wince) / WINCE, wince = w > 0 && w < 1 ? sin(Math.PI * Math.sqrt(w)) : 0;
    const h = (t - b.hop) / HOP, lift = h > 0 && h < 1 ? (h < .5 ? .5 : .28) * abs(sin(h * TAU)) : 0;
    g.save();
    g.translate(b.x, b.y); g.scale(s, s); g.translate(b.push[0] * .09 * wince, b.push[1] * .09 * wince - lift);
    g.scale(flat ? long : wide, flat ? wide : long);
    g.fillStyle = css(mix(c, BLACK, .35)); disc(g, 0, .045, .45);
    g.fillStyle = css(c); disc(g, 0, 0, .45);
    g.fillStyle = css(mix(c, BLACK, .2)); disc(g, 0, -.03, .35);
    g.fillStyle = css(mix(c, WHITE, .18)); disc(g, 0, -.03, .3);
    if (t > b.blink + .12) b.blink = t + rand(2.5, 6);
    const shut = t > b.blink ? 1 : clamp(wince * 2), happy = t >= b.smile && t < b.smile + SMILE;
    for (const e of [-.115, .115]) {
      if (happy) { g.strokeStyle = css(PUPIL); g.lineWidth = .04; g.lineCap = "round"; g.beginPath(); g.arc(e, -.015, .078, -TAU / 4 - 1.15, -TAU / 4 + 1.15); g.stroke(); continue; }
      g.fillStyle = "#fff"; disc(g, e, -.05, .1, .1175 * lerp(1, .12, shut));
      g.fillStyle = css(PUPIL); disc(g, e + b.look[0] * .045, -.05 + b.look[1] * .05, .05, .06 * lerp(1, .08, shut));
    }
    g.restore();
  }

  drawBit(p) {
    const { g } = this, age = this.t - p.born, q = clamp(age / p.life), a = p.alpha * (1 - q * q), s = lerp(p.from, p.to, q), k = drift(age), x = p.x + p.vx * k, y = p.y + p.vy * k;
    if (p.shape === "soft") return soft(g, p.color, a, x, y, s);
    g.fillStyle = g.strokeStyle = css(p.color, a);
    if (p.shape === "disc") disc(g, x, y, s / 2);
    else if (p.shape === "star") symbol(g, 3, x, y, s / 2);
    else { g.lineWidth = p.band * s / 2; g.beginPath(); g.arc(x, y, (1 - p.band / 2) * s / 2, 0, TAU); g.stroke(); }
  }
};
}
