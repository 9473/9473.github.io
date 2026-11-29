/* Decorative binary clouds for opt-in code posts; no controls or article edits. */
(() => {
  function init() {
    const content = document.querySelector('.code-flow-content');
    if (!content) return;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const wash = document.createElement('canvas');
    const washCtx = wash.getContext('2d');
    if (!ctx || !washCtx) return;
    canvas.className = 'code-flow-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);

    const section = content.closest('section');
    const title = content.querySelector('h2');
    const notes = [...content.querySelectorAll('.marginnote, .margin-note, .sidenote, aside, .sidebar')];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const print = matchMedia('print');
    let width = 0, height = 0, gw = 0, gh = 0, pixels;
    let density, tones, clearance, plumes = [];
    let worldTop = 0, clipTop = 0, clipBottom = 0, visible = false;
    let dirty = true, raf = 0, last = 0, t = 7;

    const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
    const lerp = (a, b, k) => a + (b - a) * k;
    const fade = x => x * x * x * (x * (x * 6 - 15) + 10);
    function smooth(lo, hi, n) {
      const k = clamp((n - lo) / (hi - lo));
      return k * k * (3 - 2 * k);
    }

    let seed = 94831;
    const order = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      seed = (1664525 * seed + 1013904223) >>> 0;
      const j = Math.floor(seed / 4294967296 * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    const perm = Uint8Array.from({ length: 512 }, (_, i) => order[i & 255]);
    function gradient(h, x, y) {
      switch (h & 7) {
        case 0: return x + y;
        case 1: return x - y;
        case 2: return -x + y;
        case 3: return -x - y;
        case 4: return x;
        case 5: return -x;
        case 6: return y;
        default: return -y;
      }
    }
    function noise(x, y) {
      const fx = Math.floor(x), fy = Math.floor(y), X = fx & 255, Y = fy & 255;
      x -= fx;
      y -= fy;
      const u = fade(x), v = fade(y);
      return lerp(
        lerp(gradient(perm[perm[X] + Y], x, y), gradient(perm[perm[X + 1] + Y], x - 1, y), u),
        lerp(gradient(perm[perm[X] + Y + 1], x, y - 1), gradient(perm[perm[X + 1] + Y + 1], x - 1, y - 1), u), v
      );
    }

    function measure() {
      const w = document.documentElement.clientWidth, h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // The backing store never grows with the article's (potentially huge) height.
      if (w !== width || h !== height || canvas.width !== Math.round(w * dpr)) {
        width = w;
        height = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        gw = Math.max(2, Math.min(220, Math.ceil(w / 5)));
        gh = Math.max(2, Math.min(260, Math.ceil(h / 5)));
        wash.width = gw;
        wash.height = gh;
        pixels = washCtx.createImageData(gw, gh);
        density = new Float32Array(gw * gh);
        tones = new Float32Array(gw * gh);
        clearance = new Float32Array(gw * gh);
      }
      const bounds = content.getBoundingClientRect();
      const body = section.getBoundingClientRect();
      const start = title ? title.getBoundingClientRect().bottom + 40 : bounds.top;
      worldTop = -start;
      clipTop = Math.max(0, start);
      clipBottom = Math.min(height, bounds.bottom);
      visible = clipBottom > clipTop && width > 0 && height > 0;

      // A continuous clear reading column, plus any notes that extend into a margin.
      const protectedAreas = [{ left: body.left - 7, right: body.right + 7, top: 0, bottom: height }];
      for (const note of notes) {
        const r = note.getBoundingClientRect();
        if (r.width && r.height && r.bottom > 0 && r.top < height) {
          protectedAreas.push({ left: r.left - 7, right: r.right + 7, top: r.top - 12, bottom: r.bottom + 12 });
        }
      }
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const x = i / (gw - 1) * width, y = j / (gh - 1) * height;
        let distance = Infinity;
        for (const area of protectedAreas) {
          const dx = Math.max(area.left - x, 0, x - area.right);
          const dy = Math.max(area.top - y, 0, y - area.bottom);
          distance = Math.min(distance, Math.hypot(dx, dy));
        }
        clearance[j * gw + i] = smooth(0, width < 580 ? 16 : 38, distance);
      }
      dirty = false;
    }

    function movePlumes() {
      // Stable document coordinates: scrolling reveals another stretch of the field.
      // Cull distant clouds before evaluating noise, keeping work bounded per frame.
      const drift = t * 15;
      const first = Math.floor((worldTop - drift - 700) / 510);
      const last = Math.ceil((worldTop + height - drift + 700) / 510);
      plumes = [];
      for (let i = first; i <= last; i++) {
        const sway = Math.tanh(Math.sin(t * .18 + i * 2.47) * 1.8);
        plumes.push({
          x: width * (.5 + .44 * sway + .025 * noise(t * .055 + i * 11, 32)),
          y: i * 510 + 100 + drift + 55 * Math.sin(t * .13 + i * 1.9),
          rx: Math.min(190, width * .22) * (1 + .13 * Math.sin(t * .11 + i)),
          ry: 185 + 45 * Math.sin(t * .09 + i * 2.1)
        });
      }
    }

    function field(px, py) {
      const z = t * .14;
      const wx = px + noise(px * .007 + z, py * .005 - z * .7) * 48;
      const wy = py + noise(px * .009 - z * .8 + 17, py * .007 + z) * 34;
      let envelope = 0;
      for (const p of plumes) {
        const dx = (wx - p.x) / p.rx, dy = (wy - p.y) / p.ry;
        envelope += Math.exp(-(dx * dx + dy * dy) * 1.35);
      }
      if (envelope < .025) return 0;
      const mass = .71 + noise(wx * .012 + 13 + z * .7, wy * .009 - z) * .64
        + noise(wx * .027 - z, wy * .021 + z) * .24;
      return clamp((mass * envelope - .07) * 1.85)
        * smooth(0, 12, px) * (1 - smooth(width - 12, width, px));
    }

    function sample(arr, x, y) {
      x = clamp(x / width) * (gw - 1);
      y = clamp(y / height) * (gh - 1);
      const ix = Math.floor(x), iy = Math.floor(y);
      const nx = Math.min(ix + 1, gw - 1), ny = Math.min(iy + 1, gh - 1);
      return lerp(lerp(arr[iy * gw + ix], arr[iy * gw + nx], x - ix),
        lerp(arr[ny * gw + ix], arr[ny * gw + nx], x - ix), y - iy);
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);
      if (!visible) return;
      movePlumes();
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const x = i / (gw - 1) * width, y = j / (gh - 1) * height, index = j * gw + i;
        const edge = smooth(clipTop, clipTop + 28, y) * (1 - smooth(clipBottom - 28, clipBottom, y));
        const d = clearance[index] > .001 && edge > 0 ? field(x, y + worldTop) * clearance[index] * edge : 0;
        const tone = d > .001 ? clamp(.5 + noise(x / 135 + t * .03 + 36, (y + worldTop) / 210 - t * .045) * 1.3) : .5;
        density[index] = d;
        tones[index] = tone;
        const k = index * 4;
        pixels.data[k] = Math.round(lerp(116, 151, tone));
        pixels.data[k + 1] = Math.round(lerp(145, 135, tone));
        pixels.data[k + 2] = Math.round(lerp(192, 184, tone));
        pixels.data[k + 3] = Math.round((smooth(.02, .7, d) * .19 + d * d * .13) * 255);
      }
      washCtx.putImageData(pixels, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, clipTop, width, clipBottom - clipTop);
      ctx.clip();
      ctx.drawImage(wash, 0, 0, width, height);
      ctx.font = '400 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const spacing = 13.5;
      for (let col = 0, x = 3; x < width; x += 9.2, col++) {
        const velocity = 4.5 + 2.5 * Math.sin(col * .47);
        const firstRow = Math.floor((worldTop - t * velocity) / spacing) - 1;
        for (let row = firstRow; ; row++) {
          const worldY = row * spacing + t * velocity;
          const y = worldY - worldTop;
          if (y > height + spacing) break;
          const px = x + Math.sin(worldY * .013 + t * .17 + col * .07) * 4 + noise(col * .08 + t * .03, worldY * .005) * 7;
          const py = y + Math.sin(col * .31 + t * .13) * 3;
          const d = sample(density, px, py);
          if (d < .025) continue;
          const speck = .76 + .24 * Math.sin(col * 64.17 + row * 22.81);
          const alpha = smooth(.025, .88, d) * (.32 + speck * .29);
          ctx.fillStyle = sample(tones, px, py) > .53 ? '#7e78aa' : '#597bad';
          ctx.globalAlpha = clamp(alpha, 0, .78);
          const bit = (Math.floor(col * 17 + row * 31 + Math.sin(col + row) * 7) + Math.floor(t * .24 + col * .14)) % 2;
          ctx.fillText(bit ? '1' : '0', px, py);
          if (d > .2 && (row + col * 3) % 13 === 0) {
            ctx.globalAlpha = alpha * .1;
            ctx.fillRect(px - .35, py - 7, .7, 23);
          }
        }
      }
      ctx.restore();
    }

    function tick(now) {
      raf = 0;
      if (document.hidden || print.matches) { last = 0; return; }
      const changed = dirty;
      if (dirty) measure();
      const elapsed = last ? (now - last) / 1000 : 1 / 30;
      if (changed || elapsed >= 1 / 30) {
        if (!reduced.matches && visible) t += Math.min(elapsed, .1) * 1.25;
        last = now;
        draw();
      }
      if (!reduced.matches && visible) raf = requestAnimationFrame(tick);
      else last = 0;
    }
    function invalidate() {
      dirty = true;
      if (!raf && !document.hidden && !print.matches) raf = requestAnimationFrame(tick);
    }
    function syncMotion() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      last = 0;
      invalidate();
    }
    window.addEventListener('scroll', invalidate, { passive: true });
    window.addEventListener('resize', invalidate, { passive: true });
    window.addEventListener('pageshow', syncMotion);
    window.addEventListener('pagehide', () => { cancelAnimationFrame(raf); raf = 0; last = 0; });
    document.addEventListener('visibilitychange', syncMotion);
    reduced.addEventListener('change', syncMotion);
    print.addEventListener('change', syncMotion);
    new ResizeObserver(invalidate).observe(section);
    document.fonts.ready.then(invalidate);
    invalidate();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
