/* Decorative veiled cobalt scaled-flank motion for opt-in code posts; lives cleanly in side margins. */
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

    // Cinematic "unseen leviathan" parameters: electric cobalt scales gliding in side margins only
    const CONFIG = {
      scales: 0.92,
      intensity: 1.10,
      speed: 0.72,
      veil: 0.50,
      washLight: [152, 160, 248],
      washDeep: [46, 56, 214],
      inkEdge: [148, 154, 236],
      inkMid: [58, 68, 222],
      inkCore: [24, 32, 170],
      glint: [108, 72, 242]
    };

    // Margin-native passes: uX in [0..1] maps inside the chosen side margin (0 = outer edge, 1 = inner margin edge).
    // Never crosses behind the article column, so the page stays completely flat with zero floating-card seam.
    const MARGIN_PASSES = [
      { side: 'right', p0: [-0.22, 1.16], p1: [0.46, 0.78], p2: [0.22, 0.34], p3: [0.62, -0.18], width: 0.40, duration: 8.8, quiet: 1.6 },
      { side: 'left',  p0: [0.58, -0.20], p1: [0.20, 0.28], p2: [0.48, 0.68], p3: [-0.24, 1.16], width: 0.42, duration: 9.0, quiet: 1.9 },
      { side: 'right', p0: [0.34, -0.22], p1: [0.08, 0.28], p2: [0.42, 0.70], p3: [-0.22, 1.18], width: 0.44, duration: 8.6, quiet: 1.7 },
      { side: 'left',  p0: [-0.20, 0.20], p1: [0.44, 0.46], p2: [0.24, 0.84], p3: [0.56, 1.22], width: 0.39, duration: 8.4, quiet: 1.8 },
      { side: 'right', p0: [-0.24, 0.82], p1: [0.38, 0.54], p2: [0.16, 0.20], p3: [0.52, -0.22], width: 0.41, duration: 8.8, quiet: 1.6 },
      { side: 'left',  p0: [0.48, 1.20],  p1: [0.18, 0.74], p2: [0.46, 0.30], p3: [-0.22, -0.18], width: 0.43, duration: 9.2, quiet: 2.0 }
    ];

    let width = 0, height = 0, gw = 0, gh = 0, pixels;
    let fieldArr, sheenArr, wakeArr, clearance;
    let clipTop = 0, clipBottom = 0, visible = false;
    let marginLeftEnd = 0, marginRightStart = 0;
    let dirty = true, raf = 0, last = 0, t = 0;
    let passIdx = 0, passTime = 2.4;

    const CURVE_SAMPLES = 64;
    let curvePts = [];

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
    const cMid = mixRGB(CONFIG.inkMid, CONFIG.inkCore, 0.36);
    const cCore = `rgb(${CONFIG.inkCore[0]},${CONFIG.inkCore[1]},${CONFIG.inkCore[2]})`;
    const cGlint = `rgb(${CONFIG.glint[0]},${CONFIG.glint[1]},${CONFIG.glint[2]})`;

    function cubicBezier(p0, p1, p2, p3, u) {
      const m = 1 - u;
      const b0 = m * m * m, b1 = 3 * m * m * u, b2 = 3 * m * u * u, b3 = u * u * u;
      return [
        b0 * p0[0] + b1 * p1[0] + b2 * p2[0] + b3 * p3[0],
        b0 * p0[1] + b1 * p1[1] + b2 * p2[1] + b3 * p3[1]
      ];
    }

    function buildCurve(pass) {
      const topG = clamp(clipTop / Math.max(1, height), 0, 0.65) * gh;
      const botG = clamp(clipBottom / Math.max(1, height), 0.35, 1) * gh;
      const bandH = Math.max(gh * 0.45, botG - topG);

      // Map margin-local x into actual measured left or right margin grid coordinates
      const leftW = Math.max(gw * 0.14, (marginLeftEnd / Math.max(1, width)) * gw);
      const rightStart = Math.min(gw * 0.86, (marginRightStart / Math.max(1, width)) * gw);
      const rightW = Math.max(gw * 0.14, gw - rightStart);

      curvePts = [];
      let accLen = 0;
      for (let i = 0; i <= CURVE_SAMPLES; i++) {
        const u = i / CURVE_SAMPLES;
        const pt = cubicBezier(pass.p0, pass.p1, pass.p2, pass.p3, u);
        // Subtle muscular undulation along the invisible giant's path
        const waveX = Math.sin(u * 5.0 - t * 1.1) * 0.055;
        const waveY = Math.cos(u * 4.0 - t * 0.85) * 0.018;
        const mx = pt[0] + waveX;
        const x = pass.side === 'left'
          ? mx * leftW
          : gw - mx * rightW;
        const y = topG + (pt[1] + waveY) * bandH;
        if (i > 0) accLen += Math.hypot(x - curvePts[i - 1].x, y - curvePts[i - 1].y);
        curvePts.push({ x, y, s: accLen, u });
      }
      for (let i = 0; i <= CURVE_SAMPLES; i++) {
        const prev = curvePts[Math.max(0, i - 1)];
        const next = curvePts[Math.min(CURVE_SAMPLES, i + 1)];
        const dx = next.x - prev.x, dy = next.y - prev.y;
        const l = Math.hypot(dx, dy) || 1;
        curvePts[i].tx = dx / l;
        curvePts[i].ty = dy / l;
        curvePts[i].nx = -dy / l;
        curvePts[i].ny = dx / l;
      }
      return pass.side === 'left' ? leftW : rightW;
    }

    function measure() {
      const w = document.documentElement.clientWidth, h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      // Backing store stays bounded to viewport dimensions regardless of article length.
      if (w !== width || h !== height || canvas.width !== Math.round(w * dpr)) {
        width = w;
        height = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        gw = Math.max(2, Math.min(200, Math.ceil(w / 7.2)));
        gh = Math.max(2, Math.min(150, Math.ceil(h / 7.2)));
        wash.width = gw;
        wash.height = gh;
        pixels = washCtx.createImageData(gw, gh);
        fieldArr = new Float32Array(gw * gh);
        sheenArr = new Float32Array(gw * gh);
        wakeArr = new Float32Array(gw * gh);
        clearance = new Float32Array(gw * gh);
      }

      const bounds = content.getBoundingClientRect();
      const body = section.getBoundingClientRect();
      const start = title ? title.getBoundingClientRect().bottom + 40 : bounds.top;
      clipTop = Math.max(0, start);
      clipBottom = Math.min(height, bounds.bottom);
      visible = clipBottom > clipTop && width > 0 && height > 0;

      // Track generous side-margin boundaries so flanks glide organically without hitting a hard column cut
      const gutter = width < 760 ? 12 : 44;
      marginLeftEnd = Math.max(0, body.left - gutter);
      marginRightStart = Math.min(width, body.right + gutter);

      const protectedAreas = [{ left: body.left - 12, right: body.right + 12, top: 0, bottom: height }];
      for (const note of notes) {
        const r = note.getBoundingClientRect();
        if (r.width && r.height && r.bottom > 0 && r.top < height) {
          protectedAreas.push({ left: r.left - 10, right: r.right + 10, top: r.top - 12, bottom: r.bottom + 12 });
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
        // Soft wide fade so even on narrower screens there is never a hard vertical strip edge
        clearance[j * gw + i] = smooth(0, width < 580 ? 22 : 76, distance);
      }
      dirty = false;
    }

    function draw(dt) {
      ctx.clearRect(0, 0, width, height);
      if (!visible) return;

      const pass = MARGIN_PASSES[passIdx];
      const totalCycle = pass.duration + pass.quiet;
      if (dt > 0) {
        passTime += dt;
        if (passTime >= totalCycle) {
          passTime -= totalCycle;
          passIdx = (passIdx + 1) % MARGIN_PASSES.length;
        }
      }

      const activePass = MARGIN_PASSES[passIdx];
      const activePhase = passTime / activePass.duration;
      const inQuiet = activePhase > 1.0;

      const marginW = buildCurve(activePass);
      const totalArc = curvePts[CURVE_SAMPLES].s || 1;
      const halfW = clamp(marginW * activePass.width, 7, Math.min(gw, gh) * 0.22);

      // Longitudinal partial-reveal window & smooth tangential scale glide
      const windowSpan = 0.34;
      const windowCenter = lerp(-0.18, 1.18, clamp(activePhase, 0, 1));
      const skinSlide = t * (halfW * 1.48);
      const passEnv = inQuiet ? 0 : (smooth(0.0, 0.18, activePhase) * (1 - smooth(0.80, 1.0, activePhase)));

      fieldArr.fill(0);
      sheenArr.fill(0);
      const wakeDecay = dt > 0 ? Math.pow(0.14, dt * 2.2) : 1;
      for (let k = 0; k < wakeArr.length; k++) wakeArr[k] *= wakeDecay;

      if (passEnv > 0.005) {
        const scalePitchS = Math.max(4.5, halfW * 0.44);
        const pad = halfW * 1.38;
        const segStride = (totalArc / CURVE_SAMPLES) * 1.18;

        for (let ci = 0; ci < CURVE_SAMPLES; ci++) {
          const p = curvePts[ci];
          const distFromWin = Math.abs(p.u - windowCenter) / windowSpan;
          if (distFromWin >= 1.25) continue;
          const lonEnv = Math.pow(clamp(1 - smooth(0.18, 1.15, distFromWin)), 1.15) * passEnv;
          if (lonEnv < 0.01) continue;

          const localHalfW = halfW * (0.86 + 0.18 * Math.sin(p.u * 4.5 + 0.7)) * (0.78 + 0.22 * lonEnv);
          const minX = Math.max(0, Math.floor(p.x - pad));
          const maxX = Math.min(gw - 1, Math.ceil(p.x + pad));
          const minY = Math.max(0, Math.floor(p.y - pad));
          const maxY = Math.min(gh - 1, Math.ceil(p.y + pad));

          for (let y = minY; y <= maxY; y++) {
            const rowOff = y * gw;
            const dy = y - p.y;
            for (let x = minX; x <= maxX; x++) {
              const dx = x - p.x;
              const along = dx * p.tx + dy * p.ty;
              if (Math.abs(along) > segStride) continue;
              const perp = dx * p.nx + dy * p.ny;
              const v = perp / localHalfW;
              const av = Math.abs(v);
              if (av >= 1.22) continue;

              const edgeMask = 1 - smooth(0.68, 1.18, av);
              const cyl = Math.sqrt(Math.max(0, 1 - Math.min(1, av * av)));

              // Overlapping smooth diamond scales sliding tangentially along the curving spine
              const sLocal = p.s + along - skinSlide;
              const uScale = sLocal / scalePitchS;
              const diagA = Math.sin((uScale * 1.05 + v * 2.15) * Math.PI);
              const diagB = Math.sin((uScale * 1.05 - v * 2.15) * Math.PI);
              const imbricate = 0.5 + 0.5 * (diagA * diagB);
              const scaleMicro = lerp(1.0, 0.62 + 0.52 * Math.pow(imbricate, 0.85), CONFIG.scales * 0.72);

              // Sleek off-center specular sheen along the dorsal curve
              const sheenBand = Math.exp(-Math.pow((v - 0.26) / 0.30, 2));
              const sheenVal = sheenBand * (0.55 + 0.45 * imbricate) * edgeMask * lonEnv;

              const val = clamp(edgeMask * (0.55 + 0.45 * cyl) * scaleMicro * lonEnv + sheenVal * 0.26);
              const idx = rowOff + x;
              if (val > fieldArr[idx]) {
                fieldArr[idx] = val;
                sheenArr[idx] = Math.max(sheenArr[idx], sheenVal);
              }
            }
          }
        }
      }

      const inten = CONFIG.intensity;
      const veilAmt = CONFIG.veil;

      for (let j = 0; j < gh; j++) {
        const yPx = j / Math.max(1, gh - 1) * height;
        const edge = smooth(clipTop, clipTop + 32, yPx) * (1 - smooth(clipBottom - 32, clipBottom, yPx));
        for (let i = 0; i < gw; i++) {
          const idx = j * gw + i;
          const clear = clearance[idx] * edge;
          if (clear <= 0.001) {
            fieldArr[idx] = 0;
            pixels.data[idx * 4 + 3] = 0;
            continue;
          }

          const raw = fieldArr[idx];
          const nMist = noise2(i * 0.038 - t * 0.14, j * 0.034 + t * 0.10);
          const nFine = noise2(i * 0.088 + t * 0.22 + 17, j * 0.078 - t * 0.18 + 9);
          const mistCut = lerp(0.0, 0.34, veilAmt) * (0.5 + 0.5 * nMist);
          const revealed = clamp((raw - mistCut) / Math.max(0.25, 1 - mistCut * 0.7));

          wakeArr[idx] = Math.max(wakeArr[idx], revealed * 0.34);

          const wi = clamp(Math.floor(i + nFine * 3.0), 0, gw - 1);
          const wj = clamp(Math.floor(j + nMist * 2.4), 0, gh - 1);
          const dWake = wakeArr[wj * gw + wi] * (0.6 + 0.4 * (nFine * 0.5 + 0.5));

          const d = clamp(Math.pow(Math.max(revealed, dWake), 0.88) * clear);
          fieldArr[idx] = d;

          const k = idx * 4;
          const coreMix = smooth(0.18, 0.86, d);
          const washAlpha = clamp((smooth(0.05, 0.66, d) * 0.23 + d * d * 0.24) * inten, 0, 0.54);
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

      // Crisp monospace 0/1 matrix carrying the sliding smooth-scale sheen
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
        const colDrift = 0.7 + 0.45 * Math.sin(col * 0.67);
        const streamOffset = Math.floor(t * (1.8 + colDrift * 2.0) + col * 2.9);

        for (let row = startRow; row <= endRow; row++) {
          const y = row * cellH + cellH * 0.5;
          const mj = clamp(Math.floor(y / height * gh), 0, gh - 1);
          const idx = mj * gw + mi;
          const d = fieldArr[idx];
          if (d < 0.05) continue;

          const grain = hash2(col * 3 + 11, row * 3 + Math.floor(t * 1.4));
          if (d < 0.16 && grain > d * 5.8) continue;

          const sh = sheenArr[idx];
          const alpha = clamp(smooth(0.05, 0.78, d) * 0.95 * inten, 0.08, 0.98);

          if (sh > 0.48 && d > 0.45) {
            ctx.fillStyle = cGlint;
            if (curFont !== boldFont) { ctx.font = boldFont; curFont = boldFont; }
          } else if (d > 0.58) {
            ctx.fillStyle = cCore;
            if (curFont !== boldFont) { ctx.font = boldFont; curFont = boldFont; }
          } else if (d > 0.28) {
            ctx.fillStyle = cMid;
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
