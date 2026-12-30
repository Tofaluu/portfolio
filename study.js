"use strict";
/* The Study Notebook AI channel. It plays what the app does: click a word, read its meaning, go deeper, and its page opens
   beside the one you were reading. The words are the app's own sample notebook, shortened to fit. */
{
  const w = (key, text = key) => `<u data-w="${key}">${text}</u>`;
  const ANSWER = `<h3>Why 0.1 + 0.2 ≠ 0.3</h3>
    <p>In base 2, 0.1 never ends. A double keeps only 53 bits of it, so this infinite ${w("binary fraction")} is cut off and rounded.</p>
    <p>Each stored value carries a tiny ${w("rounding error")}, and adding them rounds again.</p>`;
  const PAGES = {
    "binary fraction": { means: "A fraction written in base 2, where each digit after the point is worth 1/2, 1/4, 1/8, and so on.",
      html: `<h3>Binary Fractions</h3><p>A fraction ends in base 2 only if its denominator is a power of 2.</p>
        <p>1/10 has a factor of 5, so it repeats forever. It has to be cut off to fit in the ${w("significand")}.</p>` },
    "significand": { means: "The part of a floating-point number that holds its significant digits.",
      html: `<h3>Significand</h3><p>The digits of the number. The exponent only says where the binary point goes.</p>
        <p>The leading 1 is always there, so it is not stored. That is why 52 bits give 53 bits of ${w("", "precision")}.</p>` },
    "rounding error": { means: "The difference between a real number and the closest value the computer can actually store.",
      html: `<h3>Rounding Error</h3><p>A number that falls between two doubles is rounded to the nearest one.</p>
        <p>One rounding is tiny, but errors can be magnified, most of all by ${w("catastrophic cancellation")}.</p>` },
    "catastrophic cancellation": { means: "A large loss of accuracy that happens when two nearly equal numbers are subtracted.",
      html: `<h3>Catastrophic Cancellation</h3><p>The leading digits match, so they cancel. What is left is mostly ${w("", "rounding error")}.</p>
        <p>The fix is to rewrite the formula so the subtraction disappears.</p>` }
  };
  const TRIPS = [["binary fraction", "significand"], ["rounding error", "catastrophic cancellation"]];

  window.Study = class {
    constructor(el, { unit, tall }) {
      this.el = el; this.run = 0;
      el.classList.add("study");
      el.innerHTML = `<div class="cover"><h2 id="ch-title">Study Notebook AI</h2><p>Click any word you don’t know, and its page opens beside your answer.</p></div>
        <div class="desk" aria-hidden="true"><article class="page"><div>${ANSWER}</div></article>${`<article class="page"><div></div></article>`.repeat(2)}
        <div class="card"><b></b><p></p><span>Go deeper</span></div><div class="dot"></div></div>`;
      this.desk = el.querySelector(".desk"); this.pages = [...el.querySelectorAll(".page")]; this.card = el.querySelector(".card"); this.dot = el.querySelector(".dot");
      // How many pages fit: two side by side, or on a phone two stacked, or one when it is short. Squarer screens get smaller text.
      this.fit = 2; this.top = 0;
      if (tall) {
        const u = Math.min(unit, el.clientHeight / 930), room = el.clientHeight / u - 330;
        this.fit = room > 1160 ? 2 : 1; this.top = 330 * u;
        el.style.setProperty("--u", u + "px");
        el.style.setProperty("--ph", (room - 40 * (this.fit + 1)) / this.fit);
      }
      this.pose();
    }
    // A finished moment, for when nothing moves: the answer, with a page open if two fit.
    pose() {
      const [a] = TRIPS[0];
      this.pages[1].firstChild.innerHTML = PAGES[a].html;
      this.word(0, a).classList.add("at");
      this.place(this.fit - 1);
    }
    word(page, key) { return this.pages[page].querySelector(`[data-w="${key}"]`); }
    // Pages past the open ones wait hidden under the last open one. Once more are open than fit, the first slide under the cover.
    place(depth) {
      const shift = Math.max(0, depth - this.fit + 1);
      this.pages.forEach((p, i) => { p.style.setProperty("--i", Math.min(i, depth) - shift); p.classList.toggle("shut", i > depth); });
    }
    clear() {
      this.el.classList.add("now");
      this.el.querySelectorAll(".at").forEach(x => x.classList.remove("at"));
      this.card.classList.remove("show"); this.dot.classList.remove("show");
      this.place(-1);
      this.el.offsetWidth;
      this.el.classList.remove("now");
    }
    stop() { this.run++; }
    play() { if (!matchMedia("(prefers-reduced-motion:reduce)").matches) this.loop(++this.run).catch(e => { if (e !== "stopped") throw e; }); }
    wait(ms, run) { return new Promise((ok, no) => setTimeout(() => run === this.run ? ok() : no("stopped"), ms)); }
    box(x) { const a = x.getBoundingClientRect(), b = this.desk.getBoundingClientRect(); return { x: a.left - b.left, y: a.top - b.top, w: a.width, h: a.height }; }
    async press(target, run) {
      const b = this.box(target);
      this.dot.style.transform = `translate(${b.x + b.w * .6}px,${b.y + b.h * .6}px)`;
      this.dot.classList.add("show");
      await this.wait(640, run);
      this.dot.classList.add("down");
      await this.wait(130, run);
      this.dot.classList.remove("down");
    }
    async deeper(depth, key, run) {
      const word = this.word(depth, key), page = this.pages[depth + 1], card = this.card;
      await this.press(word, run);
      word.classList.add("at");
      card.querySelector("b").textContent = key; card.querySelector("p").textContent = PAGES[key].means;
      // Under the word, or else above it, beside it, or as a last resort above it and over the cover.
      const b = this.box(word), W = this.desk.clientWidth, H = this.desk.clientHeight, w = card.offsetWidth, h = card.offsetHeight, gap = b.h * .3;
      const under = b.y + b.h + gap, over = b.y - gap - h, right = b.x + b.w + gap, left = b.x - gap - w;
      const below = under + h < H - gap, side = !below && over < this.top && (right + w < W - gap ? right : left > gap ? left : 0);
      card.style.left = (side || Math.max(gap, Math.min(W - w - gap * 2, b.x - gap * 2))) + "px";
      card.style.top = (below ? under : side ? H - h - gap : over) + "px";
      card.style.transformOrigin = below ? "20% 0" : side === left ? "100% 50%" : side ? "0 50%" : "20% 100%";
      card.classList.add("show");
      await this.wait(1900, run);
      await this.press(card.querySelector("span"), run);
      card.classList.remove("show"); this.dot.classList.remove("show");
      page.firstChild.innerHTML = PAGES[key].html;
      page.classList.remove("write"); page.offsetWidth; page.classList.add("write");
      this.place(depth + 1);
      await this.wait(3000, run);
    }
    async loop(run) {
      this.clear();
      this.pages[0].classList.remove("write");
      this.place(0);
      await this.wait(1900, run);
      for (let n = 0; ; n++) {
        const [a, b] = TRIPS[n % TRIPS.length];
        await this.deeper(0, a, run);
        await this.deeper(1, b, run);
        for (const d of [1, 0]) {                       // back up, to the word it left from
          this.place(d);
          await this.wait(1300, run);
          this.word(d, d ? b : a).classList.remove("at");
        }
        await this.wait(900, run);
      }
    }
  };
  // Fetched early, so the page never changes font while it opens.
  addEventListener("load", () => ["600 20px NotebookSerif", "400 20px NotebookSans", "600 20px NotebookSans"].forEach(f => document.fonts.load(f)));
}
