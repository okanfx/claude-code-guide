/* A framebuffer and the ways to draw on it. Values: 0 clear, 1 ink, 2 half ink. */
(function (root) {
  const { large, small } = root.GLYPHS;
  const SAGE = [184, 200, 164], INK = [27, 40, 32];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  class LCD {
    constructor(canvas, w, h) {
      this.c = canvas; this.g = canvas.getContext('2d');
      this.w = w; this.h = h;
      this.fb = new Uint8Array(w * h);
      this.lum = new Float32Array(w * h);      // what the crystal shows; chases fb
      this.k = 0; this.raf = 0;
    }
    clear() { this.fb.fill(0); }
    set(x, y, v = 1) { x |= 0; y |= 0; if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.fb[y * this.w + x] = v; }
    rect(x, y, w, h, v = 1) { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) this.set(i, j, v); }
    text(x, y, s, v = 1) {
      for (const ch of s) {
        const g = large[ch] || large['?'];
        for (let i = 0; i < 5; i++) { const b = parseInt(g.slice(i * 2, i * 2 + 2), 16); for (let r = 0; r < 7; r++) if (b >> r & 1) this.set(x + i, y + r, v); }
        x += 6;
      }
      return x;
    }
    static smallWidth(s) { return [...s].reduce((a, ch) => a + (small[ch] || small[' '])[0].length + 1, -1); }
    smallText(x, y, s, v = 1) {
      for (const ch of s) {
        const g = small[ch] || small[' '];
        g.forEach((row, r) => [...row].forEach((p, i) => p === '1' && this.set(x + i, y + r, v)));
        x += g[0].length + 1;
      }
    }
    line(x0, y0, x1, y1, v = 1) {
      const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
      for (let e = dx + dy; ;) {
        this.set(x0, y0, v);
        if (x0 === x1 && y0 === y1) break;
        const t = 2 * e;
        if (t >= dy) { e += dy; x0 += sx; }
        if (t <= dx) { e += dx; y0 += sy; }
      }
    }
    // Whole device pixels only, so the grid stays even at any screen density.
    fit(cssWidth) {
      const dpr = root.devicePixelRatio || 1, k = Math.max(1, Math.floor(cssWidth * dpr / this.w + .001));
      if (k !== this.k) { this.k = k; this.c.width = this.w * k; this.c.height = this.h * k; }
      this.c.style.width = this.w * k / dpr + 'px';
      this.paint();
      return this.w * k / dpr;
    }
    show(instant) {
      if (instant || calm.matches) { this.fb.forEach((v, i) => { this.lum[i] = v === 2 ? .42 : v; }); return this.paint(); }
      if (this.raf) return;
      const tick = () => {
        let moving = false;
        for (let i = 0; i < this.fb.length; i++) {
          const goal = this.fb[i] === 2 ? .42 : this.fb[i], d = goal - this.lum[i];
          if (Math.abs(d) > .03) { this.lum[i] += d * (d > 0 ? .42 : .2); moving = true; } else this.lum[i] = goal;
        }
        this.paint();
        this.raf = moving ? requestAnimationFrame(tick) : 0;
      };
      this.raf = requestAnimationFrame(tick);
    }
    paint() {
      const { g, k, w, h, lum } = this;
      if (!k) return;
      const gap = k > 3 ? 1 : 0, bins = new Map();
      g.fillStyle = `rgb(${SAGE})`; g.fillRect(0, 0, w * k, h * k);
      for (let i = 0; i < lum.length; i++) {
        const q = Math.round(lum[i] * 16);
        if (q) { if (!bins.has(q)) bins.set(q, []); bins.get(q).push(i); }
      }
      const off = Math.max(1, Math.round(k * .3));
      for (const [alpha, d, size] of [[.13, off, k], [.6, 0, k], [.9, 0, k - gap]]) for (const [q, list] of bins) {   // shadow on the backing, the gaps, the ink
        g.fillStyle = `rgba(${INK},${alpha * q / 16})`;
        g.beginPath();
        for (const i of list) g.rect((i % w) * k + d, (i / w | 0) * k + d, size, size);
        g.fill();
      }
    }
  }

  /* Links between two neighbouring snapshots: how each object got to its level.
     Returns [fromLevel, toLevel] pairs, level 1 = working level. */
  function links(a, b) {
    const lvl = (s, id) => { const i = s.findIndex(e => e.id === id); return i < 0 ? 0 : s.length - i; };
    const out = [];
    b.forEach((e, i) => {
      const to = b.length - i, stay = lvl(a, e.id);
      if (stay) out.push([stay, to]);
      else for (const p of e.from) { const f = lvl(a, p); if (f) out.push([f, to]); }
    });
    return out;
  }

  /* A finished run as a picture: values at each step, lines for ancestry, verbs underneath. */
  function plate(canvas, steps, cols) {
    const shorten = s => (s.length > 5 ? s.slice(0, 5) : s);
    const deep = Math.max(...steps.map(s => s.stack.length)), PITCH = 13, CW = 18;
    const w = 12 + cols * CW, h = deep * PITCH + 12;
    const lcd = new LCD(canvas, w, h), X = i => 5 + i * CW, Y = l => 5 + (deep - l) * PITCH;
    steps.forEach((s, i) => {
      if (i) for (const [f, t] of links(steps[i - 1].stack, s.stack)) lcd.line(X(i - 1), Y(f), X(i), Y(t), 2);
    });
    steps.forEach((s, i) => {
      s.stack.forEach((e, j) => {
        const t = shorten(root.RPL.format(e.o)), tw = LCD.smallWidth(t), y = Y(s.stack.length - j), x = Math.round(X(i) - tw / 2);
        lcd.rect(x - 1, y - 3, tw + 2, 7, 0); lcd.smallText(x, y - 2, t);
      });
      const cap = s.op.replace(/→.*/, '→'), cw = LCD.smallWidth(cap);
      if (cap) { lcd.rect(Math.round(X(i) - cw / 2) - 1, h - 8, cw + 2, 7, 1); lcd.smallText(Math.round(X(i) - cw / 2), h - 7, cap, 0); }
    });
    return lcd;
  }

  root.LCD = LCD; root.links = links; root.plate = plate;
})(self);
