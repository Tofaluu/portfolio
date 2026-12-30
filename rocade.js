"use strict";
/* A small working Rocade board. A robot slides until a wall, another robot or the name plate stops it. Every
   round picks a target, finds the shortest way there with a breadth-first search, and plays it. */
class Rocade {
  static DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];            // up, right, down, left
  static COLORS = {                                            // side, top, groove, face: from the game's icon
    red: ["#952e32", "#e6474d", "#b8393e", "#ea6a6d"], green: ["#1b6b3c", "#2fae68", "#238a50", "#7cbf86"],
    blue: ["#1f429e", "#3f78f0", "#2f5cc4", "#5f90f5"], yellow: ["#a87417", "#f2b93b", "#bf8d25", "#f7c95a"]
  };

  constructor(el, { cell, plate, html, walls, seed = 7 }) {
    this.el = el; this.seed = seed; this.timers = new Set();
    const w = el.clientWidth, h = el.clientHeight;
    this.cols = Math.max(5, Math.round(w / cell)); if (this.cols % 2 !== plate[0] % 2) this.cols--;
    const c = this.c = w / this.cols;
    this.rows = Math.max(plate[1] + 2, Math.floor(h / c));
    const oy = this.oy = (h - this.rows * c) / 2;
    this.px = Math.round((this.cols - plate[0]) / 2); this.py = Math.max(1, Math.floor((this.rows - plate[1]) / 2));
    this.plate = plate;
    this.blocked = Array.from({ length: this.cols * this.rows }, (_, i) => {      // which sides of a square have a wall
      const x = i % this.cols, y = i / this.cols | 0;
      return [y === 0, x === this.cols - 1, y === this.rows - 1, x === 0];
    });
    const bars = this.makeWalls(walls);
    const X = x => (x * c).toFixed(1), Y = y => (oy + y * c).toFixed(1), t = c * .13;
    let grid = "";
    for (let x = 1; x < this.cols; x++) grid += `M${X(x)} ${Y(0)}V${Y(this.rows)}`;
    for (let y = 0; y <= this.rows; y++) grid += `M0 ${Y(y)}H${w}`;
    const cells = [];
    for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++)
      if (!this.inPlate(x, y)) cells.push(`<rect class="flash" data-x="${x}" data-y="${y}" x="${X(x)}" y="${Y(y)}" width="${c}" height="${c}"/>`);
    el.classList.add("rocade");
    el.innerHTML = `<svg viewBox="0 0 ${w} ${h}" aria-hidden="true">
      <rect y="${oy}" width="${w}" height="${this.rows * c}" fill="#e6c28c"/>
      <path d="${grid}" stroke="#c39a62" stroke-width="${c * .022}" fill="none"/>
      <g>${cells.join("")}</g>
      <g class="goal"><rect x="${-c / 2}" y="${-c / 2}" width="${c}" height="${c}" opacity=".32"/>
        <path d="M0 ${-c * .24}L${c * .26} ${c * .2}H${-c * .26}z" stroke="#1d1712" stroke-width="${c * .05}" stroke-linejoin="round"/></g>
      <g stroke-linecap="round" stroke-width="${t}">${bars.map(b => `<path d="M${X(b[0])} ${Y(b[1])}L${X(b[2])} ${Y(b[3])}" stroke="#0003" transform="translate(0 ${t * .4})"/>`).join("")}
        ${bars.map(b => `<path d="M${X(b[0])} ${Y(b[1])}L${X(b[2])} ${Y(b[3])}" stroke="#734522"/>`).join("")}</g>
      ${Object.entries(Rocade.COLORS).map(([n, k]) => `<g class="bot" data-n="${n}"><g transform="scale(${c * .0142}) translate(-32 -32)">
        <circle cx="32" cy="35.5" r="28" fill="${k[0]}"/><circle cx="32" cy="31.5" r="28" fill="${k[1]}"/>
        <circle cx="32" cy="30" r="22" fill="${k[2]}"/><circle cx="32" cy="30" r="19" fill="${k[3]}"/>
        <g class="eyes"><ellipse cx="23" cy="29" rx="7.5" ry="8.5" fill="#fff"/><ellipse cx="41" cy="29" rx="7.5" ry="8.5" fill="#fff"/>
        <g class="pupils" fill="#291708"><circle cx="23.5" cy="30" r="4.2"/><circle cx="40.5" cy="30" r="4.2"/></g></g></g></g>`).join("")}
    </svg><div class="plaque" style="left:${this.px / this.cols * 100}%;top:${(oy + this.py * c) / h * 100}%;width:${plate[0] / this.cols * 100}%;height:${plate[1] * c / h * 100}%">${html}</div>`;
    this.goal = el.querySelector(".goal");
    this.flash = [...el.querySelectorAll(".flash")];
    this.bots = [...el.querySelectorAll(".bot")].map(g => ({ g, name: g.dataset.n, pupils: g.querySelector(".pupils") }));
    for (const b of this.bots) { do { b.x = this.rnd(this.cols); b.y = this.rnd(this.rows); } while (this.inPlate(b.x, b.y) || this.botAt(b.x, b.y, b)); this.put(b, 0); }
    this.pick();
  }

  rnd(n) { this.seed = (this.seed * 48271) % 2147483647; return this.seed % n; }
  inPlate(x, y) { return x >= this.px && x < this.px + this.plate[0] && y >= this.py && y < this.py + this.plate[1]; }
  botAt(x, y, not) { return this.bots.some(b => b !== not && b.x === x && b.y === y); }

  // L-shaped corners, like the real boards, kept apart so none of them closes off a square.
  makeWalls(n) {
    const out = [], used = [];
    for (let tries = 0; out.length < n * 2 && tries < 400; tries++) {
      const x = 1 + this.rnd(this.cols - 2), y = this.rnd(this.rows), v = this.rnd(2) * 2, s = 1 + this.rnd(2) * 2;
      const near = (a, b) => Math.abs(a[0] - b[0]) < 2 && Math.abs(a[1] - b[1]) < 2;
      if (this.inPlate(x, y) || (v === 0 && y === 0) || (v === 2 && y === this.rows - 1) || used.some(u => near(u, [x, y]))) continue;
      const dy = v === 0 ? -1 : 1, dx = s === 1 ? 1 : -1;
      if (this.inPlate(x, y + dy) || this.inPlate(x + dx, y)) continue;
      used.push([x, y]);
      this.blocked[y * this.cols + x][v] = this.blocked[(y + dy) * this.cols + x][2 - v] = true;
      this.blocked[y * this.cols + x][s] = this.blocked[y * this.cols + x + dx][4 - s] = true;
      const wy = v === 0 ? y : y + 1, wx = s === 1 ? x + 1 : x;
      out.push([x, wy, x + 1, wy], [wx, y, wx, y + 1]);
    }
    return out;
  }

  slide(bot, x, y, d) {
    const [dx, dy] = Rocade.DIRS[d];
    while (!this.blocked[y * this.cols + x][d] && !this.inPlate(x + dx, y + dy) && !this.botAt(x + dx, y + dy, bot)) { x += dx; y += dy; }
    return [x, y];
  }

  // Everywhere this robot can stop, each with its shortest list of moves.
  reach(bot) {
    const seen = new Map([[bot.y * this.cols + bot.x, []]]), queue = [[bot.x, bot.y]];
    for (const [x, y] of queue) for (let d = 0; d < 4; d++) {
      const [a, b] = this.slide(bot, x, y, d), k = b * this.cols + a;
      if (!seen.has(k)) { seen.set(k, [...seen.get(y * this.cols + x), d]); queue.push([a, b]); }
    }
    return seen;
  }

  pick() {
    let bot, all = [];
    this.last = (this.last ?? this.rnd(4)) + this.rnd(3);
    for (let i = 0; i < 4 && !all.length; i++) {               // skip a robot that is boxed in
      this.last = (this.last + 1) % 4; bot = this.bots[this.last];
      all = [...this.reach(bot)].filter(([, m]) => m.length);
    }
    const most = Math.max(...all.map(([, m]) => m.length)), want = all.filter(([, m]) => m.length >= Math.min(3, most) && m.length <= 5);
    const [k, moves] = want[this.rnd(want.length)];
    this.round = { bot, moves: [...moves], x: k % this.cols, y: k / this.cols | 0 };
    this.goal.setAttribute("transform", `translate(${(this.round.x + .5) * this.c} ${this.oy + (this.round.y + .5) * this.c})`);
    this.goal.setAttribute("fill", Rocade.COLORS[bot.name][1]);
    this.goal.animate?.([{ opacity: 0 }, { opacity: 1 }], 250);
  }

  put(b, ms) {
    b.g.style.transitionDuration = ms + "ms";
    b.g.style.transitionTimingFunction = "cubic-bezier(.3,.1,.35,1)";
    b.g.style.transform = `translate(${(b.x + .5) * this.c}px,${this.oy + (b.y + .5) * this.c}px)`;
  }
  look(b, d) { const [x, y] = d === null ? [0, 0] : Rocade.DIRS[d]; b.pupils.style.transform = `translate(${x * 3}px,${y * 3.5}px)`; }
  wait(ms, f) { const t = setTimeout(() => { this.timers.delete(t); f(); }, ms); this.timers.add(t); }

  play() { if (this.on || matchMedia("(prefers-reduced-motion:reduce)").matches) return; this.on = true; this.wait(700, () => this.step()); }
  stop() { this.on = false; this.timers.forEach(clearTimeout); this.timers.clear(); }

  step() {
    const { bot, moves } = this.round;
    if (!moves.length) return this.win();
    const d = moves.shift(), [x, y] = this.slide(bot, bot.x, bot.y, d), ms = 130 + 42 * (Math.abs(x - bot.x) + Math.abs(y - bot.y));
    this.look(bot, d);
    this.wait(170, () => { bot.x = x; bot.y = y; this.put(bot, ms); this.wait(ms + 230, () => this.step()); });
  }
  win() {
    const { bot, x, y } = this.round;
    this.look(bot, null);
    for (const r of this.flash) {
      r.style.fill = Rocade.COLORS[bot.name][1];
      r.animate([{ opacity: 0 }, { opacity: .5 }, { opacity: 0 }], { duration: 420, delay: Math.hypot(r.dataset.x - x, r.dataset.y - y) * 55 });
    }
    this.wait(1500, () => { this.pick(); this.wait(700, () => this.step()); });
  }
}
