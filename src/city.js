// The detailed centre: walls with windows, pitched roofs, trees and landmarks, drawn by one custom WebGL layer.
// data/city.bin comes from data-pipeline/build_city.py.
const TAU = Math.PI * 2
export const LIGHTS = {
  day: { sun: [.84, .79, .70], amb: [.70, .74, .80], low: [.70, .67, .62], lit: 0, up: 0, dir: [-.42, -.55, .72], win: [.34, .42, .48] },
  dusk: { sun: [.74, .52, .40], amb: [.50, .51, .66], low: [.38, .36, .46], lit: .34, up: .5, dir: [-.86, -.42, .28], win: [.30, .31, .44] },
  night: { sun: [.16, .24, .32], amb: [.17, .25, .33], low: [.10, .15, .20], lit: .30, up: .95, dir: [-.42, -.55, .72], win: [.07, .11, .15] },
}
export const HEAD = `#version 300 es
precision highp float;
uniform vec3 sun, amb, low, dir, win; uniform float lit, up;
float hash(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 shade(vec3 c, vec3 n) { return c * (mix(low, amb, n.z * .5 + .5) + sun * max(dot(n, dir), 0.) * .62); }
`
const VS = `#version 300 es
in vec3 pos; in vec3 uvl; in vec4 col; in vec4 mis; uniform mat4 m; uniform vec2 grow;
out vec3 P; out vec3 W; out vec3 C; flat out vec4 I;
void main() { P = pos; W = uvl; C = col.rgb; I = vec4(col.a * 255., mis.rgb * 255.); gl_Position = m * vec4(pos.xy, grow.y + (pos.z - grow.y) * grow.x, 1.); }`
// Materials: 0 plain, 1 wall with windows, 2 tiled roof, 3 flat roof, 4 opening. I = material, seed, eave height / .25 m, flags (1 workshop, 2 landmark)
const FS = HEAD + `in vec3 P; in vec3 W; in vec3 C; flat in vec4 I; out vec4 o;
void main() {
  vec3 n = normalize(cross(dFdx(P), dFdy(P))); int mat = int(I.x + .5); vec3 c = C, glow = vec3(0.); bool mark = I.w > 1.5;
  if (mat == 1) {
    float H = I.z * .25, work = step(.5, mod(I.w, 2.)), fh = H / max(1., floor((H + .5) / 3.15)), k = floor((W.z - .5) / mix(2.75, 4.2, work));
    c *= .9 + .1 * smoothstep(0., 3., W.y); c *= W.y < .5 ? .86 : 1.;
    float fw = max(length(vec2(dFdx(W.x), dFdy(W.x))), length(vec2(dFdx(W.y), dFdy(W.y)))), fade = 1. - smoothstep(.35, 1.3, fw);
    if (k >= 1. && H > 2.9 && W.y < H && W.y > 0.) {
      float cw = W.z / k; vec2 id = floor(vec2(W.x / cw, W.y / fh)), q = vec2((fract(W.x / cw) - .5) * cw, fract(W.y / fh) * fh); float a = fw * .7 + .01;
      float hw = mix(.5, cw * .36, work), hh = mix(.74, .5, work); q.y -= mix(1.72, 2., work) * fh / 3.15;
      float wy = smoothstep(hh + a, hh - a, abs(q.y)), g = smoothstep(hw + a, hw - a, abs(q.x)) * wy, s = smoothstep(.96 + a, .96 - a, abs(q.x)) * wy * (1. - g) * (1. - work);
      float r = hash(vec3(id + floor(P.xy * .02), I.y)); vec3 sh = I.y < 90. ? vec3(.27, .38, .31) : I.y < 175. ? vec3(.42, .29, .21) : vec3(.55, .56, .54);
      vec3 pane = win / max(amb * .9 + sun * .1, .05); float on = step(r, lit);
      c = mix(c, mix(c, sh, .8), s * fade); c = mix(c, pane, g * mix(.35, 1., fade) * .92); glow = vec3(1., .74, .38) * g * on * mix(.3, .95, fade) * (.65 + .5 * fract(r * 91.));
    }
  } else if (mat == 2) {
    vec3 h = normalize(vec3(-n.y, n.x, 0.) + 1e-5); float s = dot(P, h), f = 1. - smoothstep(.12, .5, length(vec2(dFdx(s), dFdy(s))));
    c *= 1. + .07 * sin(s * 17.) * f + (hash(vec3(floor(P.xy * 1.4), I.y)) - .5) * .07;
  } else if (mat == 3) { c *= .97 + .05 * hash(vec3(floor(P.xy * .5), I.y)); }
  else if (mat == 4) { c = win * .5 / max(amb * .9 + sun * .1, .05); glow = vec3(1., .70, .34) * up * .85; }
  else if (mark && c.r > c.b * 1.35) { float f = 1. - smoothstep(.1, .4, fwidth(P.z)); c *= 1. + .07 * sin(P.z * 24.) * f; }
  c = shade(c, n); if (mark && mat != 4) c += C * vec3(1., .78, .52) * up * (.42 + .25 * abs(n.x));
  o = vec4(c + glow, 1.);
}`
const TVS = `#version 300 es
in vec4 v; in vec4 at; in vec2 ks; uniform mat4 m; uniform vec2 grow; out vec3 P; flat out vec2 T; out float h;
void main() { float a = ks.y * 6.283, c = cos(a), s = sin(a), w = at.w * (ks.x > 1.5 ? .17 : .42) * (.85 + .3 * fract(ks.y * 7.)); vec3 q = v.xyz * vec3(v.w > .5 ? vec2(w) : vec2(1.), at.w);
  P = at.xyz + vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.z * grow.x); T = vec2(v.w, ks.y); h = v.z; gl_Position = m * vec4(P.xy, grow.y + (P.z - grow.y) * grow.x, 1.); }`
const TFS = HEAD + `in vec3 P; flat in vec2 T; in float h; uniform float cone; out vec4 o;
void main() { vec3 n = normalize(cross(dFdx(P), dFdy(P))); vec3 g = mix(vec3(.37, .55, .28), vec3(.56, .68, .34), fract(T.y * 13.)); g = mix(g, vec3(.25, .44, .33), cone); vec3 c = T.x < .5 ? vec3(.42, .33, .25) : g * (.72 + .42 * h); o = vec4(shade(c, normalize(n + vec3(0., 0., .5))), 1.); }`

/** Unpacks city.bin into ready-to-upload buffers. */
export function unpack(buf) {
  const hl = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl))); let p = 4 + hl
  const take = (T, n) => { const a = new T(buf.slice(p, p + n * T.BYTES_PER_ELEMENT)); p += n * T.BYTES_PER_ELEMENT; return a }
  const B = take(Uint16Array, H.buildings * 10), RL = take(Uint16Array, H.rings), WX = take(Int16Array, H.wall), RV = take(Int16Array, H.rverts), RI = take(Uint16Array, H.ridx), TR = take(Int32Array, H.trees * 6), LM = take(Int32Array, H.marks * 5)
  const nb = H.buildings, b = (i, k) => B[k * nb + i], wn = H.wall / 2, rn = H.rverts / 3, max = wn * 4 + rn + nb * 6 + H.marks
  const data = new ArrayBuffer(max * 32), f = new Float32Array(data), u = new Uint8Array(data), idx = new Uint32Array(wn * 6 + H.ridx + H.marks); let v = 0, n = 0, r = 0, w = 0, rv = 0, ri = 0, zs = 0
  const put = (x, y, z, a, c, l, R, G, Bl, mat, seed, eave, fl) => { const i = v * 8, j = v * 32; f[i] = x; f[i + 1] = y; f[i + 2] = z; f[i + 3] = a; f[i + 4] = c; f[i + 5] = l; u[j + 24] = R; u[j + 25] = G; u[j + 26] = Bl; u[j + 27] = mat; u[j + 28] = seed; u[j + 29] = eave; u[j + 30] = fl; return v++ }
  for (let i = 0; i < nb; i++) {
    const g = b(i, 3) / 50, e = b(i, 4) / 50, c1 = b(i, 5), c2 = b(i, 6), c3 = b(i, 7), fl = b(i, 8), sd = b(i, 9) >> 8, W = [c1 >> 8, c1 & 255, c2 >> 8], K = [c2 & 255, c3 >> 8, c3 & 255], mat = fl & 4 ? 0 : 1, ev = Math.min(255, Math.round(e * 4)), wk = fl & 8 ? 1 : 0
    zs += g
    for (let k = 0; k < b(i, 0); k++) { const m = RL[r++]
      for (let q = 0; q < m; q++) { const a = w + q, d = w + (q + 1) % m, x0 = WX[a] / 20, y0 = WX[wn + a] / 20, x1 = WX[d] / 20, y1 = WX[wn + d] / 20, l = Math.hypot(x1 - x0, y1 - y0)
        const s = put(x0, y0, g - 3, 0, -3, l, ...W, mat, sd, ev, wk); put(x1, y1, g - 3, l, -3, l, ...W, mat, sd, ev, wk); put(x1, y1, g + e, l, e, l, ...W, mat, sd, ev, wk); put(x0, y0, g + e, 0, e, l, ...W, mat, sd, ev, wk)
        idx.set([s, s + 1, s + 2, s, s + 2, s + 3], n); n += 6 }
      w += m }
    const s = v, nv = b(i, 1), nt = b(i, 2) * 3, gab = fl & 1 ? nt - 6 : 1e9, wall = new Set(); for (let k = gab; k < nt; k++) wall.add(RI[ri + k])
    for (let k = 0; k < nv; k++) { const q = wall.has(k); put(RV[rv + k] / 20, RV[rn + rv + k] / 20, g + RV[2 * rn + rv + k] / 50, 0, 0, 0, ...(q ? W : K), q ? 0 : fl & 2 ? 2 : 3, sd, ev, 0) }
    for (let k = 0; k < nt; k++) idx[n++] = s + RI[ri + k]
    rv += nv; ri += nt
  }
  const mk = H.marks; for (let i = 0; i < mk; i++) { const a = LM[3 * mk + i], c = LM[4 * mk + i]; idx[n++] = put(LM[i] / 40, LM[mk + i] / 40, LM[2 * mk + i] / 40, 0, 0, 0, a >> 8, a & 255, c >> 8, c & 255, 0, 0, 2) }
  const nt = H.trees, T = [[], []]; for (let i = 0; i < nt; i++) T[TR[4 * nt + i] === 1 ? 1 : 0].push(TR[i] / 20, TR[nt + i] / 20, TR[2 * nt + i] / 50, TR[3 * nt + i] / 20, TR[4 * nt + i], TR[5 * nt + i] / 65535)
  return { lon: H.lon, lat: H.lat, ground: zs / nb, verts: new Uint8Array(data, 0, v * 32), idx: idx.subarray(0, n), trees: T.map(t => new Float32Array(t)), tris: n / 3 }
}
function blob(out, cx, cy, cz, rx, rz, n, rows, ph) {
  const at = (i, j) => { const t = Math.PI * j / rows, a = TAU * (i + (j % 2) * .5) / n + ph, k = 1 + .13 * Math.sin(i * 5.1 + j * 3.7); return [cx + rx * Math.sin(t) * Math.cos(a) * k, cy + rx * Math.sin(t) * Math.sin(a) * k, cz - rz * Math.cos(t), 1] }
  for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) { const a = at(i % n, j), b = at((i + 1) % n, j), c = at((i + 1) % n, j + 1), d = at(i % n, j + 1); if (j) out.push(...a, ...b, ...c); if (j < rows - 1) out.push(...a, ...c, ...d) }
}
function treeMesh(cone) {
  const o = [], tr = [[.16, 0], [-.08, .14], [-.08, -.14]]; for (let i = 0; i < 3; i++) { const a = tr[i], b = tr[(i + 1) % 3]; o.push(a[0], a[1], -.05, 0, b[0], b[1], -.05, 0, b[0], b[1], .4, 0, a[0], a[1], -.05, 0, b[0], b[1], .4, 0, a[0], a[1], .4, 0) }
  if (cone) for (const [z, r, t] of [[.14, .62, .66], [.45, .44, 1]]) for (let i = 0; i < 7; i++) { const a = TAU * i / 7, b = TAU * (i + 1) / 7; o.push(r * Math.cos(a), r * Math.sin(a), z, 1, r * Math.cos(b), r * Math.sin(b), z, 1, 0, 0, t, 1) }
  else { blob(o, 0, 0, .6, .86, .36, 7, 4, 0); blob(o, .42, .2, .5, .5, .22, 5, 3, 1) }
  return new Float32Array(o)
}
export const mul = (a, b) => { const o = new Float64Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o }

/** MapLibre custom layer. state: { mode, trees } */
export function cityLayer(D, state) {
  const s = 1 / (40075016.6856 * Math.cos(D.lat * Math.PI / 180)), mx = (D.lon + 180) / 360, my = (1 - Math.asinh(Math.tan(D.lat * Math.PI / 180)) / Math.PI) / 2
  const model = [s, 0, 0, 0, 0, -s, 0, 0, 0, 0, s, 0, mx, my, 0, 1], R = 1700 * s; let map, gl, prog, tprog, vao, tv, bufs = []
  const make = (vs, fs, names) => { const p = gl.createProgram(); for (const [t, x] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, x); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn('city', gl.getShaderInfoLog(h)); gl.attachShader(p, h); gl.deleteShader(h) }
    names.forEach((x, i) => gl.bindAttribLocation(p, i, x)); gl.linkProgram(p); return { p, u: Object.fromEntries(['m', 'grow', 'sun', 'amb', 'low', 'dir', 'win', 'lit', 'up', 'cone'].map(x => [x, gl.getUniformLocation(p, x)])) } }
  const buffer = (t, d) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); bufs.push(b) }
  const attr = (i, n, t, norm, st, off, div = 0) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, t, norm, st, off); gl.vertexAttribDivisor(i, div) }
  return {
    id: 'city', type: 'custom', renderingMode: '3d',
    onAdd(m, g) {
      map = m; gl = g; prog = make(VS, FS, ['pos', 'uvl', 'col', 'mis']); tprog = make(TVS, TFS, ['v', 'at', 'ks'])
      vao = gl.createVertexArray(); gl.bindVertexArray(vao); buffer(gl.ARRAY_BUFFER, D.verts); attr(0, 3, gl.FLOAT, false, 32, 0); attr(1, 3, gl.FLOAT, false, 32, 12); attr(2, 4, gl.UNSIGNED_BYTE, true, 32, 24); attr(3, 4, gl.UNSIGNED_BYTE, true, 32, 28); buffer(gl.ELEMENT_ARRAY_BUFFER, D.idx)
      tv = D.trees.map((t, i) => { const a = gl.createVertexArray(), x = treeMesh(i === 1); gl.bindVertexArray(a); buffer(gl.ARRAY_BUFFER, x); attr(0, 4, gl.FLOAT, false, 16, 0); buffer(gl.ARRAY_BUFFER, t); attr(1, 4, gl.FLOAT, false, 24, 0, 1); attr(2, 2, gl.FLOAT, false, 24, 16, 1); return [a, x.length / 4, t.length / 6] })
      gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null)
    },
    onRemove() { gl.deleteProgram(prog.p); gl.deleteProgram(tprog.p); gl.deleteVertexArray(vao); tv.forEach(t => gl.deleteVertexArray(t[0])); bufs.forEach(b => gl.deleteBuffer(b)); bufs = [] },
    render(g, args) {
      const z = map.getZoom(); if (z < 13) return
      const b = map.getBounds(), W = (b.getWest() + 180) / 360, E = (b.getEast() + 180) / 360; if (W > mx + R || E < mx - R || b.getNorth() < D.lat - .014 || b.getSouth() > D.lat + .014) return
      const M = new Float32Array(mul(args.defaultProjectionData.mainMatrix, model)), grow = Math.min(1, (z - 13) / 1.2), L = LIGHTS[state.mode]
      const set = q => { gl.useProgram(q.p); gl.uniformMatrix4fv(q.u.m, false, M); gl.uniform2f(q.u.grow, Math.max(grow, .001), D.ground); for (const k of ['sun', 'amb', 'low', 'win']) gl.uniform3fv(q.u[k], L[k]); const l = Math.hypot(...L.dir); gl.uniform3fv(q.u.dir, L.dir.map(x => x / l)); gl.uniform1f(q.u.lit, L.lit); gl.uniform1f(q.u.up, L.up) }
      gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL)
      set(prog); gl.bindVertexArray(vao); gl.drawElements(gl.TRIANGLES, D.idx.length, gl.UNSIGNED_INT, 0)
      if (state.trees && z > 14.3) { set(tprog); tv.forEach(([a, n, c], i) => { gl.uniform1f(tprog.u.cone, i); gl.bindVertexArray(a); gl.drawArraysInstanced(gl.TRIANGLES, 0, n, c) }) }
      gl.bindVertexArray(null)
    },
  }
}
export async function loadCity(url) {
  if (!('DecompressionStream' in window)) throw Error('no gzip'); const r = await fetch(url); if (!r.ok) throw Error(r.status)
  return unpack(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
}
