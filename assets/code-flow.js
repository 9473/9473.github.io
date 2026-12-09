/* Boundless crisp halftone dot-matrix complex-plane ribbons for opt-in code posts; no controls or article edits. */
(() => {
  function init() {
    const content = document.querySelector('.code-flow-content');
    if (!content) return;

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const probe = document.createElement('canvas');
    const probeCtx = probe.getContext('2d');
    if (!ctx || !probeCtx) return;
    canvas.className = 'code-flow-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    document.body.prepend(canvas);

    const section = content.closest('section');
    const notes = [...content.querySelectorAll('.marginnote, .margin-note, .sidenote, aside, .sidebar')];
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const print = matchMedia('print');

    const CONFIG = {
      step: 5.2,
      speed: 0.78,
      twist: 1.05,
      // Clean electric cobalt -> indigo-violet -> ice-cyan gradient (zero haze on #fefefe)
      stops: [
        [24, 34, 178],
        [62, 72, 224],
        [108, 68, 236],
        [34, 152, 232]
      ]
    };

    const BAYER4 = [
      [0 / 16, 8 / 16, 2 / 16, 10 / 16],
      [12 / 16, 4 / 16, 14 / 16, 6 / 16],
      [3 / 16, 11 / 16, 1 / 16, 9 / 16],
      [15 / 16, 7 / 16, 13 / 16, 5 / 16]
    ];

    const COLOR_BUCKETS = 14;
    const bucketColors = [];
    const bucketLists = Array.from({ length: COLOR_BUCKETS }, () => []);

    const clamp = (n, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, n));
    const lerp = (a, b, k) => a + (b - a) * k;
    function smooth(lo, hi, n) {
      const k = clamp((n - lo) / (hi - lo));
      return k * k * (3 - 2 * k);
    }

    for (let b = 0; b < COLOR_BUCKETS; b++) {
      const k = b / (COLOR_BUCKETS - 1);
      const scaled = k * (CONFIG.stops.length - 1);
      const i = Math.min(CONFIG.stops.length - 2, Math.floor(scaled));
      const f = scaled - i;
      const r = Math.round(lerp(CONFIG.stops[i][0], CONFIG.stops[i + 1][0], f));
      const g = Math.round(lerp(CONFIG.stops[i][1], CONFIG.stops[i + 1][1], f));
      const bl = Math.round(lerp(CONFIG.stops[i][2], CONFIG.stops[i + 1][2], f));
      bucketColors.push(`rgb(${r},${g},${bl})`);
    }

    function norm3(v) {
      const l = Math.hypot(v[0], v[1], v[2]) || 1;
      return [v[0] / l, v[1] / l, v[2] / l];
    }
    function cross3(a, b) {
      return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0]
      ];
    }
    function dot3(a, b) {
      return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    }

    let width = 0, height = 0, cols = 0, rows = 0;
    let densBuf, gradBuf, zBuf, clearance;
    let clipTop = 0, clipBottom = 0, visible = false;
    let leftMarginW = 0, rightMarginStart = 0, rightMarginW = 0;
    let scrollPhase = 0;
    let dirty = true, raf = 0, last = 0, t = 0.6;
    let mouseX = -999, mouseY = -999, mouseActive = false;

    const keyLight = norm3([0.45, -0.78, 0.44]);

    // Boundless vertical complex-plane Joukowski spine running far beyond top (-0.26) & bottom (+1.26) edges
    function sampleMarginSpine(u, side, phaseOff) {
      const s = (u - 0.5) * 2.55;
      const isLeft = side === 'left';
      const dir = isLeft ? 1 : -1;
      const mStart = isLeft ? 0 : rightMarginStart;
      const mW = isLeft ? leftMarginW : rightMarginW;

      // Complex Joukowski perturbation
      const theta = lerp(2.85, -0.78, u);
      const rad = 1.16 + 0.07 * Math.sin(u * Math.PI * 2.4 - t * 0.78 + phaseOff);
      const zx = rad * Math.cos(theta) - 0.14;
      const zy = rad * Math.sin(theta) + 0.22;
      const r2 = zx * zx + zy * zy + 0.08;
      const c2 = 0.68;
      const wy = zy - (c2 * zy) / r2;

      const breath = Math.sin(u * 5.0 - t * 1.1 + phaseOff) * 0.045;
      const mainArc = Math.sin(s * 1.52 - 0.42 + phaseOff * 0.5) * 0.22;
      const outerPull = (s * s) * 0.08;

      // Keep the graceful S-curve centered cleanly inside its own side margin (never colliding with text!)
      const localXNorm = isLeft
        ? (0.44 + mainArc - outerPull + wy * 0.04 + breath)
        : (0.56 - mainArc + outerPull - wy * 0.04 - breath);

      const x = mStart + localXNorm * mW;
      const y = lerp(-0.26, 1.26, u) * height;
      const z = Math.cos(s * 1.62 - 0.3 + phaseOff) * 105 + Math.sin(t * 0.68 + u * 3.0 + phaseOff) * 16;

      const phase = Math.atan2(zy, zx);
      const twist = (lerp(-1.62, 1.72, u) * dir + 0.42 * Math.sin(s * 1.85 - 0.4 + phaseOff) + phase * 0.16)
        * CONFIG.twist + Math.sin(t * 0.82 + u * 3.3 + phaseOff) * 0.12 + scrollPhase * dir;

      return { x, y, z, twist, u };
    }

    function project3(x, y, z, centerX) {
      const fov = 780;
      const scale = fov / Math.max(240, fov - z);
      return {
        x: centerX + (x - centerX) * scale,
        y: height * 0.5 + (y - height * 0.5) * scale,
        scale,
        z
      };
    }

    function measure() {
      const w = document.documentElement.clientWidth, h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const resized = w !== width || h !== height || canvas.width !== Math.round(w * dpr);
      if (resized) {
        width = w;
        height = h;
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        probe.width = 1;
        probe.height = 1;
        probeCtx.createImageData(1, 1);

        cols = Math.max(2, Math.ceil(w / CONFIG.step));
        rows = Math.max(2, Math.ceil(h / CONFIG.step));
        const total = cols * rows;
        densBuf = new Float32Array(total);
        gradBuf = new Float32Array(total);
        zBuf = new Float32Array(total);
        clearance = new Float32Array(total);
      }

      const bounds = content.getBoundingClientRect();
      const body = section.getBoundingClientRect();
      clipTop = 0;
      clipBottom = Math.min(height, bounds.bottom);
      visible = clipBottom > clipTop && width > 0 && height > 0;
      scrollPhase = -bounds.top * 0.00045;

      const gutter = width < 820 ? 10 : 34;
      leftMarginW = Math.max(0, body.left - gutter);
      rightMarginStart = Math.min(width, body.right + gutter);
      rightMarginW = Math.max(0, width - rightMarginStart);

      const protectedAreas = [{ left: body.left - 12, right: body.right + 12, top: 0, bottom: height }];
      for (const note of notes) {
        const r = note.getBoundingClientRect();
        if (r.width && r.height && r.bottom > 0 && r.top < height) {
          protectedAreas.push({ left: r.left - 10, right: r.right + 10, top: r.top - 12, bottom: r.bottom + 12 });
        }
      }
      if (typeof document.querySelectorAll === 'function') {
        for (const toc of document.querySelectorAll('.code-flow-toc')) {
          const r = toc.getBoundingClientRect();
          if (r.width && r.height && r.bottom > 0 && r.top < height) {
            protectedAreas.push({ left: r.left - 14, right: r.right + 18, top: r.top - 14, bottom: r.bottom + 18 });
          }
        }
      }

      const step = CONFIG.step;
      const feather = width < 580 ? 18 : 54;
      for (let r = 0; r < rows; r++) {
        const y = r * step + step * 0.5;
        const rowOff = r * cols;
        for (let c = 0; c < cols; c++) {
          const x = c * step + step * 0.5;
          let distance = Infinity;
          for (const area of protectedAreas) {
            const dx = Math.max(area.left - x, 0, x - area.right);
            const dy = Math.max(area.top - y, 0, y - area.bottom);
            distance = Math.min(distance, Math.hypot(dx, dy));
          }
          clearance[rowOff + c] = smooth(0, feather, distance);
        }
      }
      dirty = false;
    }

    function rasterizeRibbon(side, phaseOff, spineOut) {
      const mW = side === 'left' ? leftMarginW : rightMarginW;
      if (mW < 56) return;

      const mCenterX = side === 'left' ? mW * 0.5 : rightMarginStart + mW * 0.5;
      const step = CONFIG.step;
      const SPINE_N = 92;
      const spine = [];
      for (let i = 0; i <= SPINE_N; i++) {
        spine.push(sampleMarginSpine(i / SPINE_N, side, phaseOff));
      }

      const ribbonScale = clamp(mW / 320, 0.42, 1.15);

      for (let i = 0; i <= SPINE_N; i++) {
        const p = spine[i];
        const prev = spine[Math.max(0, i - 1)];
        const next = spine[Math.min(SPINE_N, i + 1)];
        const T = norm3([next.x - prev.x, next.y - prev.y, next.z - prev.z]);
        let B0 = cross3(T, [0, 0, 1]);
        if (Math.hypot(B0[0], B0[1], B0[2]) < 0.05) B0 = cross3(T, [1, 0, 0]);
        B0 = norm3(B0);
        const N0 = norm3(cross3(B0, T));

        const ct = Math.cos(p.twist), st = Math.sin(p.twist);
        const blade = [
          B0[0] * ct + N0[0] * st,
          B0[1] * ct + N0[1] * st,
          B0[2] * ct + N0[2] * st
        ];
        const sNorm = [
          -B0[0] * st + N0[0] * ct,
          -B0[1] * st + N0[1] * ct,
          -B0[2] * st + N0[2] * ct
        ];

        // Boundless continuous ribbon width (swells organically, never tapers off to a visible end!)
        const wingEnv = (0.86 + 0.24 * Math.sin(p.u * Math.PI * 2.6 - t * 0.85 + phaseOff)
          + 0.12 * Math.cos(p.u * Math.PI * 4.2 + t * 0.45)) * 102 * ribbonScale;

        const nDotL = dot3(sNorm, keyLight);
        const faceLight = 0.34 + 0.66 * Math.abs(nDotL);
        const dirSign = side === 'left' ? 1 : -1;

        const vSamples = 20;
        for (let vi = 0; vi <= vSamples; vi++) {
          const vn = vi / vSamples;
          const v = lerp(-0.34, 1.06, vn) * dirSign;
          const surge = Math.sin(p.u * 15.0 - t * 3.1 + vn * 3.2 + phaseOff);
          const surge2 = Math.cos(p.u * 8.2 - t * 1.9 - vn * 2.4 + phaseOff);
          const vDist = v * wingEnv + surge * 8.0 * ribbonScale * vn * dirSign;

          const wx = p.x + blade[0] * vDist;
          const wy = p.y + blade[1] * vDist;
          const wz = p.z + blade[2] * vDist;

          const proj = project3(wx, wy, wz, mCenterX);
          if (proj.x < -28 || proj.x > width + 28 || proj.y < clipTop - 28 || proj.y > clipBottom + 28) continue;

          const gx = proj.x / step;
          const gy = proj.y / step;

          const crossProfile = vn < 0.22
            ? smooth(0.0, 0.22, vn)
            : Math.pow(clamp(1 - (vn - 0.22) / 0.82), 1.12);
          const rib = 0.78 + 0.22 * (0.5 + 0.5 * surge) + 0.12 * (0.5 + 0.5 * surge2);
          const depthK = clamp((wz + 160) / 310, 0.36, 1.05);
          const rawD = clamp(crossProfile * faceLight * rib * depthK * 1.14);
          if (rawD < 0.03) continue;

          const gVal = clamp(0.5 + 0.46 * Math.sin(p.u * Math.PI * 1.65 - t * 0.42 + vn * 0.9 + phaseOff) + surge * 0.06);

          const rad = Math.max(1.4, (11.5 * ribbonScale) / step);
          const minC = Math.max(0, Math.floor(gx - rad));
          const maxC = Math.min(cols - 1, Math.ceil(gx + rad));
          const minR = Math.max(0, Math.floor(gy - rad));
          const maxR = Math.min(rows - 1, Math.ceil(gy + rad));

          for (let r = minR; r <= maxR; r++) {
            const dy = r - gy;
            const rowOff = r * cols;
            for (let c = minC; c <= maxC; c++) {
              const dx = c - gx;
              const dist = Math.hypot(dx, dy);
              if (dist >= rad) continue;
              const val = rawD * (1 - smooth(rad * 0.25, rad, dist));
              const idx = rowOff + c;
              if (wz > zBuf[idx] - 18) {
                if (val > densBuf[idx] || wz > zBuf[idx] + 12) {
                  densBuf[idx] = Math.max(densBuf[idx] * 0.35, val);
                  gradBuf[idx] = gVal;
                  zBuf[idx] = Math.max(zBuf[idx], wz);
                }
              }
            }
          }
        }
      }

      spineOut.push({
        side,
        phaseOff,
        projPts: spine.map(p => project3(p.x, p.y, p.z + 18, mCenterX))
      });
    }

    function draw() {
      ctx.clearRect(0, 0, width, height);
      if (!visible) return;

      densBuf.fill(0);
      gradBuf.fill(0);
      zBuf.fill(-1e9);

      const ribbons = [];
      rasterizeRibbon('left', 0.3, ribbons);
      rasterizeRibbon('right', 2.45, ribbons);

      for (let b = 0; b < COLOR_BUCKETS; b++) bucketLists[b].length = 0;

      const step = CONFIG.step;
      const maxDotR = step * 0.46;
      const startRow = Math.max(0, Math.floor(clipTop / step) - 1);
      const endRow = Math.min(rows - 1, Math.ceil(clipBottom / step) + 1);

      for (let r = startRow; r <= endRow; r++) {
        const y = r * step + step * 0.5;
        const edgeY = 1 - smooth(clipBottom - 32, clipBottom, y);
        if (edgeY <= 0.001) continue;
        const rowOff = r * cols;
        const bayerRow = BAYER4[r & 3];

        for (let c = 0; c < cols; c++) {
          const idx = rowOff + c;
          const clear = clearance[idx] * edgeY;
          if (clear <= 0.001) continue;
          let d = densBuf[idx] * clear;
          if (d < 0.038) continue;

          const x = c * step + step * 0.5;
          if (mouseActive) {
            const md = Math.hypot(x - mouseX, y - mouseY);
            if (md < 88) {
              d = clamp(d + Math.sin(md * 0.13 - t * 5.6) * (1 - md / 88) * 0.22);
            }
          }

          const bThresh = bayerRow[c & 3];
          if (d < 0.22 && d < bThresh * 0.24) continue;
          const radius = Math.pow(clamp(d), 0.88) * maxDotR;
          if (radius < 0.44) continue;

          const bIdx = Math.min(COLOR_BUCKETS - 1, Math.max(0, Math.round(gradBuf[idx] * (COLOR_BUCKETS - 1))));
          bucketLists[bIdx].push(x, y, radius);
        }
      }

      ctx.save();
      ctx.beginPath();
      ctx.rect(0, clipTop, width, clipBottom - clipTop);
      ctx.clip();
      ctx.drawImage(probe, 0, 0, 1, 1);

      const hasArc = typeof ctx.arc === 'function' && typeof ctx.moveTo === 'function' && typeof ctx.fill === 'function';
      for (let b = 0; b < COLOR_BUCKETS; b++) {
        const list = bucketLists[b];
        if (list.length === 0) continue;
        ctx.fillStyle = bucketColors[b];
        if (hasArc) {
          ctx.beginPath();
          for (let k = 0; k < list.length; k += 3) {
            const x = list[k], y = list[k + 1], rad = list[k + 2];
            ctx.moveTo(x + rad, y);
            ctx.arc(x, y, rad, 0, Math.PI * 2);
          }
          ctx.fill();
        } else {
          for (let k = 0; k < list.length; k += 3) {
            const x = list[k], y = list[k + 1], rad = list[k + 2];
            ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
          }
        }
      }

      // Delicate endless dotted trajectory & gliding square tracking reticles (no Re(z)/Im(z) text!)
      if (typeof ctx.setLineDash === 'function' && typeof ctx.stroke === 'function' && typeof ctx.strokeRect === 'function') {
        const hudColor = 'rgba(24, 34, 152, 0.72)';
        const hudSoft = 'rgba(24, 34, 152, 0.30)';
        const nodeSpacing = 12;

        for (const rb of ribbons) {
          const pts = rb.projPts;
          const n = pts.length - 1;

          ctx.strokeStyle = hudColor;
          ctx.lineWidth = 1.15;
          ctx.setLineDash([1.6, 5.4]);
          ctx.beginPath();
          for (let i = 0; i <= n; i++) {
            if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
            else ctx.lineTo(pts[i].x, pts[i].y);
          }
          ctx.stroke();
          ctx.setLineDash([]);

          const phaseShift = (((t * 2.1 + rb.phaseOff * 3.0) % nodeSpacing) + nodeSpacing) % nodeSpacing;
          for (let rawI = phaseShift; rawI <= n; rawI += nodeSpacing) {
            const i0 = Math.min(n - 1, Math.floor(rawI));
            const f = rawI - i0;
            const pp0 = pts[i0], pp1 = pts[i0 + 1];
            const px = lerp(pp0.x, pp1.x, f);
            const py = lerp(pp0.y, pp1.y, f);
            if (py < clipTop - 12 || py > clipBottom + 12) continue;
            const sc = lerp(pp0.scale, pp1.scale, f);
            const size = 7.2 * clamp(sc, 0.82, 1.18);
            ctx.strokeStyle = hudColor;
            ctx.lineWidth = 1.0;
            ctx.strokeRect(px - size * 0.5, py - size * 0.5, size, size);
            ctx.fillStyle = hudColor;
            ctx.fillRect(px - 1, py - 1, 2, 2);
          }

          // One minimal geometric crosshair gliding smoothly along each side ribbon (no text)
          const focusU = lerp(0.24, 0.76, Math.sin(t * 0.36 + rb.phaseOff) * 0.5 + 0.5);
          const fIdx = clamp(Math.round(focusU * n), 1, n - 1);
          const fp = pts[fIdx];
          if (fp.y >= clipTop && fp.y <= clipBottom) {
            const box = 14;
            ctx.strokeStyle = hudSoft;
            ctx.lineWidth = 0.85;
            ctx.beginPath();
            ctx.moveTo(fp.x - 24, fp.y); ctx.lineTo(fp.x + 24, fp.y);
            ctx.moveTo(fp.x, fp.y - 22); ctx.lineTo(fp.x, fp.y + 22);
            ctx.stroke();
            ctx.strokeStyle = hudColor;
            ctx.lineWidth = 1.05;
            ctx.strokeRect(fp.x - box * 0.5, fp.y - box * 0.5, box, box);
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
        if (!reduced.matches && visible) t += Math.min(elapsed, 0.1) * CONFIG.speed;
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
    window.addEventListener('mousemove', e => {
      mouseX = e.clientX;
      mouseY = e.clientY;
      mouseActive = true;
    }, { passive: true });
    window.addEventListener('mouseleave', () => { mouseActive = false; }, { passive: true });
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
