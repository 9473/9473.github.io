// Animated silver surface. The WebGL and software renderers share the mesh.
// Coordinates are right/down/out, with the origin at the centre of the ring.
export { geometry, deform, hardware, software };
const { min, max, cos, sin, sqrt, PI, abs, floor, exp } = Math;
const TAU = PI * 2, clamp = (v, a = 0, b = 1) => max(a, min(b, v));
function geometry(M, N) {
    const S = M * N, P = new Float32Array(3 * S), V = new Float32Array(3 * S), F = new Uint16Array(6 * S);
    const T = new Float32Array(3 * M), U = new Float32Array(2 * M), sweep = new Float32Array(M * 4);
    const cs = new Float32Array(N), sn = new Float32Array(N);
    for (let j = 0; j < N; j++) {
        cs[j] = cos(j * TAU / N);
        sn[j] = sin(j * TAU / N);
    }
    for (let i = 0, k = 0; i < M; i++) {
        U[2 * i] = cos(TAU * i / M);
        U[2 * i + 1] = sin(TAU * i / M);
        for (let j = 0; j < N; j++) {
            const a = i * N + j, b = ((i + 1) % M) * N + j, c = i * N + (j + 1) % N, d = ((i + 1) % M) * N + (j + 1) % N;
            F[k++] = a;
            F[k++] = b;
            F[k++] = c;
            F[k++] = c;
            F[k++] = b;
            F[k++] = d;
        }
    }
    return { M, N, P, V, F, T, U, sweep, cs, sn };
}

function deform(m, time, viewX, viewY, impulse, at) {
    const { M, N, P, V, T, U, sweep, cs, sn } = m;
    // Two independent travelling waves exchange mass between opposite
    // arcs. The phase is reversible and does not depend on frame rate.
    const a = time * .61, b = time * .94;
    const lean = .753 + .082 * sin(a * .93 + .3) + viewX * .15;
    const tilt = .952 + .061 * sin(.94 * a + .2) + viewY * .103;
    const ca = cos(lean), sa = sin(lean), ct = cos(tilt), st = sin(tilt);
    const size = 1 + .016 * sin(1.9 * a);
    for (let i = 0; i < M; i++) {
        const u = i * TAU / M, p = 2 * u - a, q = 3 * u + .82 * a + .5;
        const dx = U[i * 2], dy = U[i * 2 + 1];
        const excite = impulse * exp(10 * (cos(u - at) - 1));
        const r = size + .033 * sin(p - 1.33) + .019 * cos(q + .44) + .011 * sin(5 * u - 1.4 * b + .6) + .048 * excite;
        const z = .055 * sin(p + .36) + .021 * cos(q - .1) + .007 * sin(5 * u - 1.6 * b) + excite * .09;
        const y = dy * r * ct - z * st;
        T[3 * i] = dx * r * ca + y * sa;
        T[3 * i + 1] = -dx * r * sa + y * ca;
        T[3 * i + 2] = dy * r * st + z * ct;
        const thickness = .158 + .048 * sin(u + .15) + .041 * cos(p - 2.3) + .012 * sin(q + .88) + .007 * cos(5 * u - 1.6 * b + .8);
        sweep[4 * i] = thickness * (1 + .20 * excite);
        sweep[4 * i + 1] = .698 + .23 * cos(p + .7) + .074 * sin(q);
        sweep[4 * i + 2] = u + .57 * sin(p - .54) + .27 * cos(q - .9) - b * .51 + .38 * excite;
        sweep[4 * i + 3] = .4 * cos(p + .8) + .31 * sin(q - 1.3) + .15 * cos(5 * u - 1.31 * b);
    }
    for (let i = 0; i < M; i++) {
        const u = i * TAU / M, h = 3 * i, im = ((i + M - 1) % M) * 3, ip = ((i + 1) % M) * 3;
        let tx = T[ip] - T[im], ty = T[ip + 1] - T[im + 1], tz = T[ip + 2] - T[im + 2];
        const zt = 1 / sqrt(tx * tx + ty * ty + tz * tz);
        tx *= zt;
        ty *= zt;
        tz *= zt;
        // Orthonormal frame in the plane normal to the curved spine.
        const x = U[2 * i], y = U[2 * i + 1], ex = x * ca + y * ct * sa, ey = -x * sa + y * ct * ca, ez = y * st;
        let bx = ey * tz - ez * ty, by = ez * tx - ex * tz, bz = ex * ty - ey * tx;
        const iz = 1 / sqrt(bx * bx + by * by + bz * bz);
        bx *= iz;
        by *= iz;
        bz *= iz;
        const rx = ty * bz - tz * by, ry = tz * bx - tx * bz, rz = tx * by - ty * bx;
        const w = sweep[4 * i], ecc = sweep[4 * i + 1], twist = sweep[4 * i + 2], wave = sweep[4 * i + 3];
        const ct0 = cos(twist), st0 = sin(twist), r0 = w / sqrt(ecc), r1 = w * sqrt(ecc);
        const xx = (rx * ct0 + bx * st0) * r0, xy = (ry * ct0 + by * st0) * r0, xz = (rz * ct0 + bz * st0) * r0;
        const yx = (bx * ct0 - rx * st0) * r1, yy = (by * ct0 - ry * st0) * r1, yz = (bz * ct0 - rz * st0) * r1;
        const phi = 2.45 * wave - .9 * sin(u + b * .78) + .12 * b;
        const f1 = cos(phi) * .127, f2 = sin(phi) * .127;
        const k3 = 2 * u - 1.6 * b + 2 * wave, k4 = 3 * u + 2.14 * wave + b * .49, k5 = 3 * u - 1.25 * b + 3.5 * wave;
        const g1 = cos(k3) * .047, g2 = sin(k3) * .047, m1 = cos(k4) * .031, m2 = sin(k4) * .031;
        const n1 = cos(k5) * .019, n2 = sin(k5) * .019;
        const strand = .016 * cos(3 * u + a), fillet = .009 * sin(4 * u - b), fold = .003 * cos(6 * u - 1.7 * b);
        const pull = .052 * sin(3 * u - b * .75 - .8) + .024 * cos(5 * u + b + 1);
        for (let j = 0, k = h * N; j < N; j++, k += 3) {
            const s = sn[j], c = cs[j], c2 = c * c - s * s, s2 = 2 * s * c, c3 = c2 * c - s2 * s, s3 = s2 * c + c2 * s;
            const c4 = c2 * c2 - s2 * s2, s4 = 2 * s2 * c2, c5 = c4 * c - s4 * s, s5 = c4 * s + s4 * c;
            const r = 1 + c3 * f1 + s3 * f2 + c2 * g1 + s2 * g2 + c4 * m1 + s4 * m2 + c5 * n1 + s5 * n2
                + strand * ((c3 * c3 - s3 * s3) * .78 + 1.23 * s3 * c3) + fillet * (c4 * s3 + s4 * c3) + fold * 2 * c5 * s5;
            const X = c * r + pull * s2, Y = s * r + .076 * c2 * wave;
            P[k] = T[h] + xx * X + yx * Y;
            P[k + 1] = T[h + 1] + xy * X + yy * Y;
            P[k + 2] = T[h + 2] + xz * X + yz * Y;
        }
    }
    // Recompute normals from both surface tangents after deformation.
    for (let i = 0; i < M; i++) {
        const left = ((i + M - 1) % M) * N * 3, right = ((i + 1) % M) * N * 3;
        for (let j = 0, k = i * N * 3; j < N; j++, k += 3) {
            const h = 3 * j, r = right + h, l = left + h, u = j === N - 1 ? k - 3 * (N - 1) : k + 3, d = j === 0 ? k + 3 * (N - 1) : k - 3;
            const x = P[r] - P[l], y = P[r + 1] - P[l + 1], z = P[r + 2] - P[l + 2];
            const a = P[u] - P[d], b = P[u + 1] - P[d + 1], c = P[u + 2] - P[d + 2];
            const nx = y * c - z * b, ny = z * a - x * c, nz = x * b - y * a, s = 1 / sqrt(nx * nx + ny * ny + nz * nz);
            V[k] = nx * s;
            V[k + 1] = ny * s;
            V[k + 2] = nz * s;
        }
    }
}

// A camera-space studio of broad diffuse emitters, sharp white slits,
// negative fill flags, and one narrow spectral edge. No texture samples.
function gate(x, s) { let t = clamp(.5 + .5 * x / s); return t * t * (3 - 2 * t); }

function box(x, w, s) { return gate(w - abs(x), s); }

function light(nx, ny, nz, px, py, pz, out) {
    const nl = 1.0 / sqrt(nx * nx + ny * ny + nz * nz);
    const x = nx * nl, y = ny * nl, z = abs(nz * nl);
    const r = 2.0 * x * z + .105 * px, s = 2.0 * y * z + .105 * py, t = 2.0 * z * z - 1.0 + .105 * pz;
    const h = s + .32 * r - .1 * t + .025 * sin(6.0 * r - 1.3 * t);
    const l = r - .325 * s + .12 * t + .04 * sin(7.0 * s + 2.0 * t);
    const upper = gate(-h - .14, .15) * (.735 - .6 * gate(-h - .50, .46)) * gate(t + .53, .32);
    const key = box(h + .59, .216, .021) * gate(.32 - r, .33) * gate(t + .58, .2);
    const horizon = box(h - .08, .027, .012) * gate(.72 - t, .4);
    const strip = box(l + .688, .082, .022) * gate(.50 - s, .22);
    const ceiling = box(h + .98, .058, .061);
    const ground = gate(h - .5, .034) * (.795 - .47 * gate(h - .70, .38)) * gate(.88 + r, .34);
    const right = box(l - .70, .128, .065) * gate(.49 - s, .47);
    const thin = box(h - .375 + .21 * t, .015, .009) * gate(.73 - r, .26);
    const rim = gate(.147 - z, .167);
    const base = .025 + .033 * (1.0 - t) + .53 * rim + .065 * gate(-r, .63);
    const fill = base + upper + .64 * key + .63 * horizon + .76 * strip + .47 * ceiling + ground + .65 * right + .77 * thin;
    const crease = clamp(-px * x - py * y - pz * z + .08);
    const flag = box(t + .64, .13, .025) * gate(-s, .4);
    const occlusion = 1.0 - .68 * crease;
    const u = fill * occlusion * (1.0 - .85 * flag);
    const hot = gate(t + .23, .26) * gate(-s - .37, .36);
    const card = box(r + .22 * s - .28, .008, .006) * hot;
    const wash = box(r + .23 * s - .18, .082, .142) * hot;
    const rimlight = box(z - .095, .017, .023) * gate(.71 + r, .23);
    const flare = box(s + .225 * r + .30, .012, .006) * gate(t - .04, .48);
    const slash = box(t + .72 - .086 * px, .024, .018) * gate(r - .32, .25);
    const frost = gate(.72 - r, .34) * box(s - .18 * r - .62, .045, .042);
    const foil = box(z - .193, .014, .011) * gate(0.69 + s, .32);
    const seam = box(z - .275, .019, .017) * gate(.14 - s, .29);
    const flash = box(l + .298, .014, .013) * gate(t - .06, .39);
    const Y = u / (1.0 + max(0.0, u - .79) * .75) + .64 * foil + .41 * seam + .75 * flash + .84 * card + .18 * wash + .48 * rimlight + .63 * flare + .51 * slash + .33 * frost;
    const cool = .035 * strip + .039 * right + .049 * rim + .036 * ground + .019 * upper;
    const warm = .013 * ceiling + .016 * horizon;
    const split = box(h + .235, .060, .052) * gate(r - .34, .28) * gate(-t - .36, .23);
    const tint = box(l - .834, .043, .042) * gate(.26 - s, .21) * gate(-t - .16, .26);
    const pr = split * cos(36.0 * h + 1.1) + tint * cos(40.0 * l);
    const pg = split * cos(36.0 * h - .99) + tint * cos(40.0 * l - 2.094);
    const pb = split * cos(36.0 * h - 3.08) + tint * cos(40.0 * l - 4.188);
    out[0] = clamp(Y - cool + .8 * warm + .23 * (split + tint) + .27 * pr);
    out[1] = clamp(Y - .18 * cool + .3 * warm + .23 * (split + tint) + .27 * pg);
    out[2] = clamp(Y + .8 * cool - .68 * warm + .23 * (split + tint) + .27 * pb);
}

// CPU fallback. Rasterize the same deformed triangles and keep the nearest
// surface at every sample. Used when the graphics context is unavailable.
function software(m, canvas) {
    const g = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
    const image = g.createImageData(w, h), rgba = image.data, depth = new Float32Array(w * h);
    const { F, P, V } = m, screen = new Float32Array(P.length), out = [0, 0, 0];
    function draw(cx, cy, scale, displayW, displayH, ratio) {
        depth.fill(-100);
        rgba.fill(0);
        for (let k = 0; k < P.length; k += 3) {
            screen[k] = (cx + P[k] * scale) * ratio;
            screen[k + 1] = (cy + P[k + 1] * scale) * ratio;
        }
        for (let i = 0; i < F.length; i += 3) {
            const a = 3 * F[i], b = 3 * F[i + 1], c = 3 * F[i + 2];
            const x = screen[a], y = screen[a + 1], u = screen[b], v = screen[b + 1], s = screen[c], t = screen[c + 1];
            const ax = u - x, ay = v - y, bx = s - x, by = t - y, det = ax * by - ay * bx;
            if (det <= 1e-8)
                continue;
            const x0 = max(0, Math.ceil(min(x, u, s))), x1 = min(w - 1, floor(max(x, u, s))), y0 = max(0, Math.ceil(min(y, v, t))), y1 = min(h - 1, floor(max(y, v, t)));
            const fi = by / det, fj = -bx / det, gi = -ay / det, gj = ax / det;
            for (let j = y0; j <= y1; j++) {
                let ub = (x0 - x) * fi + (j - y) * fj, uc = (x0 - x) * gi + (j - y) * gj;
                for (let k = x0, at = j * w + x0; k <= x1; k++, at++, ub += fi, uc += gi) {
                    const ua = 1 - ub - uc;
                    if (ua < -.0001 || ub < -.0001 || uc < -.0001)
                        continue;
                    const pz = ua * P[a + 2] + ub * P[b + 2] + uc * P[c + 2];
                    if (pz <= depth[at])
                        continue;
                    depth[at] = pz;
                    const nx = ua * V[a] + ub * V[b] + uc * V[c], ny = ua * V[a + 1] + ub * V[b + 1] + uc * V[c + 1], nz = ua * V[a + 2] + ub * V[b + 2] + uc * V[c + 2];
                    light(nx, ny, nz, (k / ratio - cx) / scale, (j / ratio - cy) / scale, pz, out);
                    const p = 4 * at;
                    rgba[p] = out[0] * 255;
                    rgba[p + 1] = out[1] * 255;
                    rgba[p + 2] = out[2] * 255;
                    rgba[p + 3] = 255;
                }
            }
        }
        g.putImageData(image, 0, 0);
    }
    return draw;
}

// The reflection model is analytic. There is no texture buffer or sampler.
function hardware(gl, m) {
    const program = gl.createProgram();
    function compile(kind, src) {
        const shader = gl.createShader(kind);
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS))
            throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    compile(gl.VERTEX_SHADER, `#version 300 es
 precision highp float;
 layout(location=0) in vec3 point;
 layout(location=1) in vec3 normal;
 out vec3 surf;
 out vec3 norm;
 uniform vec4 screen;
 void main(){
   gl_Position=vec4(screen.xy+point.xy*screen.zw,-.45*point.z,1.);
   surf=point; norm=normal;
 }`);
    compile(gl.FRAGMENT_SHADER, `#version 300 es
 precision highp float;
 in vec3 surf;
 in vec3 norm;
 out vec4 rgba;
 float saturate(float x){return clamp(x,0.,1.);}
 float gate(float x,float s){
   float t=saturate(.5+.5*x/s);
   return t*t*(3.-2.*t);
 }
 float box(float x,float w,float s){
   float d=max(s,fwidth(x)*.58);
   return gate(w-abs(x),d)*min(1.,1.42*w/d);
 }
 void main(){
   float nx=norm.x,ny=norm.y,nz=norm.z;
   float px=surf.x,py=surf.y,pz=surf.z;
   vec3 tone;
   
 float nl=1.0/sqrt(nx*nx+ny*ny+nz*nz);
 float x=nx*nl,y=ny*nl,z=abs(nz*nl);
 float r=2.0*x*z+.105*px,s=2.0*y*z+.105*py,t=2.0*z*z-1.0+.105*pz;
 float h=s+.32*r-.1*t+.025*sin(6.0*r-1.3*t);
 float l=r-.325*s+.12*t+.04*sin(7.0*s+2.0*t);
 float upper=gate(-h-.14,.15)*(.735-.6*gate(-h-.50,.46))*gate(t+.53,.32);
 float key=box(h+.59,.216,.021)*gate(.32-r,.33)*gate(t+.58,.2);
 float horizon=box(h-.08,.027,.012)*gate(.72-t,.4);
 float strip=box(l+.688,.082,.022)*gate(.50-s,.22);
 float ceiling=box(h+.98,.058,.061);
 float ground=gate(h-.5,.034)*(.795-.47*gate(h-.70,.38))*gate(.88+r,.34);
 float right=box(l-.70,.128,.065)*gate(.49-s,.47);
 float thin=box(h-.375+.21*t,.015,.009)*gate(.73-r,.26);
 float rim=gate(.147-z,.167);
 float base=.025+.033*(1.0-t)+.53*rim+.065*gate(-r,.63);
 float fill=base+upper+.64*key+.63*horizon+.76*strip+.47*ceiling+ground+.65*right+.77*thin;
 float crease=saturate(-px*x-py*y-pz*z+.08);
 float flag=box(t+.64,.13,.025)*gate(-s,.4);
 float occlusion=1.0-.68*crease;
 float u=fill*occlusion*(1.0-.85*flag);
 float hot=gate(t+.23,.26)*gate(-s-.37,.36);
 float card=box(r+.22*s-.28,.008,.006)*hot;
 float wash=box(r+.23*s-.18,.082,.142)*hot;
 float rimlight=box(z-.095,.017,.023)*gate(.71+r,.23);
 float flare=box(s+.225*r+.30,.012,.006)*gate(t-.04,.48);
 float slash=box(t+.72-.086*px,.024,.018)*gate(r-.32,.25);
 float frost=gate(.72-r,.34)*box(s-.18*r-.62,.045,.042);
 float foil=box(z-.193,.014,.011)*gate(0.69+s,.32);
 float seam=box(z-.275,.019,.017)*gate(.14-s,.29);
 float flash=box(l+.298,.014,.013)*gate(t-.06,.39);
 float Y=u/(1.0+max(0.0,u-.79)*.75)+.64*foil+.41*seam+.75*flash+.84*card+.18*wash+.48*rimlight+.63*flare+.51*slash+.33*frost;
 float cool=.035*strip+.039*right+.049*rim+.036*ground+.019*upper;
 float warm=.013*ceiling+.016*horizon;
 float split=box(h+.235,.060,.052)*gate(r-.34,.28)*gate(-t-.36,.23);
 float tint=box(l-.834,.043,.042)*gate(.26-s,.21)*gate(-t-.16,.26);
 float pr=split*cos(36.0*h+1.1)+tint*cos(40.0*l);
 float pg=split*cos(36.0*h-.99)+tint*cos(40.0*l-2.094);
 float pb=split*cos(36.0*h-3.08)+tint*cos(40.0*l-4.188);
 tone.r=saturate(Y-cool+.8*warm+.23*(split+tint)+.27*pr);
 tone.g=saturate(Y-.18*cool+.3*warm+.23*(split+tint)+.27*pg);
 tone.b=saturate(Y+.8*cool-.68*warm+.23*(split+tint)+.27*pb);

   rgba=vec4(tone,1.);
 }`);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
        throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniform = gl.getUniformLocation(program, 'screen');
    const vbos = [m.P, m.V].map((data, id) => {
        const buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
        gl.enableVertexAttribArray(id);
        gl.vertexAttribPointer(id, 3, gl.FLOAT, false, 0, 0);
        return buffer;
    });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.F, gl.STATIC_DRAW);
    gl.enable(gl.DEPTH_TEST);
    gl.frontFace(gl.CW);
    gl.enable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 0);
    return (cx, cy, scale, displayW, displayH) => {
        gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform4f(uniform, 2 * cx / displayW - 1, 1 - 2 * cy / displayH, 2 * scale / displayW, -2 * scale / displayH);
        for (let id = 0; id < 2; id++) {
            gl.bindBuffer(gl.ARRAY_BUFFER, vbos[id]);
            gl.bufferSubData(gl.ARRAY_BUFFER, 0, id ? m.V : m.P);
        }
        gl.drawElements(gl.TRIANGLES, m.F.length, gl.UNSIGNED_SHORT, 0);
    };
}
