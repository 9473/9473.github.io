import { geometry, deform, hardware, software } from './silver.js';
const $ = id => document.getElementById(id);
const { min, max, cos, sin, sqrt, PI, abs, floor, round, hypot, exp } = Math;
const TAU = PI * 2, clamp = (v, a = 0, b = 1) => max(a, min(b, v)), smooth = t => t * t * (3 - 2 * t);
const mod = (i, n) => ((i % n) + n) % n;
const stage = $('stage'), photoLayer = $('photos');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
document.querySelector('.site-nav a[href="/Gallery/"]')?.setAttribute('aria-current', 'page');
const entries = new Map();
for (const link of photoLayer.querySelectorAll('a')) {
    if (!entries.has(link.href))
        entries.set(link.href, { src: link.href, name: link.textContent.trim(), aspect: 0 });
}
const items = Array.from(entries.values());
photoLayer.replaceChildren();
stage.insertAdjacentHTML('afterbegin', `
<canvas id="silver" role="img" aria-label="三维银环"></canvas>
<canvas id="near" aria-hidden="true"></canvas>`);
stage.insertAdjacentHTML('beforeend', `
<div class="bar" role="group" aria-label="旋转控制">
<button id="up" aria-label="向上拨动一张" title="向上拨动  ↑"><svg viewBox="0 0 24 24"><path d="m5 15 7-7 7 7"/></svg></button>
<button id="toggle" aria-label="暂停转动" title="暂停转动"><svg viewBox="0 0 24 24"><path id="stateIcon" fill="currentColor" stroke="none" d="M6 5h4v14H6zM14 5h4v14h-4z"/></svg></button>
<button id="down" aria-label="向下拨动一张" title="向下拨动  ↓"><svg viewBox="0 0 24 24"><path d="m5 9 7 7 7-7"/></svg></button>
<button id="detail" aria-label="银环近景" aria-pressed="false" title="银环近景  M"><svg viewBox="0 0 24 24"><circle cx="10.25" cy="10.25" r="6.7"/><path d="m15.3 15.3 5.6 5.6M7.3 10.25h5.9"/><path id="plus" d="M10.25 7.3v5.9"/></svg></button>
</div>`);
stage.insertAdjacentHTML('afterend', `
<dialog id="viewer" aria-label="查看照片">
<button id="close" aria-label="关闭大图" title="关闭  Esc"><svg viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18"/></svg></button>
<button class="turn" id="prev" aria-label="上一张"><svg viewBox="0 0 24 24"><path d="m15 5-7 7 7 7"/></svg></button>
<div class="view"><img id="full" alt=""><div id="caption" aria-live="polite"></div></div>
<button class="turn" id="next" aria-label="下一张"><svg viewBox="0 0 24 24"><path d="m9 5 7 7-7 7"/></svg></button>
</dialog>`);
const viewer = $('viewer');
let W, H, compact, cx, cy, scale, displayW, displayH, ratio, frameWidth;
let mouseX = 0, mouseY = 0, tiltX = 0, tiltY = 0, disturb = 0, spot = 0, model, backend, canvas;
let phase = 0, velocity = 0, direction = 1, goal = null, still = reduced.matches;
let last = 0, held = null, hover = null, focused = null, onBand = false, lightbox = 0, raf = 0, until = 0, idx = -1;
let macro = 0, soloCycle = 0;
let near;
function mountOptics() {
    const pixel = min(2, devicePixelRatio || 1, sqrt(4000000 / (W * H))), c = $('near');
    c.width = round(W * pixel);
    c.height = round(H * pixel);
    near = c.getContext('2d');
    near.scale(pixel, pixel);
}

// A narrow bloom at grazing incidence. Follow the silhouette of a moving
// cross-section of the mesh, interpolating between adjacent slices.
function edge(i) {
    const { N, M, T, P } = model;
    const a = mod(i - 1, M) * 3, b = mod(i + 1, M) * 3;
    const nx = T[b + 1] - T[a + 1], ny = T[a] - T[b];
    const unit = 1 / hypot(nx, ny);
    let u = 0, v = 0, peak = -Infinity;
    for (let j = 0, k = i * N * 3; j < N; j++, k += 3) {
        const value = (nx * P[k] + ny * P[k + 1]) * unit + .025 * P[k + 2];
        if (value > peak) {
            peak = value;
            u = P[k];
            v = P[k + 1];
        }
    }
    return [u, v, Math.atan2(ny, nx)];
}

function gleam(p, u, r, amount) {
    const g = near;
    if (compact && zoom > 0)
        r *= 1 - .65 * smooth(zoom);
    const z = mod(u, TAU) * model.M / TAU, i = floor(z), t = z - i;
    const [x1, y1, theta] = edge(i), [x2, y2] = edge((i + 1) % model.M);
    const x = cx + scale * (x1 + (x2 - x1) * t), y = cy + scale * (y1 + (y2 - y1) * t);
    if (compact && zoom > 0)
        amount *= clamp((displayH - y) / (.17 * displayH));
    g.save();
    g.translate(x, y);
    g.rotate(theta + .07);
    g.globalCompositeOperation = 'lighter';
    function glow(dx, dy, w, h, col, alpha) {
        g.save();
        g.translate(dx, dy);
        g.scale(w, h);
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
        grad.addColorStop(0, 'rgba(' + col + ',' + amount * alpha + ')');
        grad.addColorStop(.24, 'rgba(' + col + ',' + amount * alpha * .51 + ')');
        grad.addColorStop(1, 'rgba(' + col + ',0)');
        g.fillStyle = grad;
        g.fillRect(-1, -1, 2, 2);
        g.restore();
    }
    glow(-r * .035, -r * .3, r * .45, r * 1.26, '95,170,255', .38);
    glow(0, r * .30, r * .48, r * .80, '255,171,79', .31);
    glow(-r * .06, 0, r * .25, r * .51, '215,248,255', .78);
    glow(0, 0, 1.55, r * .74, '249,255,255', .95);
    g.restore();
}

function optics(p) {
    near.clearRect(0, 0, W, H);
    gleam(p, .70 + .29 * sin(.66 * p), .184 * scale, .60 + .39 * cos(p * 1.35 + .13));
    gleam(p, 4.23 + .41 * sin(.84 * p + .5), .105 * scale, .42 + .40 * sin(1.54 * p));
    gleam(p, 2.89 + .25 * sin(.42 * p), .135 * scale, .45 + .42 * cos(1.12 * p - 2.7));
}

// Project the live mesh onto a bank of screen-space tangent planes.
// Dilation by the half-extent of an upright photograph lets its *corner*
// follow a diagonal shoulder without crossing through the metal.
const rim = (() => {
    const N = 160, K = 512;
    const nx = new Float64Array(N), ny = new Float64Array(N), h = new Float64Array(N);
    const low = new Float64Array(K), high = new Float64Array(K), len = new Float64Array(N + 1);
    let start, total, count = 0;
    const west = new Float64Array(K), east = new Float64Array(K);
    const hits = new Uint32Array(65536);
    for (let j = 0; j < N; j++) {
        const a = j * TAU / N;
        nx[j] = cos(a);
        ny[j] = sin(a);
    }
    function project(P, left, right, top, bottom) {
        // Retain every possible tangent point. In a vertical strip, a point
        // more than one strip-width below its maximum cannot support a line
        // of slope <= 1. Apply the same test to the other three directions.
        const dx = (right - left) / K, dy = (bottom - top) / K;
        low.fill(Infinity);
        high.fill(-Infinity);
        west.fill(Infinity);
        east.fill(-Infinity);
        for (let k = 0; k < P.length; k += 3) {
            const x = P[k], y = P[k + 1], i = min(K - 1, floor((x - left) / dx)), j = min(K - 1, floor((y - top) / dy));
            if (y < low[i])
                low[i] = y;
            if (y > high[i])
                high[i] = y;
            if (x < west[j])
                west[j] = x;
            if (x > east[j])
                east[j] = x;
        }
        count = 0;
        for (let k = 0; k < P.length; k += 3) {
            const x = P[k], y = P[k + 1], i = min(K - 1, floor((x - left) / dx)), j = min(K - 1, floor((y - top) / dy));
            if (y - low[i] <= dx || high[i] - y <= dx || x - west[j] <= dy || east[j] - x <= dy)
                hits[count++] = k;
        }
        for (let j = 0; j < N; j++) {
            const x = nx[j], y = ny[j];
            let peak = -Infinity;
            for (let k = 0; k < count; k++) {
                const at = hits[k];
                peak = max(peak, P[at] * x + P[at + 1] * y);
            }
            h[j] = peak;
        }
    }
    function radius(a, w, g, s, height = w / 1.5) {
        const x = cos(a), y = sin(a);
        let r = Infinity;
        for (let j = 0; j < N; j++) {
            const d = nx[j] * x + ny[j] * y;
            if (d > 1e-6)
                r = min(r, (h[j] * s + (abs(nx[j]) * w + abs(ny[j]) * height) * .5 + g) / d);
        }
        return r;
    }
    function measure(s) {
        start = compact ? PI * .5 : 0;
        let lx = 0, ly = 0;
        for (let j = 0; j <= N; j++) {
            const a = start + TAU * j / N, r = radius(a, thumb * .94, air, s);
            const x = r * cos(a), y = r * sin(a);
            if (j)
                len[j] = len[j - 1] + hypot(x - lx, y - ly);
            lx = x;
            ly = y;
        }
        total = len[N];
    }
    function angle(fraction) {
        const cycles = floor(fraction);
        const target = (fraction - cycles) * total;
        let a = 0, b = N;
        while (b - a > 1) {
            const c = (a + b) >> 1;
            if (len[c] < target)
                a = c;
            else
                b = c;
        }
        return start + TAU * (cycles + (a + (target - len[a]) / (len[b] - len[a])) / N);
    }
    // In close-up space the right (or lower) edge is parametrized by screen
    // distance. The spacing and the size of the central photo match Mercury.
    function closeAngle(d, w, height) {
        const transverse = compact ? .50 * W - .516 * W * d - closeX : (.491 + .340 * d) * H - closeY;
        let extent = Infinity;
        for (let j = 0; j < N; j++) {
            const axis = compact ? ny[j] : nx[j], across = compact ? nx[j] : ny[j];
            if (axis > 1e-6)
                extent = min(extent, (h[j] * closeScale + (abs(nx[j]) * w + abs(ny[j]) * height) * .5 + closeAir - transverse * across) / axis);
        }
        return start + Math.atan2(compact ? -transverse : transverse, max(.08 * closeScale, extent));
    }
    // The outer hull can span a shallow hollow in the liquid. Bring each
    // print in by at most the clearance measured to the actual surface.
    function fit(x, y, w, height, g, a, f, case3) {
        const P = model.P, hw = .5 * w / scale, hh = .5 * height / scale;
        let ux = cos(a) * (1 - f) + (compact ? 0 : f), uy = sin(a) * (1 - f) + (compact ? f : 0);
        const norm = max(.01, hypot(ux, uy));
        ux /= norm;
        uy /= norm;
        const margin = (g + max(.55, scale * .0016)) / scale;
        for (let pass = 0; pass < 2; pass++) {
            const px = (x - cx) / scale, py = (y - cy) / scale;
            let best = .24 * .24;
            if (case3)
                best = caseDistance(px, py, case3);
            else
                for (let k = 0; k < P.length; k += 3) {
                    const dx = max(0, abs(P[k] - px) - hw);
                    if (dx * dx >= best)
                        continue;
                    const dy = max(0, abs(P[k + 1] - py) - hh);
                    best = min(best, dx * dx + dy * dy);
                }
            const step = (sqrt(best) - margin) * .88 * scale;
            if (step < .12)
                break;
            x -= ux * step;
            y -= uy * step;
            if (step < .8)
                break;
        }
        return [x, y];
    }
    // The prints stand on the rim like the leaves of a circular file. They
    // share a vertical direction. Their long edges turn with the local radius
    // and the visible face changes as the leaf passes edge-on.
    function sleeve(a, w, height, f) {
        const blend = 1 - smooth(clamp(f / .944));
        if (blend < .00001)
            return null;
        const a0 = a - .23, a1 = a + .23;
        const r0 = radius(a0, 0, 0, scale), r1 = radius(a1, 0, 0, scale);
        const dx = r1 * cos(a1) - r0 * cos(a0), dy = r1 * sin(a1) - r0 * sin(a0);
        const normal = a + Math.atan2(-dx * cos(a) - dy * sin(a), dy * cos(a) - dx * sin(a)) * .33;
        const bank = .181 + .035 * tiltX + .02 * sin(phase * 1.22);
        const roll = -bank * blend, pitch = -(.513 + .042 * tiltY) * blend;
        const longitude = normal + bank;
        // Blend the projected long-edge direction, so a leaf near the seam
        // can open without jumping when its azimuth wraps from +pi to -pi.
        const flat = compact ? -1 : 1;
        let turn = Math.atan2(1.27 * sin(longitude) * blend, cos(longitude) + flat * (1 - blend));
        if (abs(turn) > PI * .5)
            turn -= Math.sign(turn) * PI;
        const depth = clamp(w * .010, 1.0, 1.8) * blend;
        const lens = 5.8 * max(w, height);
        const size = 1 - (.056 + .152 * sin(turn) ** 2) * blend;
        const corners = [], c = cos(roll), s = sin(roll), ct = cos(turn), st = sin(turn), cp = cos(pitch), sp = sin(pitch);
        for (const z of [0, -depth])
            for (const x of [-.5 * w, .5 * w])
                for (const y of [-height * .5, height * .5]) {
                    const X = x * ct - z * st, Z = x * st + z * ct, Y = y * cp - Z * sp;
                    const q = size / (1 - (y * sp + Z * cp) * size / lens);
                    corners.push([(X * c - Y * s) * q, (X * s + Y * c) * q]);
                }
        // Include the back edge of the binding when placing a sleeve.
        corners.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const hull = [];
        for (let pass = 0; pass < 2; pass++) {
            const start = hull.length;
            for (const p of corners) {
                while (hull.length >= start + 2) {
                    const u = hull[hull.length - 2], v = hull[hull.length - 1];
                    if ((v[0] - u[0]) * (p[1] - u[1]) > (v[1] - u[1]) * (p[0] - u[0]))
                        break;
                    hull.pop();
                }
                hull.push(p);
            }
            hull.pop();
            corners.reverse();
        }
        const xs = corners.map(p => p[0]), ys = corners.map(p => p[1]);
        const bounds = [min(...xs), min(...ys), max(...xs), max(...ys)];
        return { turn, pitch, roll, depth, lens, size, hull, bounds, blend };
    }
    function caseRadius(a, case3, g) {
        const x = cos(a), y = sin(a);
        let r = Infinity;
        for (let j = 0; j < N; j++) {
            const d = nx[j] * x + ny[j] * y;
            if (d <= .00001)
                continue;
            let support = 0;
            for (const p of case3.hull)
                support = max(support, -nx[j] * p[0] - ny[j] * p[1]);
            r = min(r, (h[j] * scale + support + g) / d);
        }
        return r;
    }
    function caseDistance(px, py, case3) {
        const { hull, bounds } = case3;
        const lines = hull.map(([x, y], i) => {
            const b = hull[(i + 1) % hull.length], dx = b[0] - x, dy = b[1] - y;
            return { x, y, dx, dy, inv: 1 / (dx * dx + dy * dy) };
        });
        const P = model.P;
        let best = (scale * .24) ** 2;
        for (let index = 0; index < count; index++) {
            const k = hits[index];
            const x = scale * (P[k] - px), bx = max(0, bounds[0] - x, x - bounds[2]);
            if (bx * bx >= best)
                continue;
            const y = scale * (P[k + 1] - py), by = max(0, bounds[1] - y, y - bounds[3]);
            if (by * by + bx * bx >= best)
                continue;
            for (const l of lines) {
                const X = x - l.x, Y = y - l.y, t = clamp((X * l.dx + Y * l.dy) * l.inv);
                const dx = X - l.dx * t, dy = Y - l.dy * t;
                best = min(best, dx * dx + dy * dy);
            }
        }
        return best / (scale * scale);
    }
    // d is the signed distance from the active photo, in evenly spaced
    // steps of arc length. The macro view has a separate, fixed focal point.
    function place(d, span, f, aspect) {
        const solo = span === 1;
        const side = smooth(clamp(abs(d)));
        const wide = angle(solo ? phase / lap() - soloCycle : d / span);
        const far = .5 - .5 * cos(wide - start);
        const small = thumb * (1 - .155 * far);
        const big = frameWidth * (1 - .30 * side);
        // Fit each photograph without cropping its original composition.
        const smallW = min(small, small * .75 * aspect);
        const maxH = solo ? (compact ? .39 : .64) * H : compact ? .39 * H : big / 1.5;
        const bigW = min(big, maxH * aspect);
        const w = smallW + (bigW - smallW) * f, height = w / aspect;
        const space = air + (closeAir - air) * f;
        // Travel along the outside of the rim, never through the metal.
        const shoulder = solo ? 1 : smooth(clamp((span * .5 - abs(d)) / min(.67, span * .18)));
        // A lone photo on the far side has to round the shoulder before
        // the zoom crops the ring. Give it more lead on wide viewports.
        const lead = solo ? 1 + (2 + 2 * max(1, W / H)) * smooth(clamp(abs(wide - start) / 2)) : span === 2 ? 3 : 1;
        const follow = 1 - (1 - f) ** lead;
        const a = wide + (closeAngle(d, bigW, bigW / aspect) - wide) * follow * shoulder;
        const case3 = sleeve(a, w, height, f);
        const g = space * (1 - .26 * (case3?.blend || 0));
        const r = case3 ? caseRadius(a, case3, g) : radius(a, w, g, scale, height);
        const [x, y] = fit(cx + r * cos(a), cy + r * sin(a), w, height, g, a, f, case3);
        return { x, y, w, h: height, g, a, case3, light: 1 - .22 * far * (1 - f) - .57 * side * f };
    }
    // Convert the pointer angle back into perimeter distance. Dragging a
    // photograph on the left, top, or bottom follows the local tangent.
    function fraction(theta) {
        const t = (theta - start) * N / TAU;
        const i = mod(floor(t), N);
        return floor(t / N) + (len[i] + (len[i + 1] - len[i]) * (t - floor(t))) / total;
    }
    return { project, measure, place, fraction };
})();
let zoom = 0, gpuActive = false, baseScale, midX, midY, halfW, halfH, previousFrame = '';
let thumb, air, closeAir, closeX, closeY, closeScale;
function metrics() {
    compact = W / H < .89;
    displayH = H;
    displayW = compact ? W : min(W, Math.ceil(.5 * W + .408 * H));
    frameWidth = compact ? min(W * .59, H * .345) : min(.333 * W, .505 * H);
    const density = min(1, 7.6 / max(items.length, 1));
    thumb = (compact ? min(.178 * W, .155 * H) : min(.145 * W, .18 * H)) * density;
    air = clamp(.084 * thumb, 5, 17);
    closeAir = clamp(.103 * frameWidth, 13, 52);
    const reserve = compact ? min(64, H * .095) : W / H < 1.26 ? min(30, H * .04) : 0;
    const safety = min(W, H) * .033;
    midX = .5 * W;
    midY = (H - reserve) * .5;
    halfW = midX - thumb - air - safety;
    halfH = midY - thumb / 1.5 - air - safety;
    baseScale = min(halfW, halfH) * 1.024;
    closeScale = compact ? max(.92 * W, .53 * H) : max(.59 * W, .814 * H);
}

function setupRenderer(forceCPU) {
    canvas = $('silver');
    previousFrame = '';
    if (!forceCPU)
        try {
            const gl = canvas.getContext('webgl2', { alpha: true, depth: true, antialias: true, preserveDrawingBuffer: false, premultipliedAlpha: true });
            if (gl) {
                model = geometry(480, 128);
                backend = hardware(gl, model);
                gpuActive = true;
                canvas.setAttribute('aria-label', '实时 WebGL 三维银环');
                canvas.addEventListener('webglcontextlost', e => {
                    e.preventDefault();
                    setupRenderer(true);
                    sizeScene();
                    wake();
                }, { once: true });
                return;
            }
        }
        catch (err) {
            console.warn(err);
        }
    const next = canvas.cloneNode(false);
    canvas.replaceWith(next);
    canvas = next;
    canvas.setAttribute('aria-label', '实时三维银环 · 软件渲染');
    gpuActive = false;
    model = geometry(240, 80);
    backend = null;
}

function sizeScene() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    metrics();
    mountOptics();
    if (!canvas)
        setupRenderer(false);
    ratio = gpuActive ? min(2.25, devicePixelRatio || 1, 3200 / max(displayW, displayH), sqrt(5000000 / (displayW * displayH))) : min(1.5, 535 / (baseScale * 2));
    canvas.style.width = displayW + 'px';
    canvas.style.height = displayH + 'px';
    canvas.width = max(1, round(displayW * ratio));
    canvas.height = max(1, round(displayH * ratio));
    if (!gpuActive)
        backend = software(model, canvas);
    previousFrame = '';
}
let limits;
function compose(m) {
    const { P } = m;
    let left = 10, right = -10, top = 10, bottom = -10;
    for (let k = 0; k < P.length; k += 3) {
        left = min(left, P[k]);
        right = max(right, P[k]);
        top = min(top, P[k + 1]);
        bottom = max(bottom, P[k + 1]);
    }
    limits = { left, right, top, bottom };
    if (items.length)
        rim.project(P, left, right, top, bottom);
    const natural = min(baseScale, 2 * halfW / (right - left), 2 * halfH / (bottom - top));
    if (items.length)
        rim.measure(natural);
    const ox = midX - (left + right) * .5 * natural, oy = midY - (top + bottom) * .5 * natural;
    closeX = compact ? .59 * W : .533 * W - right * closeScale;
    closeY = compact ? .50 * H - bottom * closeScale : .65 * H;
    const f = smooth(zoom);
    cx = ox + (closeX - ox) * f;
    cy = oy + (closeY - oy) * f;
    scale = natural + (closeScale - natural) * f;
}

function orbit(p) {
    const signature = [p, tiltX, tiltY, disturb, spot, zoom].join('/');
    if (previousFrame === signature)
        return;
    previousFrame = signature;
    deform(model, p * 2.14 + .13, tiltX, tiltY, disturb, spot);
    compose(model);
    backend(cx, cy, scale, displayW, displayH, ratio);
    optics(p);
}

// Test the actual projected triangles. Return the parameter of the nearest
// visible sheet so that a pinch follows the cursor around the swept surface.
function hitAngle(x, y) {
    if (!model || x > displayW || y > displayH || !scale)
        return null;
    const { P, F, M, N } = model;
    x = (x - cx) / scale;
    y = (y - cy) / scale;
    if (x < limits.left || x > limits.right || y < limits.top || y > limits.bottom)
        return null;
    let front = -2, angle = null;
    for (let i = 0; i < F.length; i += 3) {
        const a = 3 * F[i], b = 3 * F[i + 1], c = 3 * F[i + 2];
        if ((P[a] < x && P[b] < x && P[c] < x) || (P[a] > x && P[b] > x && P[c] > x))
            continue;
        const dx = x - P[a], dy = y - P[a + 1];
        const ax = P[b] - P[a], ay = P[b + 1] - P[a + 1], bx = P[c] - P[a], by = P[c + 1] - P[a + 1];
        const det = ax * by - ay * bx;
        if (det <= 1e-10)
            continue;
        const u = (by * dx - bx * dy) / det, v = (ax * dy - ay * dx) / det;
        if (u >= 0 && v >= 0 && u + v <= 1) {
            const z = (1 - u - v) * P[a + 2] + u * P[b + 2] + v * P[c + 2];
            if (z > front) {
                front = z;
                angle = TAU * floor(i / (N * 6)) / M;
            }
        }
    }
    return angle;
}

// Reuse one DOM node per source throughout zoom, rotation and wraparound.
const slots = items.map(makeSlot);
function makeSlot(item, key) {
    const node = document.createElement('div');
    node.className = 'slot';
    node.dataset.key = key;
    node.innerHTML = '<span class="lift"><span class="case" aria-hidden="true"><span class="edge lhs"></span><span class="edge rhs"></span><span class="edge north"></span><span class="edge south"></span><span class="tile"><img alt="" draggable="false"></span></span><button class="photo"></button></span>';
    const button = node.querySelector('button'), img = node.querySelector('img');
    img.decoding = 'async';
    node.hidden = true;
    img.onload = () => {
        item.aspect = img.naturalWidth / img.naturalHeight;
        wake();
    };
    img.src = item.src;
    button.setAttribute('aria-label', '查看 ' + item.name);
    button.onfocus = () => { if (button.matches(':focus-visible') && !viewer.open) {
        focused = key;
        wake();
    } };
    button.onblur = () => { if (focused === key) {
        focused = null;
        wake();
    } };
    button.onclick = e => { if (e.detail === 0 && !held)
        openPhoto(key); };
    photoLayer.append(node);
    return { node, button, frame: node.querySelector('.case') };
}

// Five phase units give a single print the same one-minute orbit as
// the original layout. Its close-up stays centred throughout the turn.
function lap() { return items.length === 1 ? 5 : items.length; }

function layout() {
    const n = items.length;
    if (!n)
        return;
    idx = n === 1 ? 0 : mod(round(phase), n);
    const f = smooth(zoom);
    for (let i = 0; i < n; i++) {
        if (!items[i].aspect)
            continue;
        const base = n === 1 ? 0 : mod(phase - i + n * .5, n) - n * .5;
        const ad = abs(base);
        const { node, button, frame } = slots[i];
        const expanded = (hover === i || focused === i) && !held && !viewer.open;
        const amount = 1 - f * smooth(clamp((ad - 1.02) / .79));
        if (amount < .002 && !expanded) {
            node.hidden = true;
            continue;
        }
        const pos = rim.place(base, n, f, items[i].aspect);
        const { x, y, w, h, light } = pos;
        const cs = pos.case3;
        const [left, top, right, bottom] = cs ? cs.bounds : [-w * .5, -h * .5, w * .5, h * .5];
        const lift = min(1.5, (W - 24) / (right - left), (H - 24) / (bottom - top));
        const tx = clamp(x, 12 - left * lift, W - 12 - right * lift) - x;
        const ty = clamp(y, 12 - top * lift, H - 12 - bottom * lift) - y;
        node.style.setProperty('--lift', lift);
        node.classList.toggle('expanded', expanded);
        const order = round(10000 + 8800 * sin(pos.a + .18));
        node.style.zIndex = expanded ? 60000 : (cs ? order : ad < .5 ? 3 : ad < 1.5 ? 2 : 1);
        node.style.opacity = expanded ? 1 : amount;
        node.style.setProperty('--light', expanded ? 1 : light);
        node.style.transform = 'translate3d(' + (x - .5 * w) + 'px,' + (y - .5 * h) + 'px,0)';
        node.style.width = w + 'px';
        node.style.height = h + 'px';
        node.style.setProperty('--tx', tx + 'px');
        node.style.setProperty('--ty', ty + 'px');
        // Put a flat, clipped hit surface over the 3D faces. It shares their
        // hover transform, but never steals a click in the transparent corners.
        button.style.left = (left + w * .5) + 'px';
        button.style.top = (top + h * .5) + 'px';
        button.style.width = (right - left) + 'px';
        button.style.height = (bottom - top) + 'px';
        button.style.clipPath = cs ? 'polygon(' + cs.hull.map(([X, Y]) => (X - left) + 'px ' + (Y - top) + 'px').join(',') + ')' : 'none';
        button.style.pointerEvents = amount > .20 || expanded ? 'auto' : 'none';
        button.tabIndex = (i === idx || expanded) ? 0 : -1;
        const style = node.style;
        frame.classList.toggle('flat', !cs);
        if (cs) {
            const vars = { turn: -cs.turn + 'rad', pitch: cs.pitch + 'rad', roll: cs.roll + 'rad',
                depth: cs.depth + 'px', back: -cs.depth * .5 + 'px', lens: cs.lens + 'px', sz: cs.size,
                finish: cs.blend };
            for (const key in vars)
                style.setProperty('--' + key, '' + vars[key]);
        }
        node.hidden = !expanded && (x + right < 0 || x + left > W || y + bottom < 0 || y + top > H);
    }
}

function paused() { return viewer.open || held || onBand || hover !== null || focused !== null; }

function detail() {
    if (zoom === macro)
        soloCycle = round(phase / 5);
    clearHover();
    macro = 1 - macro;
    $('detail').setAttribute('aria-pressed', String(!!macro));
    $('detail').title = macro ? '回到全景  M' : '银环近景  M';
    $('plus').style.display = macro ? 'none' : '';
    stage.classList.toggle('macro', !!macro);
    if (reduced.matches || document.hidden)
        zoom = macro;
    wake();
}
$('detail').onclick = detail;
function wake() {
    if (!W)
        return;
    // Safari can suspend animation frames before image decoding finishes.
    // Paint the requested state once, without spinning a background loop.
    if (document.hidden) {
        if (goal !== null) {
            phase = goal;
            goal = null;
        }
        orbit(phase);
        layout();
        return;
    }
    if (!raf)
        raf = requestAnimationFrame(animate);
}

function animate(now) {
    raf = 0;
    if (document.hidden)
        return;
    // A 12-second interval between frames of the gallery needs only 30 fps
    // when idling. Direct manipulation and inertial movement use display rate.
    if (zoom === macro && !paused() && goal === null && abs(velocity) <= .006 && !still && now - last < (gpuActive ? 30 : 50)) {
        wake();
        return;
    }
    const dt = last ? clamp((now - last) / 1000, 0, .05) : 0;
    last = now;
    if (zoom !== macro) {
        zoom += Math.sign(macro - zoom) * min(abs(macro - zoom), reduced.matches ? 1 : dt * 1.24);
    }
    if (!reduced.matches && !viewer.open) {
        const follow = 1 - exp(-dt * 5);
        if (!held && !still && !paused()) {
            tiltX += follow * (mouseX - tiltX);
            tiltY += follow * (mouseY - tiltY);
        }
        if (!held)
            disturb = disturb < .003 ? 0 : disturb * exp(-dt * 3.7);
    }
    if (!paused()) {
        if (goal !== null) {
            phase += (goal - phase) * (reduced.matches ? 1 : 1 - exp(-10 * dt));
            if (abs(goal - phase) < .001) {
                phase = goal;
                goal = null;
                until = now + 700;
            }
        }
        else if (abs(velocity) > .006) {
            phase += velocity * dt;
            velocity *= exp(-4.2 * dt);
        }
        else if (!still && now >= until) {
            phase += dt * direction / 12;
        }
    }
    orbit(phase);
    layout();
    if (!document.hidden && !viewer.open && (zoom !== macro || (!held && disturb > 0) || (!paused() && (goal !== null || abs(velocity) > .006 || !still))))
        wake();
}

function pauseUI() {
    const label = still ? '自动转动' : '暂停转动';
    $('toggle').title = label + '  Space';
    $('toggle').setAttribute('aria-label', label);
    $('stateIcon').setAttribute('d', still ? 'M7 4 20 12 7 20Z' : 'M6 5h4v14H6zM14 5h4v14h-4z');
}

function clearHover() {
    hover = null;
    onBand = false;
    focused = null;
    stage.classList.remove('metal');
    if (document.activeElement?.classList.contains('photo'))
        document.activeElement.blur();
}

function toggle() {
    clearHover();
    still = !still;
    velocity = 0;
    goal = null;
    until = 0;
    pauseUI();
    wake();
}

function turn(sign) {
    clearHover();
    direction = sign;
    velocity = 0;
    goal = round(goal ?? phase) + sign;
    wake();
}
$('toggle').onclick = toggle;
$('up').onclick = () => turn(-1);
$('down').onclick = () => turn(1);
reduced.addEventListener('change', e => { still = e.matches; disturb = 0; velocity = 0; pauseUI(); wake(); });
function pointer(e) {
    if (e.pointerType === 'touch' || held || viewer.open || e.target.closest('.bar'))
        return;
    const s = e.target.closest('.slot');
    const y = e.clientY - stage.getBoundingClientRect().top;
    const k = s ? Number(s.dataset.key) : null;
    mouseX = clamp(e.clientX / W * 2 - 1, -1, 1);
    mouseY = clamp(y / H * 2 - 1, -1, 1);
    const band = k === null && hitAngle(e.clientX, y) !== null;
    if (k !== hover || band !== onBand) {
        hover = k;
        onBand = band;
        stage.classList.toggle('metal', band);
        if (k !== null || band) {
            velocity = 0;
            goal = null;
        }
        wake();
    }
}
stage.addEventListener('pointermove', e => {
    if (!held) {
        pointer(e);
        return;
    }
    if (held.id !== e.pointerId)
        return;
    const dy = e.clientY - held.y, dx = e.clientX - held.x;
    if (!held.moved && hypot(dx, dy) < 5)
        return;
    held.moved = true;
    const t = performance.now();
    let advance = compact ? (-dx + .12 * dy) / (.516 * W) : (dy - .18 * dx) / (.34 * H);
    if (held.i !== null && zoom < 1) {
        const rx = e.clientX - held.ox, ry = e.clientY - held.oy;
        const theta = Math.atan2(ry, rx), sweep = theta - held.theta;
        const delta = hypot(rx, ry) > .18 * scale ? Math.atan2(sin(sweep), cos(sweep)) : 0;
        held.wheel += rim.fraction(held.theta + delta) - rim.fraction(held.theta);
        held.theta = theta;
        const arc = held.wheel * lap();
        advance = arc + (advance - arc) * smooth(zoom);
    }
    if (held.band !== null) {
        const rx = e.clientX - held.ox, ry = e.clientY - held.oy;
        const theta = Math.atan2(ry, rx), sweep = theta - held.theta;
        const step = hypot(rx, ry) > .125 * scale ? Math.atan2(sin(sweep), cos(sweep)) : 0;
        held.theta = theta;
        held.arc += step;
        advance = held.arc / 1.14;
        if (!reduced.matches) {
            spot = held.band + held.arc;
            disturb = min(1, disturb * .94 + .17 * min(2, hypot(dx, dy) / 26));
        }
    }
    const ds = advance - held.delta;
    const speed = ds / max(.014, (t - held.time) * .001);
    held.v = .58 * held.v + .42 * clamp(speed, -5.2, 5.2);
    if (abs(ds) > .0001)
        direction = Math.sign(ds);
    phase = held.phase + advance;
    held.delta = advance;
    held.time = t;
    stage.classList.add('grabbing');
    wake();
});
stage.addEventListener('pointerleave', () => { if (!held) {
    mouseX = mouseY = 0;
    hover = null;
    onBand = false;
    stage.classList.remove('metal');
    wake();
} });
$('up').parentElement.onpointerenter = () => { hover = null; onBand = false; wake(); };
stage.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || e.target.closest('.bar'))
        return;
    const key = e.target.closest('.slot')?.dataset.key;
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, phase, time: performance.now(), delta: 0, v: 0, moved: false, i: key !== undefined ? +key : null };
    const top = stage.getBoundingClientRect().top;
    held.ox = cx;
    held.oy = cy + top;
    held.band = key === undefined ? hitAngle(e.clientX, e.clientY - top) : null;
    held.theta = Math.atan2(e.clientY - held.oy, e.clientX - held.ox);
    held.arc = 0;
    held.wheel = 0;
    stage.setPointerCapture(e.pointerId);
    clearHover();
    goal = null;
    velocity = 0;
});
function release(e) {
    if (!held || held.id !== e.pointerId)
        return;
    const drag = held;
    held = null;
    stage.classList.remove('grabbing');
    if (stage.hasPointerCapture(e.pointerId))
        stage.releasePointerCapture(e.pointerId);
    if (drag.moved) {
        if (!still && !reduced.matches && performance.now() - drag.time < 110 && Math.sign(drag.v) === direction)
            velocity = drag.v;
        until = performance.now() + 350;
    }
    else if (drag.i !== null && e.type === 'pointerup')
        openPhoto(drag.i);
    else if (e.type === 'pointerup' && (macro || drag.band !== null))
        detail();
    else if (e.type === 'pointerup' && e.pointerType === 'touch')
        toggle();
    wake();
}
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
    stage.addEventListener(type, release);
stage.addEventListener('wheel', e => {
    if (e.ctrlKey || viewer.open || held)
        return;
    const delta = (abs(e.deltaY) >= abs(e.deltaX) ? e.deltaY : e.deltaX) * (e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? H : 1);
    if (!delta)
        return;
    e.preventDefault();
    clearHover();
    goal = null;
    velocity = 0;
    const shift = clamp(delta / (.45 * H), -.68, .68);
    direction = Math.sign(shift);
    phase += shift;
    until = performance.now() + 520;
    wake();
}, { passive: false });
function show(index) {
    lightbox = mod(index, items.length);
    const image = items[lightbox];
    $('full').src = image.src;
    $('full').alt = image.name;
    $('caption').textContent = image.name;
    $('prev').hidden = $('next').hidden = items.length === 1;
}
let openedIndex = -1;
function openPhoto(i) {
    if (!items[i]?.aspect || viewer.open)
        return;
    openedIndex = i;
    clearHover();
    velocity = 0;
    goal = null;
    show(i);
    viewer.showModal();
    $('close').focus({ preventScroll: true });
}
$('close').onclick = () => viewer.close();
viewer.onclick = e => { if (e.target === viewer)
    viewer.close(); };
viewer.onclose = () => {
    const gap = mod(lightbox - round(phase), items.length);
    if (gap && (macro || openedIndex !== lightbox))
        phase = round(phase) + (gap > items.length / 2 ? gap - items.length : gap);
    $('full').removeAttribute('src');
    clearHover();
    until = performance.now() + 850;
    wake();
};
$('next').onclick = () => show(lightbox + 1);
$('prev').onclick = () => show(lightbox - 1);
let swipe;
viewer.addEventListener('touchstart', e => { swipe = e.touches[0].clientX; }, { passive: true });
viewer.addEventListener('touchend', e => { const dx = e.changedTouches[0].clientX - swipe; if (abs(dx) > 50)
    show(lightbox - Math.sign(dx)); }, { passive: true });
document.addEventListener('keydown', e => {
    if (e.altKey || e.ctrlKey || e.metaKey)
        return;
    const s = ({ ArrowUp: -1, ArrowDown: 1, ArrowRight: 1, ArrowLeft: -1 })[e.key];
    if (viewer.open) {
        if (s) {
            e.preventDefault();
            show(lightbox + s);
        }
        return;
    }
    if (s) {
        e.preventDefault();
        turn(s);
    }
    if ((e.code === 'KeyM' || e.key === 'm' || e.key === 'M') && !e.repeat)
        detail();
    if (e.key === 'Escape' && macro)
        detail();
    if (e.code === 'Space' && !e.target.closest('button,a')) {
        e.preventDefault();
        toggle();
    }
    if (e.key === 'Enter' && !e.target.closest('button,a')) {
        e.preventDefault();
        openPhoto(idx);
    }
});
document.addEventListener('visibilitychange', () => {
    last = 0;
    if (document.hidden) {
        cancelAnimationFrame(raf);
        raf = 0;
    }
    else
        wake();
});
// Release any pointer capture when Safari restores a background tab.
window.addEventListener('blur', () => { if (held) {
    held = null;
    stage.classList.remove('grabbing');
} hover = null; onBand = false; wake(); });
let resize;
window.addEventListener('resize', () => { clearTimeout(resize); resize = setTimeout(() => { sizeScene(); wake(); }, 95); });
pauseUI();
sizeScene();
orbit(phase);
layout();
wake();
