"use strict";
const $ = s => document.querySelector(s);
const world = $("#world"), grid = $("#grid"), pages = $("#pages"), tip = $("#tip"), channel = $("#channel"), cover = $("#cover");
const still = matchMedia("(prefers-reduced-motion:reduce)"), tall = matchMedia("(max-aspect-ratio:1/1)");
const unit = () => tall.matches ? innerWidth / 880 : Math.min(innerWidth / 1920, innerHeight / 1080);

/* ---------- channels ---------- */
const CHANNELS = [
  { id: "rocade", name: "Rocade", play: "https://playrocade.com", code: "https://github.com/Tofaluu/rocade",
    tile: el => new Rocade(el, { cell: 48 * unit(), plate: [4, 1], walls: 3, seed: 11, html: "<b>ROCADE</b>" }),
    banner: el => new Rocade(el, { cell: (tall.matches ? 118 : 110) * unit(), plate: tall.matches ? [5, 5] : [9, 4], walls: 9, seed: 5,
      html: `<h2 id="ch-title">ROCADE</h2><p>A sliding-robot puzzle game, played alone or live against friends.</p>
             <p class="tech">Unity, C#, ASP.NET Core, SignalR, PostgreSQL</p>` }) },
  { name: "Study Notebook AI", cls: "t-study" },
  { name: "Agent Factory", cls: "t-agent" },
  { name: "VillageSim", cls: "t-village" },
  { name: "TrackMarket", cls: "t-track" },
  { name: "About Me", cls: "t-about", html: "<span>Thomas Liu<small>CS at Waterloo</small></span>" },
  { name: "Resume", cls: "t-resume" }
];

/* ---------- shapes ---------- */
// A rounded rectangle whose sides bow outwards a little, like an old TV. r: corner, b: how far the sides bow.
const bulge = (w, h, r, b, x = 0, y = 0) => {
  const k = r * .42, p = (a, c) => `${(x + a).toFixed(2)} ${(y + c).toFixed(2)}`;
  return `M${p(r, b)}Q${p(w / 2, -b)} ${p(w - r, b)}C${p(w - k, b * 1.6)} ${p(w - b * 1.6, k)} ${p(w - b, r)}Q${p(w + b, h / 2)} ${p(w - b, h - r)}` +
    `C${p(w - b * 1.6, h - k)} ${p(w - k, h - b * 1.6)} ${p(w - r, h - b)}Q${p(w / 2, h + b)} ${p(r, h - b)}` +
    `C${p(k, h - b * 1.6)} ${p(b * 1.6, h - k)} ${p(b, h - r)}Q${p(-b, h / 2)} ${p(b, r)}C${p(b * 1.6, k)} ${p(k, b * 1.6)} ${p(r, b)}Z`;
};
const TILE = bulge(384, 207, 34, 3);
$("#tile-clip-path").setAttribute("d", TILE);
$("#tile-clip-path").setAttribute("transform", `scale(${1 / 384} ${1 / 207})`);

// TV static for the empty slots
{
  const c = document.createElement("canvas"); c.width = 192; c.height = 207;
  const g = c.getContext("2d"), im = g.createImageData(192, 207);
  for (let y = 0; y < 207; y++) {
    const row = 206 + Math.random() * 14 + 7 * Math.sin(y / 9);
    for (let x = 0, n = 0; x < 192; x++) { n = n * .55 + (Math.random() - .5) * 9; const i = (y * 192 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = row + n; im.data[i + 3] = 255; }
  }
  g.putImageData(im, 0, 0);
  document.documentElement.style.setProperty("--noise", `url(${c.toDataURL()})`);
}

/* ---------- grid ---------- */
const frame = '<svg class="frame" viewBox="0 0 384 207" aria-hidden="true"><path d="' + TILE + '"/><path class="ring" d="' + TILE + '"/></svg>';
function buildGrid() {
  grid.textContent = "";
  for (let i = 0; i < (tall.matches ? 12 : 24); i++) {
    const ch = CHANNELS[i], li = document.createElement("li");
    if (!tall.matches) { li.style.gridColumn = (i / 12 | 0) * 4 + i % 4 + 1; li.style.gridRow = (i % 12 / 4 | 0) + 1; }
    if (ch) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "tile"; b.dataset.label = ch.name; b.setAttribute("aria-label", ch.name);
      if (!ch.id) { b.dataset.soon = ""; b.setAttribute("aria-label", ch.name + ", not built yet"); }
      b.innerHTML = `<span class="art ${ch.id ? "" : "plain " + ch.cls}">${ch.id ? "" : ch.html || ch.name}</span>${frame}`;
      li.append(b); ch.el = b;
    } else { li.setAttribute("aria-hidden", "true"); li.innerHTML = `<span class="tile empty"><span class="art"></span>${frame}</span>`; }
    grid.append(li);
  }
  for (const ch of CHANNELS) if (ch.tile) { ch.live?.stop(); ch.live = ch.tile(ch.el.querySelector(".art")); if (!current) ch.live.play(); }
}

/* ---------- things that depend on the window size ---------- */
let page = 0, current = null;
function layout() {
  const u = unit(), dpr = devicePixelRatio || 1;
  document.documentElement.style.setProperty("--line", Math.max(3, Math.round(9 * u * dpr)) / dpr + "px");
  const w = innerWidth / u, h = tall.matches ? 372 : 297, svg = $("#bar-art");
  const a = tall.matches ? 40 : w / 2 - 670, b = tall.matches ? 285 : w / 2 - 270, k = (b - a) * .375;
  const top = `M-9 4H${a}C${a + k} 4 ${b - k} 119 ${b} 119H${w - b}C${w - b + k} 119 ${w - a - k} 4 ${w - a} 4H${w + 9}`;
  const r = 118, cy = (tall.matches ? 142 : 38) + 88, groove = (cx, s) =>
    `M${s < 0 ? -9 : w + 9} ${cy - r + 12}H${cx}A${r} ${r - 6} 0 0 ${s < 0 ? 1 : 0} ${cx} ${cy + r}H${s < 0 ? -9 : w + 9}`;
  const lx = tall.matches ? 128 : 176, G = groove(lx, -1) + groove(w - lx + 4, 1);
  svg.setAttribute("viewBox", `0 0 ${w} ${h}`);
  svg.innerHTML = `<defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#c3c4c9"/><stop offset=".45" stop-color="#d4d4d9"/><stop offset=".8" stop-color="#cdd0d7"/><stop offset="1" stop-color="#cbcfd7"/></linearGradient>
    <clipPath id="bc"><path d="${top}V${h + 9}H-9z"/></clipPath><filter id="bl" x="-5%" y="-60%" width="110%" height="260%"><feGaussianBlur stdDeviation="17"/></filter></defs>
    <g clip-path="url(#bc)" fill="none"><path d="${top}V${h + 9}H-9z" fill="url(#bg)"/>
    <path d="${top}" stroke="#94989d" stroke-width="52" filter="url(#bl)" opacity=".8"/>
    <path d="${G}" stroke="#bfc0c6" stroke-width="7"/><path d="${G}" stroke="#e9e9ee" stroke-width="3" transform="translate(4 6)"/></g>
    <path d="${top}" fill="none" stroke="#27aeea" stroke-width="5"/>`;
  shape();
}
function shape() {
  const w = channel.offsetWidth, h = channel.offsetHeight, u = unit(), r = (tall.matches ? 95 : 145) * u;
  if (w) channel.style.clipPath = `path("${bulge(w, h, r, 9 * u)}")`;
}
let wasTall = tall.matches, resizing;
addEventListener("resize", () => {
  layout();
  clearTimeout(resizing);
  resizing = setTimeout(() => {
    if (wasTall !== tall.matches) { wasTall = tall.matches; turn(0); }
    buildGrid();
    if (current) { anims.forEach(a => a.cancel()); anims = []; world.style.opacity = 0; cover.textContent = ""; fillBanner(current); }
  }, 150);
});

function turn(to) {
  page = to;
  pages.style.transform = page ? `translateX(calc(${-1618 * page} * var(--u)))` : "";
  $("#prev").hidden = page === 0; $("#next").hidden = page === 1;
}
$("#next").onclick = () => { sound("page"); turn(1); $("#prev").focus({ preventScroll: true }); };
$("#prev").onclick = () => { sound("page"); turn(0); $("#next").focus({ preventScroll: true }); };

/* ---------- clock ---------- */
const SEG = { a: "M8 0h32l4 4-7 7H11L4 4z", b: "M46 6l3 3v24l-4 5-6-5V13z", c: "M46 78l3-3V50l-4-5-6 5v21z", d: "M8 84h32l4-4-7-7H11l-7 7z",
  e: "M3 78l-3-3V50l4-5 6 5v21z", f: "M3 6L0 9v24l4 5 6-5V13z", g: "M11 36.500h27l5 5-5 5.500H11l-5-5.500z" };
const DIGITS = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
const SMALL = { A: "M2 34V6l5-5h11l5 5v28M2 20h21", P: "M2 34V1h16l5 5v9l-5 5H2", M: "M2 34V1h26v33M15 1v26" };
let shown = "";
function tick() {
  const now = new Date(), h = now.getHours() % 12 || 12, m = String(now.getMinutes()).padStart(2, "0"), ap = now.getHours() < 12 ? "A" : "P";
  const text = `${h}:${m} ${ap}M`;
  if (text === shown) return;
  shown = text;
  const digit = (n, x) => `<g transform="translate(${x})">${[...DIGITS[n]].map(s => `<path d="${SEG[s]}"/>`).join("")}</g>`;
  const s = String(h);
  const face = (s[1] ? digit(+s[0], -58) + digit(+s[1], 0) : digit(+s[0], 0)) +
    `<g class="colon"><circle cx="75" cy="25" r="6"/><circle cx="75" cy="58" r="6"/></g>` + digit(+m[0], 101) + digit(+m[1], 159) +
    `<g fill="none" stroke="#969698" stroke-width="5" transform="translate(256 46)"><path d="${SMALL[ap]}"/><path d="${SMALL.M}" transform="translate(32)"/></g>`;
  document.querySelectorAll(".clock").forEach(c => c.innerHTML = face);
  $(".clock").setAttribute("aria-label", text);
  $("#date").textContent = now.toLocaleDateString("en-US", { weekday: "short" }) + " " + (now.getMonth() + 1) + "/" + now.getDate();
}
setInterval(tick, 1000);
setTimeout(() => document.body.classList.add("ready"), 3500);

/* ---------- name label ---------- */
let tipTimer;
function showTip(el, wait = 300) {
  clearTimeout(tipTimer);
  tip.classList.remove("show");
  tipTimer = setTimeout(() => {
    tip.textContent = el.dataset.label + (el.dataset.soon !== undefined ? ": not built yet" : "");
    const r = el.getBoundingClientRect(), u = unit(), w = tip.offsetWidth, low = el.closest("#bar");
    const x = Math.max(24 * u, Math.min(innerWidth - w - 24 * u, r.left + r.width / 2 - w / 2));
    tip.style.transform = `translate(${x}px,${(low ? r.top - 100 * u : r.bottom + 14 * u)}px)`;
    tip.classList.add("show");
  }, wait);
}
function hideTip() { clearTimeout(tipTimer); tip.classList.remove("show"); }
const labelled = e => e.target.closest?.("[data-label]");
world.addEventListener("pointerover", e => {
  const el = labelled(e);
  if (e.pointerType === "touch" || el === labelled({ target: e.relatedTarget || world })) return;
  if (el) { sound("hover"); showTip(el); } else hideTip();
});
world.addEventListener("pointerleave", hideTip);
world.addEventListener("focusin", e => { const el = labelled(e); if (el?.matches(":focus-visible")) { sound("hover"); showTip(el); } });
world.addEventListener("focusout", hideTip);

/* ---------- opening and closing a channel ---------- */
// The Wii moves a camera: its distance to the menu goes from Z (whole menu) to 1 (one tile fills the screen).
let anims = [], pushed = false;
function fillBanner(ch) {
  ch.show?.stop();
  shape();
  $("#banner").textContent = "";
  const el = $("#banner").appendChild(document.createElement("div"));
  el.className = "rocade";
  ch.show = ch.banner(el);
  ch.show.play();
}
function zoom(ch) {
  const t = ch.el.getBoundingClientRect(), c = { x: channel.offsetLeft, y: channel.offsetTop, w: channel.offsetWidth, h: channel.offsetHeight };
  const Z = c.w / t.width, C = [c.x + c.w / 2, c.y + c.h / 2], T = [t.left + t.width / 2, t.top + t.height / 2];
  const W = [], K = [], V = [], N = 27;
  for (let i = 0; i <= N; i++) {
    const s = i / N, p = s * s * (3 - 2 * s), S = Z / (Z - (Z - 1) * p), m = [0, 1].map(j => C[j] + (T[j] - C[j]) * (1 - p) * S);
    W.push({ transform: `translate(${m[0] - T[0] * S}px,${m[1] - T[1] * S}px) scale(${S})` });
    V.push({ transform: `translate(${m[0] - t.width / 2 * S}px,${m[1] - t.height / 2 * S}px) scale(${S})` });
    K.push({ transform: `translate(${m[0] - C[0] + c.w / 2 * (1 - S / Z)}px,${m[1] - C[1] + c.h / 2 * (1 - S / Z)}px) scale(${S / Z})` });
  }
  const o = { duration: 450, fill: "both" };
  if (still.matches) return [world.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: "both" }), channel.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 180, fill: "both" })];
  const copy = ch.el.querySelector(".art").cloneNode(true);       // the chosen tile stays lit while the rest goes dark
  copy.style.cssText = `position:absolute;width:${t.width}px;height:${t.height}px`;
  cover.replaceChildren(copy);
  return [
    world.animate(W, o), world.animate([[0, 1], [.07, .95], [.37, .49], [.48, .25], [.56, .14], [.74, 0], [1, 0]].map(([offset, opacity]) => ({ offset, opacity })), o),
    cover.animate(V, o), cover.animate([{ opacity: 1 }, { opacity: 1, offset: .5 }, { opacity: 0, offset: .56 }, { opacity: 0 }], o),
    channel.animate(K, o), channel.animate([{ opacity: 0 }, { opacity: 0, offset: .26 }, { opacity: 1, offset: .52 }, { opacity: 1 }], o)
  ];
}
function open(ch, instant) {
  if (current) return;
  current = ch;
  hideTip(); if (!instant) sound("open");
  document.body.classList.add("away");
  world.inert = true;
  $("#code").href = ch.code; $("#start").href = ch.play;
  channel.style.visibility = "hidden"; channel.hidden = false;    // built during the pause, so the zoom starts clean
  fillBanner(ch);
  setTimeout(() => {
    if (current !== ch) return;
    ch.live.stop();
    channel.style.visibility = "";
    anims = zoom(ch);
    if (instant) anims.forEach(a => a.finish());
    $("#start").focus({ preventScroll: true, focusVisible: byKey });
  }, instant || still.matches ? 0 : 130);
}
async function close() {
  if (!current) return;
  const ch = current, run = anims;
  current = null; sound("back");
  run.forEach(a => a.reverse());
  await Promise.all(run.map(a => a.finished)).catch(() => {});
  if (current) return;
  run.forEach(a => a.cancel()); anims = [];
  world.style.opacity = "";
  ch.show?.stop(); channel.hidden = true; cover.textContent = "";
  world.inert = false;
  document.body.classList.remove("away");
  ch.live.play();
  ch.el.focus({ preventScroll: true, focusVisible: byKey });
}
const go = ch => { if (!current && !anims.length) { history.pushState(null, "", "#" + ch.id); pushed = true; open(ch); } };
const leave = () => { if (pushed) history.back(); else { history.replaceState(null, "", location.pathname); close(); } };
addEventListener("popstate", () => { pushed = false; const ch = CHANNELS.find(c => c.id && "#" + c.id === location.hash); if (ch) { if (!anims.length) open(ch); } else close(); });

$("#menu").onclick = leave;
world.addEventListener("click", e => {
  const el = labelled(e); if (!el) return;
  const ch = CHANNELS.find(c => c.el === el);
  if (ch?.id) go(ch); else if (el.dataset.soon !== undefined) { sound("page"); showTip(el, 0); }
});

/* ---------- keyboard: Tab, Enter and Escape, plus arrow keys on the grid ---------- */
let byKey = false;
addEventListener("pointerdown", () => byKey = false, true);
addEventListener("keydown", e => {
  byKey = true;
  if (e.key === "Escape" && current) return leave();
  if (current && e.key === "Tab") {
    const f = [$("#menu"), $("#code"), $("#start")], i = f.indexOf(document.activeElement);
    e.preventDefault(); f[(i + (e.shiftKey ? -1 : 1) + 3) % 3].focus(); return;
  }
  const n = tall.matches ? 2 : 4, d = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -n, ArrowDown: n }[e.key];
  if (!d || current) return;
  const i = CHANNELS.findIndex(c => c.el === document.activeElement), next = CHANNELS[i < 0 ? 0 : i + d];
  if (next) { e.preventDefault(); next.el.focus(); }
});

/* ---------- sounds: made here with oscillators, off until asked for ---------- */
let audio = null, loud = false;
function note(f, at, len, vol, to = f) {
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + at;
  o.type = "sine"; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .006); g.gain.exponentialRampToValueAtTime(.0001, t + len);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + len);
}
function sound(k) {
  if (!loud) return;
  if (k === "hover") note(1240, 0, .06, .05, 1180);
  if (k === "page") note(520, 0, .12, .07, 760);
  if (k === "open") [392, 587, 784, 1175].forEach((f, i) => note(f, i * .055, .34, .07));
  if (k === "back") [784, 587, 392].forEach((f, i) => note(f, i * .055, .26, .06));
}
$("#sound").onclick = e => {
  loud = !loud; audio ??= new AudioContext(); audio.resume();
  const b = e.currentTarget; b.setAttribute("aria-pressed", loud); b.dataset.label = "Sound: " + (loud ? "on" : "off"); b.setAttribute("aria-label", "Sound");
  sound("open"); showTip(b, 0);
};
$("#sound").setAttribute("aria-label", "Sound");

/* ---------- hand cursor ---------- */
{
  const hand = `<svg xmlns="http://www.w3.org/2000/svg" width="50" height="66" viewBox="0 0 50 66"><defs><linearGradient id="g" x2="0" y2="1"><stop offset=".45" stop-color="#fff"/><stop offset="1" stop-color="#9fd0fb"/></linearGradient></defs>
    <path d="M12 9a5.5 5.5 0 0 1 11 0v15q1-3 5-2.5 3.5.5 4 3.5 1.5-2 4.5-1.5 3.5.5 4 3.5 5-.5 5.5 5 .5 13-3.5 19-1.5 3-1.5 8H17q0-5-3-8-8-8-9-15-.5-6 7-8z" fill="url(#g)" stroke="#111" stroke-width="4" stroke-linejoin="round"/><path d="M24 41l5-3v14" fill="none" stroke="#1583f2" stroke-width="4"/></svg>`;
  if (matchMedia("(pointer:fine)").matches) document.documentElement.style.cursor = `url("data:image/svg+xml,${encodeURIComponent(hand)}") 17 4, pointer`;
}

layout(); buildGrid(); tick();
{ const ch = CHANNELS.find(c => c.id && "#" + c.id === location.hash); if (ch) open(ch, true); }
