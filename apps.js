"use strict";
/* The Agent Factory, VillageSim and TrackMarket channels. Each is a short film that repeats: at(t) draws the moment t seconds in,
   so a still picture is just one of its moments. */
{
  const { min, max, floor, round } = Math;
  const part = (t, a, b) => max(0, min(1, (t - a) / (b - a)));          // how far t is from a to b, 0 to 1
  const ease = p => p * p * (3 - 2 * p);
  const cover = (name, line) => `<div class="cover"><h2 id="ch-title">${name}</h2><p>${line}</p></div>`;
  // Writes only what changed, so a frame where nothing changes costs nothing.
  const put = (el, text) => { if (el.textContent !== text) el.textContent = text; };
  const css = (el, name, v) => { if (el["$" + name] !== v) { el["$" + name] = v; el.style.setProperty(name, v); } };

  class Film {
    constructor(el, { unit, tall }, cls, html, least = 930) {
      this.el = el; this.run = 0;
      el.classList.add("film", cls);
      if (tall) el.style.setProperty("--u", min(unit, el.clientHeight / least) + "px");
      el.innerHTML = html;
      this.$ = s => el.querySelector(s); this.$$ = s => [...el.querySelectorAll(s)];
    }
    clear() { this.at(0); }
    stop() { this.run++; }
    play() {
      if (matchMedia("(prefers-reduced-motion:reduce)").matches) return;
      const run = ++this.run, start = performance.now();
      const frame = now => { if (run !== this.run) return; this.at(max(0, now - start) / 1000 % this.length); requestAnimationFrame(frame); };
      requestAnimationFrame(frame);
    }
  }

  /* ---------- Agent Factory: its replay of two hours of agents at work, with the made-up names of its own demo ---------- */
  const LANES = [
    { name: "Claude", asked: "Season tickets", from: .04, to: 1, rest: [.36, .43], k: 126 },
    { name: "Find slow queries", helper: true, from: .27, to: .5, k: 33 },
    { name: "Codex", asked: "Holiday timetable", from: .09, to: 1, k: 360 },
    { name: "Timetable model", helper: true, from: .15, to: .47, k: 160 },
    { name: "Seat map", helper: true, from: .52, to: 1, k: 227, note: [.84, "May be stuck", "One test failed 5 times"] },
    { name: "Antigravity", asked: "Posters for the piers", from: .64, to: .93, k: 79, note: [.93, "Waits for you", ""] }
  ];
  const DOING = { think: ["Thinking"], type: ["Writing fares.py", "Writing SeatMap.tsx"], work: ["Running check.py", "Running test_booking.py"] };
  {
    let seed = 41;
    const rnd = () => (seed = seed * 48271 % 2147483647) / 2147483647;
    for (const l of LANES) {
      l.bits = [];
      for (let x = l.from, n = floor(rnd() * 3); x < l.to - .004; n++) {
        if (l.rest && x >= l.rest[0] && x < l.rest[1]) x = l.rest[1];
        const kind = rnd() < .16 ? "work" : n % 2 ? "type" : "think", w = kind === "work" ? .018 + rnd() * .022 : .006 + rnd() * .013;
        const end = min(x + w, l.to, l.rest && x < l.rest[0] ? l.rest[0] : 1);
        l.bits.push({ x, end, kind, text: DOING[kind][floor(rnd() * DOING[kind].length)] });
        x = end;
      }
    }
  }
  window.AgentFactory = class extends Film {
    constructor(el, o) {
      super(el, o, "agents", cover("Agent Factory", "See what each coding agent is doing, live, and what slows the work down.") +
        `<div class="body" aria-hidden="true"><div class="key"><i class="think"></i>Thinking<i class="type"></i>Writing<i class="work"></i>Running<span>Made-up data</span></div>
        <div class="lanes">${LANES.map(l => `<div class="lane ${l.helper ? "helper" : ""}"><div class="who"><b>${l.name}</b><span>${l.asked || "Helper"}</span></div>
          <svg viewBox="0 0 1000 10" preserveAspectRatio="none">${l.bits.map(b => `<path class="${b.kind}" d="M${(b.x * 1000).toFixed(1)} 0H${(b.end * 1000 - 1.2).toFixed(1)}V10H${(b.x * 1000).toFixed(1)}z"/>`).join("")}</svg>
          <div class="does"><i></i><b></b><span></span></div></div>`).join("")}
          <div class="rail"><div class="hand"><b></b></div></div></div></div>`);
      this.length = 21;
      this.lanes = this.$$(".lane").map((e, i) => ({ ...LANES[i], e, i: e.querySelector("i"), b: e.querySelector(".does b"), s: e.querySelector(".does span") }));
      this.body = this.$(".lanes"); this.hand = this.$(".hand b");
      this.at(17);
    }
    at(t) {
      const p = part(t, .6, 16.6);
      css(this.body, "--p", p.toFixed(4));
      css(this.body, "opacity", (1 - part(t, 20.4, 20.9)).toFixed(2));
      const m = 1350 + floor(p * 120), h = floor(m / 60) % 24;
      put(this.hand, p === 1 ? "Now" : `${h % 12 || 12}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`);
      for (const l of this.lanes) {
        const note = l.note && p >= l.note[0], bit = p >= l.from && l.bits.find(b => p < b.end && p >= b.x), done = p >= l.to && l.to < 1;
        const now = note ? "you" : bit ? bit.kind : p === 1 && !done ? l.bits.at(-1).kind : "";
        const cls = "lane" + (l.helper ? " helper" : "") + (now ? " on " + now : "");
        if (l.e.className !== cls) l.e.className = cls;
        put(l.b, note ? l.note[1] : bit ? bit.text : p < l.from ? "" : done ? "Done" : p === 1 ? l.bits.at(-1).text : "Waiting");
        put(l.s, note && l.note[2] ? l.note[2] : p <= l.from ? "" : Math.ceil(l.k * part(p, l.from, l.to)) + "K tokens");
      }
    }
  };

  /* ---------- VillageSim: one day in the village, in the game's own pictures, with a real conversation from it ---------- */
  const ASK = "You: What do you forge and sell here?", SAY = "I make horseshoes, iron daggers, and tools. Iron daggers are the most valuable, but horseshoes pay the rent.";
  const SHOTS = [["forge", 0, 12.6], ["day", 12.6, 18.4], ["evening", 18.4, 25]];
  window.VillageSim = class extends Film {
    constructor(el, o) {
      super(el, o, "village", SHOTS.map(([n]) => `<img class="${n}" src="media/village-${n}.webp" alt="" draggable="false">`).join("") +
        `${cover("VillageSim", "A village in Unreal Engine 5 where the people remember you.")}<div class="clock-box" aria-hidden="true"></div>
        <div class="talk" aria-hidden="true"><b>Garrick</b><p class="ask"></p><p class="say"></p></div>`);
      this.length = 25;
      this.shots = this.$$("img"); this.talk = this.$(".talk"); this.ask = this.$(".ask"); this.say = this.$(".say"); this.clock = this.$(".clock-box");
      this.at(11);
    }
    at(t) {
      SHOTS.forEach(([, a, b], i) => {
        // Each shot fades in over the one before, and the first comes back at the end.
        css(this.shots[i], "opacity", (i ? part(t, a, a + 1.4) * (1 - part(t, 24, 25)) : 1).toFixed(3));
        css(this.shots[i], "--pan", (i || t < 14.2 ? part(t, a, b + 1.4) : 0).toFixed(4));
      });
      const time = t < 12.6 ? 646 + t * .8 : t < 18 ? 674 + (t - 12.6) * 1.2 : t < 24.5 ? 681 + ease(part(t, 18, 20)) * 481 + max(0, t - 20) : 646;
      const h = floor(time / 60), m = floor(time % 60);
      put(this.clock, `Day 1 ${h}:${String(m).padStart(2, "0")} ${h < 12 ? "morning" : h < 18 ? "afternoon" : "evening"}`);
      this.talk.classList.toggle("show", t > 1.2 && t < 12.2);
      put(this.ask, ASK.slice(0, 5 + max(0, floor((t - 1.7) * 26))));
      put(this.say, SAY.slice(0, max(0, floor((t - 4.2) * 30))));
    }
  };

  /* ---------- TrackMarket: a real morning, NVIDIA on October 20, read off the app's own chart ---------- */
  // Every five minutes from 9:30. The two missing ones were hidden behind the tooltip in the picture, so the line skips them.
  const DAY = [214.35, 214.3, 213.09, 213.71, 213.83, 214.47, 215.18, 216.27, 216.76, 217.38, 217.44, 218.03, 217.61, 217.71, 217.74, 217.78, 218.22, 217.93, 217.73,
    217.58, 216.8, 217.2, , , 216.93, 216.46, 217.1, 217.1, 217.52, 217.48, 217.08, 217.06, 217.04, 216.67, 216.83, 217.05, 217.14];
  const POINTS = DAY.map((v, i) => ({ v, i })).filter(Boolean), LAST = DAY.length - 1, BEFORE = 217.09, TOP = 218.63, LOW = 212.66;
  const X = i => i / LAST * 100, Y = v => (TOP - v) / (TOP - LOW) * 100;
  const when = i => { const m = 570 + i * 5, h = floor(m / 60); return `${h > 12 ? h - 12 : h}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };
  const change = v => { const d = v - BEFORE, up = d >= 0; return [up, `${up ? "+" : "-"}$${Math.abs(d).toFixed(2)} (${up ? "+" : "-"}${Math.abs(d / BEFORE * 100).toFixed(2)}%) ${up ? "↑" : "↓"}`]; };
  const OTHERS = [["AAPL", "Apple", "340.80", -.62], ["MSFT", "Microsoft", "531.95", -.29], ["SHOP", "Shopify", "245.07", 1.48], ["XEQT", "Equity ETF", "45.44", .2]];
  window.TrackMarket = class extends Film {
    constructor(el, o) {
      const line = POINTS.map((p, n) => `${n ? "L" : "M"}${X(p.i).toFixed(2)} ${Y(p.v).toFixed(2)}`).join("");
      super(el, o, "market", cover("TrackMarket", "Live prices, charts, AI research and paper trading for US and Canadian stocks.") +
        `<div class="body" aria-hidden="true"><div class="stock"><div><b>NVIDIA</b><span>NVDA · USD · October 20</span></div><div class="price"><b></b><span></span></div></div>
        <div class="chart">${[TOP, 217.14, 215.64, 214.15, LOW].map(v => `<i class="rule" style="top:${Y(v)}%"><span>$${v}</span></i>`).join("")}<i class="before" style="top:${Y(BEFORE)}%"></i>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none"><defs><linearGradient id="under" x2="0" y2="1"><stop stop-color="#38c785" stop-opacity=".26"/><stop offset="1" stop-color="#38c785" stop-opacity="0"/></linearGradient></defs>
          <path d="${line}V100H0z" fill="url(#under)"/><path class="line" d="${line}"/></svg><i class="tip-dot"></i><div class="cross"><div><span></span><b></b><em></em></div></div></div>
        <div class="others">${OTHERS.map(([s, n, v, c]) => `<div><b>${s}</b><b>$${v}</b><span>${n}</span><em class="${c < 0 ? "down" : ""}">${c < 0 ? "" : "+"}${c.toFixed(2)}% ${c < 0 ? "↓" : "↑"}</em></div>`).join("")}</div></div>`);
      this.length = 20;
      this.chart = this.$(".chart"); this.price = this.$(".price b"); this.move = this.$(".price span"); this.cross = this.$(".cross");
      this.tip = [this.$(".cross span"), this.$(".cross b"), this.$(".cross em")];
      this.at(16);
    }
    // The point at or just before place i, and the height of the line exactly there.
    near(i) { let n = POINTS.length - 1; while (n && POINTS[n].i > i) n--; const a = POINTS[n], b = POINTS[n + 1] || a; return { p: a, y: Y(a.v + (b.v - a.v) * (b === a ? 0 : (i - a.i) / (b.i - a.i))) }; }
    say(el, v) { const [up, text] = change(v); put(el, text); el.classList.toggle("down", !up); }
    at(t) {
      const p = part(t, .7, 8.7), { p: now, y } = this.near(p * LAST);
      css(this.chart, "--p", p.toFixed(4)); css(this.chart, "--y", y.toFixed(2) + "%");
      css(this.chart, "opacity", (1 - part(t, 19.4, 19.9)).toFixed(2));
      put(this.price, "$" + now.v.toFixed(2)); this.say(this.move, now.v);
      // Then the crosshair looks back: to the day's high, on to the low, and up to 11:30.
      const stops = [[10, LAST], [11.6, 16], [13, 16], [14.4, 2], [15.6, 2], [17, 24], [19, 24]];
      let i = LAST;
      for (let n = 1; n < stops.length; n++) if (t >= stops[n - 1][0]) i = stops[n - 1][1] + (stops[n][1] - stops[n - 1][1]) * ease(part(t, stops[n - 1][0], stops[n][0]));
      const at = POINTS.reduce((a, b) => Math.abs(b.i - i) < Math.abs(a.i - i) ? b : a);
      this.cross.classList.toggle("show", t > 9.8 && t < 19);
      css(this.cross, "left", X(at.i).toFixed(2) + "%"); css(this.cross, "--at", Y(at.v).toFixed(2) + "%");
      this.cross.classList.toggle("flip", at.i > LAST * .62);
      put(this.tip[0], when(at.i)); put(this.tip[1], "$" + at.v.toFixed(2)); this.say(this.tip[2], at.v);
    }
  };

  // Fetched once the menu is up, so nothing changes font or pops in while a channel opens.
  addEventListener("load", () => setTimeout(() => {
    ["600 20px Atkinson", "400 20px Atkinson", "20px PixelOperator", "600 20px Ticker", "400 20px Ticker"].forEach(f => document.fonts.load(f));
    SHOTS.forEach(([n]) => { new Image().src = `media/village-${n}.webp`; });
  }, 600));
}
