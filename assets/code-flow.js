/* Decorative weaving cobalt binary python for opt-in code posts; no controls or article edits. */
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

    // Tuned parameters: Length 75% (225), Intensity default (1.12), Speed 25% (effective 0.625), Dissolve 25% (0.4625)
    const CONFIG = {
      length: 225,
      intensity: 1.12,
      speed: 0.39, // paired with vel = ref * 0.34 => identical calm 25% glide speed with balanced dual-margin weaving
      dissolve: 0.4625,
      washLight: [152, 160, 248],
      washDeep: [50, 60, 218],
      inkEdge: [148, 154, 236],
      inkMid: [60, 70, 224],
      inkCore: [28, 36, 176],
      accent: [104, 66, 238]
    };

    let width = 0, height = 0, gw = 0, gh = 0, pixels;
    let mask, density, tones, trail, clearance;
    let clipTop = 0, clipBottom = 0, visible = false;
    let dirty = true, raf = 0, last = 0, t = 0;

    const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
    const lerp = (a, b, k) => a + (b - a) * k;
    function smooth(lo, hi, n) {
      const k = clamp((n - lo) / (hi - lo));
      return k * k * (3 - 2 * k);
    }

    function hash2(ix, iy) {
      let n = (ix * 374761393 + iy * 668265263) ^ (ix * 1274126177);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    }
    function noise2(x, y) {
      const ix = Math.floor(x), iy = Math.floor(y);
      const fx = x - ix, fy = y - iy;
      const ux = fx * fx * (3 - 2 * fx);
      const uy = fy * fy * (3 - 2 * fy);
      const a = hash2(ix, iy), b = hash2(ix + 1, iy);
      const c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
      return lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2 - 1;
    }

    const mixRGB = (a, b, k) =>
      `rgb(${Math.round(lerp(a[0], b[0], k))},${Math.round(lerp(a[1], b[1], k))},${Math.round(lerp(a[2], b[2], k))})`;
    const cEdge = mixRGB(CONFIG.inkEdge, CONFIG.inkMid, 0.22);
    const cMid = mixRGB(CONFIG.inkMid, CONFIG.inkCore, 0.38);
    const cCore = `rgb(${CONFIG.inkCore[0]},${CONFIG.inkCore[1]},${CONFIG.inkCore[2]})`;
    const cAccent = mixRGB(CONFIG.inkMid, CONFIG.accent, 0.68);

    // =========================================================================
    // KINEMATIC WEAVING GIANT PYTHON (Follow-the-Leader Vertebrae + SDF Splat)
    // =========================================================================
    const serpent = {
      count: CONFIG.length,
      pts: [],
      angle: 0,
      simT: 0.6,
      initialized: false
    };

    function weaveTarget(simT) {
      const topG = clamp(clipTop / Math.max(1, height), 0, 0.65) * gh;
      const botG = clamp(clipBottom / Math.max(1, height), 0.35, 1) * gh;
      const bandH = Math.max(gh * 0.44, botG - topG);
      const cx = gw * 0.5;
      const cy = clamp((topG + botG) * 0.5, gh * 0.34, gh * 0.66);
      const rx = gw * 0.47;
      const ry = Math.min(gh * 0.40, bandH * 0.43);
      // Balanced dwell-and-cross wave keeps lush coils simultaneously alive in both left & right margins
      const sx = Math.tanh(Math.sin(simT * 0.58) * 2.4) / Math.tanh(2.4);
      return {
        x: cx + sx * rx,
        y: cy + Math.sin(simT * 1.16 + 0.4) * ry * 0.92
      };
    }

    function stepSerpent(dt) {
      serpent.simT += dt;
      const ref = Math.min(gw, gh * 1.95);
      const head = serpent.pts[0];
      const tgt = weaveTarget(serpent.simT);
      const dx = tgt.x - head.x;
      const dy = tgt.y - head.y;
      let desired = Math.atan2(dy, dx) + Math.sin(serpent.simT * 4.0 + 1.1) * 0.22;

      let diff = desired - serpent.angle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = 4.4 * dt;
      serpent.angle += clamp(diff, -maxTurn, maxTurn);

      const vel = ref * 0.34;
      head.x = clamp(head.x + Math.cos(serpent.angle) * vel * dt, 6, gw - 6);
      head.y = clamp(head.y + Math.sin(serpent.angle) * vel * dt, 6, gh - 6);

      const seg = ref * 0.0126;
      for (let i = 1; i < serpent.count; i++) {
        const prev = serpent.pts[i - 1];
        const cur = serpent.pts[i];
        const vx = cur.x - prev.x;
        const vy = cur.y - prev.y;
        const d = Math.hypot(vx, vy) || 0.0001;
        cur.x = prev.x + (vx / d) * seg;
        cur.y = prev.y + (vy / d) * seg;
      }
    }

    function resetSerpent() {
      serpent.pts = [];
      const start = weaveTarget(serpent.simT);
      for (let i = 0; i < serpent.count; i++) {
        serpent.pts.push({ x: start.x - i * 0.4, y: start.y });
      }
      const warmSteps = 600;
      for (let k = 0; k < warmSteps; k++) {
        stepSerpent(0.032);
      }
      serpent.initialized = true;
    }

    function radiusAt(i, N) {
      const u = i / (N - 1);
      const headEnd = 3.2;
      const neckEnd = 7.8;
      const swellEnd = Math.min(N * 0.32, 34);
      if (i < headEnd) return lerp(0.28, 0.88, smooth(0, headEnd, i));
      if (i < neckEnd) return lerp(0.88, 0.54, smooth(headEnd, neckEnd, i));
      if (i < swellEnd) return lerp(0.54, 1.24, smooth(neckEnd, swellEnd, i));
      if (u < 0.72) return lerp(1.24, 0.74, smooth(swellEnd / (N - 1), 0.72, u));
      return lerp(0.74, 0.06, Math.pow(smooth(0.72, 1.0, u), 0.82));
    }

    function splatCapsule(ax, ay, bx, by, r, coreBoost, fadeEdge) {
      const pad = r + fadeEdge + 1;
      const minX = Math.max(0, Math.floor(Math.min(ax, bx) - pad));
      const maxX = Math.min(gw - 1, Math.ceil(Math.max(ax, bx) + pad));
      const minY = Math.max(0, Math.floor(Math.min(ay, by) - pad));
      const maxY = Math.min(gh - 1, Math.ceil(Math.max(ay, by) + pad));
      const abx = bx - ax, aby = by - ay;
      const abLen2 = abx * abx + aby * aby || 1e-6;
      const outer = r + fadeEdge;

      for (let y = minY; y <= maxY; y++) {
        const rowOff = y * gw;
        for (let x = minX; x <= maxX; x++) {
          const apx = x - ax, apy = y - ay;
          const proj = clamp((apx * abx + apy * aby) / abLen2, 0, 1);
          const dist = Math.hypot(apx - abx * proj, apy - aby * proj);
          if (dist >= outer) continue;
          const body = 1 - smooth(r * 0.68, outer, dist);
          const inner = 1 - smooth(0, r * 0.78, dist);
          const val = body * (0.86 + 0.14 * inner) * coreBoost;
          const idx = rowOff + x;
          if (val > mask[idx]) mask[idx] = val;
        }
      }
    }

    function splatHead(hx, hy, hang, hs, fadeEdge) {
      const cos = Math.cos(hang), sin = Math.sin(hang);
      const pad = hs * 1.45 + fadeEdge + 1;
      const minX = Math.max(0, Math.floor(hx - pad));
      const maxX = Math.min(gw - 1, Math.ceil(hx + pad));
      const minY = Math.max(0, Math.floor(hy - pad));
      const maxY = Math.min(gh - 1, Math.ceil(hy + pad));

      for (let y = minY; y <= maxY; y++) {
        const rowOff = y * gw;
        for (let x = minX; x <= maxX; x++) {
          const dx = x - hx, dy = y - hy;
          // Local head space: lx forward along snout, ly lateral across cheeks
          const lx = (dx * cos + dy * sin) / hs;
          const ly = (-dx * sin + dy * cos) / hs;
          if (lx < -1.15 || lx > 1.32 || Math.abs(ly) > 1.25) continue;
          // Sculpted tapered diamond-oval python skull width profile
          const halfW = lx >= -0.2
            ? Math.max(0, 0.96 * Math.pow(clamp(1 - (lx + 0.2) / 1.38), 0.68))
            : Math.max(0, 0.96 * Math.pow(clamp(1 - (-0.2 - lx) / 0.95), 0.55));
          const dist = (Math.abs(ly) - halfW) * hs;
          const edge = fadeEdge + hs * 0.14;
          if (dist >= edge) continue;
          const val = (1 - smooth(-hs * 0.16, edge, dist)) * 0.99;
          const idx = rowOff + x;
          if (val > mask[idx]) mask[idx] = val;
        }
      }
    }

    function rasterizeSerpent() {
      mask.fill(0);
      const pts = serpent.pts;
      const N = pts.length;
      const ref = Math.min(gw, gh * 1.95);
      const thickScale = ref * 0.032;
      const fadeEdge = Math.max(0.75, CONFIG.dissolve * 1.7);

      // 1. Muscular undulating torso & python dorsal saddle markings
      for (let i = 0; i < N - 1; i++) {
        const u = i / (N - 1);
        const r = radiusAt(i, N) * thickScale;
        const saddle = 0.5 + 0.5 * Math.sin(i * 0.52);
        const boost = (i < 8 ? 0.98 : (0.82 + 0.18 * saddle)) * (1 - u * 0.14);
        splatCapsule(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, r, boost, fadeEdge);
      }

      // 2. Sculpted diamond-oval python head
      const h0 = pts[0], h1 = pts[2];
      const hang = Math.atan2(h0.y - h1.y, h0.x - h1.x);
      const hs = thickScale * 1.06;
      splatHead(h0.x, h0.y, hang, hs, fadeEdge * 0.75);

      // 3. Occasional swift forked tongue flick (信子)
      const cycle = (t * 0.85 + 1.1) % 3.8;
      if (cycle < 0.44) {
        const ext = Math.sin((cycle / 0.44) * Math.PI);
        const cos = Math.cos(hang), sin = Math.sin(hang);
        const sx = h0.x + cos * hs * 1.04;
        const sy = h0.y + sin * hs * 1.04;
        const tLen = hs * 1.28 * ext;
        const wag = Math.sin(cycle * 34) * hs * 0.14;
        const nx = -sin, ny = cos;
        const mx = sx + cos * tLen * 0.62 + nx * wag * 0.5;
        const my = sy + sin * tLen * 0.62 + ny * wag * 0.5;
        const f1x = sx + cos * tLen + nx * (wag - hs * 0.30 * ext);
        const f1y = sy + sin * tLen + ny * (wag - hs * 0.30 * ext);
        const f2x = sx + cos * tLen + nx * (wag + hs * 0.30 * ext);
        const f2y = sy + sin * tLen + ny * (wag + hs * 0.30 * ext);
        const tr = Math.max(0.45, hs * 0.08);
        splatCapsule(sx, sy, mx, my, tr, 0.88 * ext, 0.55);
        splatCapsule(mx, my, f1x, f1y, tr * 0.85, 0.82 * ext, 0.5);
        splatCapsule(mx, my, f2x, f2y, tr * 0.85, 0.82 * ext, 0.5);
      }
    }

    function measure() {
      const w = document.documentElement.clientWidth, h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // The backing store never grows with the article's (potentially huge) height.
      const resized = w !== width || h !== height || canvas.width !== Math.round(w * dpr);
      if (resized) {
        width = w;
        height = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        gw = Math.max(2, Math.min(200, Math.ceil(w / 7.5)));
        gh = Math.max(2, Math.min(150, Math.ceil(h / 7.5)));
        wash.width = gw;
        wash.height = gh;
        pixels = washCtx.createImageData(gw, gh);
        mask = new Float32Array(gw * gh);
        density = new Float32Array(gw * gh);
        tones = new Float32Array(gw * gh);
        trail = new Float32Array(gw * gh);
        clearance = new Float32Array(gw * gh);
        serpent.initialized = false;
      }

      const bounds = content.getBoundingClientRect();
      const body = section.getBoundingClientRect();
      const start = title ? title.getBoundingClientRect().bottom + 40 : bounds.top;
      clipTop = Math.max(0, start);
      clipBottom = Math.min(height, bounds.bottom);
      visible = clipBottom > clipTop && width > 0 && height > 0;

      // Continuous clear reading column, plus any notes extending into a margin.
      const protectedAreas = [{ left: body.left - 7, right: body.right + 7, top: 0, bottom: height }];
      for (const note of notes) {
        const r = note.getBoundingClientRect();
        if (r.width && r.height && r.bottom > 0 && r.top < height) {
          protectedAreas.push({ left: r.left - 7, right: r.right + 7, top: r.top - 12, bottom: r.bottom + 12 });
        }
      }
      for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
        const x = i / Math.max(1, gw - 1) * width, y = j / Math.max(1, gh - 1) * height;
        let distance = Infinity;
        for (const area of protectedAreas) {
          const dx = Math.max(area.left - x, 0, x - area.right);
          const dy = Math.max(area.top - y, 0, y - area.bottom);
          distance = Math.min(distance, Math.hypot(dx, dy));
        }
        clearance[j * gw + i] = smooth(0, width < 580 ? 16 : 40, distance);
      }

      if (!serpent.initialized && visible) resetSerpent();
      dirty = false;
    }

    function sampleMask(x, y) {
      const ix = clamp(Math.floor(x), 0, gw - 1);
      const iy = clamp(Math.floor(y), 0, gh - 1);
      return mask[iy * gw + ix];
    }

    function draw(dt) {
      ctx.clearRect(0, 0, width, height);
      if (!visible) return;
      if (!serpent.initialized) resetSerpent();

      if (dt > 0) stepSerpent(dt);
      rasterizeSerpent();

      const dis = CONFIG.dissolve;
      const inten = CONFIG.intensity;
      const trailDecay = dt > 0 ? Math.pow(0.08 + 0.56 * clamp(dis / 1.25), dt * 2.4) : 1;

      for (let j = 0; j < gh; j++) {
        const yPx = j / Math.max(1, gh - 1) * height;
        const edge = smooth(clipTop, clipTop + 28, yPx) * (1 - smooth(clipBottom - 28, clipBottom, yPx));
        for (let i = 0; i < gw; i++) {
          const idx = j * gw + i;
          const clear = clearance[idx] * edge;
          if (clear <= 0.001) {
            density[idx] = 0;
            trail[idx] *= 0.8;
            pixels.data[idx * 4 + 3] = 0;
            continue;
          }

          const baseD = mask[idx];
          trail[idx] = Math.max(trail[idx] * trailDecay, baseD * (0.48 * dis));

          // Preserve sculpted python silhouette core while feathering edges into cobalt mist
          const edgeFactor = 1 - smooth(0.40, 0.86, baseD);
          const n1 = noise2(i * 0.065 - t * 0.42, j * 0.058 - t * 0.36);
          const n2 = noise2(i * 0.10 + t * 0.34 + 17, j * 0.085 - t * 0.44 + 9);
          const disp = 0.75 + 5.2 * dis * (0.14 + edgeFactor * 0.96);

          const dMain = sampleMask(i + n1 * disp, j + n2 * disp);
          const wi = clamp(Math.floor(i + n2 * 3.4 * dis), 0, gw - 1);
          const wj = clamp(Math.floor(j + n1 * 2.9 * dis - 1.0 * dis), 0, gh - 1);
          const dTrail = trail[wj * gw + wi] * (0.68 + 0.32 * (n1 * 0.5 + 0.5));

          let d = Math.max(dMain, dTrail);
          const ripple = 0.90 + 0.14 * Math.sin(j * 0.15 - t * 2.4 + n1 * 2.4);
          d = clamp(Math.pow(d, 0.85) * ripple * clear);

          const tone = clamp(0.5 + noise2(i * 0.05 + t * 0.22 + 31, j * 0.045 - t * 0.28) * 0.9);
          density[idx] = d;
          tones[idx] = tone;

          const k = idx * 4;
          const coreMix = smooth(0.16, 0.86, d);
          const washAlpha = clamp((smooth(0.05, 0.64, d) * 0.25 + d * d * 0.23) * inten, 0, 0.55);
          pixels.data[k] = Math.round(lerp(CONFIG.washLight[0], CONFIG.washDeep[0], coreMix));
          pixels.data[k + 1] = Math.round(lerp(CONFIG.washLight[1], CONFIG.washDeep[1], coreMix));
          pixels.data[k + 2] = Math.round(lerp(CONFIG.washLight[2], CONFIG.washDeep[2], coreMix));
          pixels.data[k + 3] = Math.round(washAlpha * 255);
        }
      }

      washCtx.putImageData(pixels, 0, 0);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, clipTop, width, clipBottom - clipTop);
      ctx.clip();
      ctx.drawImage(wash, 0, 0, width, height);

      // Crisp monospace 0/1 matrix aligned on a clean graphic grid
      const cellW = 8.4;
      const cellH = 11.8;
      const regularFont = '400 10.5px "JetBrains Mono", ui-monospace, monospace';
      const boldFont = '600 10.5px "JetBrains Mono", ui-monospace, monospace';
      let curFont = '';

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const cols = Math.ceil(width / cellW);
      const startRow = Math.max(0, Math.floor(clipTop / cellH) - 1);
      const endRow = Math.min(Math.ceil(height / cellH), Math.ceil(clipBottom / cellH) + 1);

      for (let col = 0; col < cols; col++) {
        const x = col * cellW + cellW * 0.5;
        const mi = clamp(Math.floor(x / width * gw), 0, gw - 1);
        const colDrift = 0.85 + 0.55 * Math.sin(col * 0.71);
        const streamOffset = Math.floor(t * (2.2 + colDrift * 2.4) + col * 2.9);

        for (let row = startRow; row <= endRow; row++) {
          const y = row * cellH + cellH * 0.5;
          const mj = clamp(Math.floor(y / height * gh), 0, gh - 1);
          const idx = mj * gw + mi;
          const d = density[idx];
          if (d < 0.055) continue;

          const speck = hash2(col * 3 + 7, row * 3 + Math.floor(t * 1.8));
          if (d < 0.16 && speck > d * 5.8) continue;

          const tone = tones[idx];
          const cascade = 0.88 + 0.16 * Math.sin(row * 0.24 - t * 3.0 + col * 0.18);
          const alpha = clamp(smooth(0.05, 0.76, d) * 0.95 * inten * cascade, 0.08, 0.98);

          if (d > 0.60) {
            ctx.fillStyle = tone > 0.68 ? cAccent : cCore;
            if (curFont !== boldFont) { ctx.font = boldFont; curFont = boldFont; }
          } else if (d > 0.28) {
            ctx.fillStyle = tone > 0.72 ? cAccent : cMid;
            if (curFont !== regularFont) { ctx.font = regularFont; curFont = regularFont; }
          } else {
            ctx.fillStyle = cEdge;
            if (curFont !== regularFont) { ctx.font = regularFont; curFont = regularFont; }
          }

          ctx.globalAlpha = alpha;
          const bit = hash2(col + 19, row - streamOffset) > 0.48 ? '1' : '0';
          ctx.fillText(bit, x, y);
        }
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function tick(now) {
      raf = 0;
      if (document.hidden || print.matches) { last = 0; return; }
      const changed = dirty;
      if (dirty) measure();
      const elapsed = last ? (now - last) / 1000 : 1 / 30;
      if (changed || elapsed >= 1 / 30) {
        const dt = (!reduced.matches && visible) ? Math.min(elapsed, 0.1) * CONFIG.speed : 0;
        t += dt;
        last = now;
        draw(dt);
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
