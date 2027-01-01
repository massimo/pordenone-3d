// Simulated cars and people: agents that wander the street network, drawn as small 3D models.
// Where they appear follows lib/traffic.js. Positions are metres east and north of the map centre, like src/city.js.
import { HEAD, LIGHTS, mul } from './city.js'
import { figures, carCount } from '../lib/traffic.js'
const TAU = Math.PI * 2, rnd = Math.random
const COLORS = [[.93, .93, .92], [.82, .84, .86], [.55, .58, .62], [.2, .22, .25], [.12, .13, .15], [.72, .16, .14], [.17, .32, .56], [.9, .9, .88], [.35, .42, .38], [.62, .5, .36]]
const CLOTHES = [[.16, .2, .3], [.24, .24, .27], [.68, .2, .2], [.2, .42, .44], [.85, .78, .64], [.42, .3, .22], [.3, .36, .5], [.8, .48, .2], [.55, .55, .58], [.5, .25, .4], [.92, .9, .86], [.24, .36, .25]]
// Street width as the map draws it, in metres at a given zoom, so lanes and pavements line up with the picture
const PX = [[[12, .5], [15, 3.5], [18, 17]], [[10, .6], [14, 4], [18, 21]], [[9, .7], [14, 5], [18, 24]], [[8, .8], [14, 6], [18, 27]], [[13, 1], [18, 14]]]
const width = (k, z) => { const s = PX[k]; let i = 0; while (i < s.length - 2 && z > s[i + 1][0]) i++; const [a, x] = s[i], [b, y] = s[i + 1], u = (1.6 ** (Math.min(z, b) - a) - 1) / (1.6 ** (b - a) - 1); return (x + (y - x) * u) * 54415 / 2 ** z }

const CAP = [320, 900]

export class Sim {
  constructor(d) {
    this.at = d.at; this.k = 111320 * Math.cos(d.at[1] * Math.PI / 180); this.purposes = d.purposes
    this.E = d.edges.map(([a, b, kind, one, v, car, foot, g, w]) => {
      const n = g.length / 3, p = Float32Array.from(g, x => x / 10), l = new Float32Array(n)
      for (let i = 1; i < n; i++) l[i] = l[i - 1] + Math.hypot(p[i * 3] - p[i * 3 - 3], p[i * 3 + 1] - p[i * 3 - 2])
      return { a, b, kind, one, v: v / 3.6, car, foot, p, l, len: l[n - 1], w, mx: (p[0] + p[n * 3 - 3]) / 2, my: (p[1] + p[n * 3 - 2]) / 2 }
    })
    this.out = d.nodes.map(() => []); this.E.forEach((e, i) => { this.out[e.a].push([i, 1]); this.out[e.b].push([i, -1]) })
    this.sum = this.purposes.map((_, k) => this.E.reduce((s, e) => s + e.w[k] * e.len * e.foot, 0) || 1)
    this.agents = [[], []]; this.dens = [new Float32Array(this.E.length), new Float32Array(this.E.length)]; this.cum = [null, null]; this.want = [0, 0]; this.share = 1; this.turn = 1; this.total = [0, 0]; this.view = { x: 0, y: 0, r: 500 }
  }
  /** Sets the moment to show. places = gatherings and bus stops: [{ lon, lat, r, people }]. */
  set(act, places = []) {
    const E = this.E, f = figures(act), fk = this.purposes.map((k, i) => (f[k] || 0) / this.sum[i]), P = this.dens[1], C = this.dens[0], W = this.purposes.map(k => this.purposes.indexOf(k)), c = act.cars
    let people = 0
    for (const [i, e] of E.entries()) { let s = .00002 * e.foot * (1 + 9 * act.people.home); for (const k of W) s += fk[k] * e.w[k] * e.foot; P[i] = s } // figures per metre of street
    for (const q of places) {
      const x = (q.lon - this.at[0]) * this.k, y = (q.lat - this.at[1]) * 111320, hit = []; let t = 0
      for (const [i, e] of E.entries()) if (e.foot) { const d2 = (e.mx - x) ** 2 + (e.my - y) ** 2; if (d2 < (q.r * 2.2) ** 2) { const g = Math.exp(-d2 / (2 * (q.r * .7) ** 2)) * (e.foot + .2); hit.push([i, g]); t += g * e.len } }
      if (t) for (const [i, g] of hit) P[i] += q.people * g / t
    }
    const iS = this.purposes.indexOf('school'), iB = this.purposes.indexOf('shop'), iH = this.purposes.indexOf('home')
    for (const [i, e] of E.entries()) { C[i] = e.car && e.car * (c.through + e.w[iS] / 70 * c.school * 1.1 + e.w[iB] / 70 * c.shop * .25 + (e.kind ? 0 : e.w[iH] / 70 * c.home * .6)); people += P[i] * e.len }
    const cars = E.reduce((s, e, i) => s + C[i] * e.len, 0) || 1, n = carCount(act); C.forEach((v, i) => { C[i] = v * n / cars }) // now both are figures per metre
    this.total = [n, people]; this.focus()
  }
  /** Only the streets near the view hold figures: enough to look alive, few enough for a phone. Returns whether the view moved far. */
  focus(v = this.view) {
    this.view = v; const near = e => (e.mx - v.x) ** 2 + (e.my - v.y) ** 2 < v.r ** 2, more = [8 * Math.min(1, 700 / v.r), 3.4 * Math.min(1, 480 / v.r)]
    this.near = this.E.map(near); this.cum = this.dens.map(D => { const s = new Float64Array(D.length); let t = 0; D.forEach((x, i) => { s[i] = t += this.near[i] ? x * this.E[i].len : 0 }); return s })
    this.want = this.cum.map((s, k) => Math.min(CAP[k], s.at(-1) * more[k]))
  }
  spawn(k, shown) {
    const s = this.cum[k], t = s?.at(-1); if (!t) return; let lo = 0, hi = s.length - 1; const r = rnd() * t; while (lo < hi) { const m = lo + hi >> 1; s[m] < r ? lo = m + 1 : hi = m }
    const e = this.E[lo], dir = k ? rnd() < .5 ? 1 : -1 : e.one || (rnd() < .5 ? 1 : -1)
    const a = { k, e: lo, dir, d: rnd() * e.len, v: 0, s: shown ? 1 : 0, die: false, side: rnd() < .5 ? 1 : -1, lat: rnd() * 2 - 1, pace: k ? 1.5 + rnd() * .8 : .85 + rnd() * .25, c: k ? CLOTHES[rnd() * CLOTHES.length | 0] : COLORS[rnd() * COLORS.length | 0], seed: rnd(), walk: rnd() * 9, stop: 0, life: this.turn * (18 + rnd() * 50), h: null, x: 0, y: 0, z: 0 }
    if (!k) { for (const b of this.agents[0]) if (b.e === a.e && b.dir === a.dir && Math.abs(b.d - a.d) < 9) return; a.v = e.v * .6 }
    this.next(a); this.agents[k].push(a)
  }
  /** Picks the street after this one: busier ones more often, and mostly straight on. */
  next(a) {
    const e = this.E[a.e], n = a.dir > 0 ? e.b : e.a, D = this.dens[a.k], [hx, hy] = this.dirAt(e, a.dir, 1); let t = 0, best = null, turn = 1
    for (const [i, dir] of this.out[n]) {
      const f = this.E[i]; if (i === a.e || !D[i] || !a.k && f.one && f.one !== dir) continue
      const [x, y] = this.dirAt(f, dir, 0), cos = hx * x + hy * y; if (!a.k && cos < -.75) continue
      const w = D[i] * (a.k ? 1 + cos * .5 : Math.exp(cos * 1.2)); t += w; if (rnd() * t < w) { best = [i, dir]; turn = cos }
    }
    a.nx = best; a.turn = turn
  }
  dirAt(e, dir, end) { const n = e.l.length, i = (dir > 0) === !!end ? n - 2 : 0, x = e.p[i * 3 + 3] - e.p[i * 3], y = e.p[i * 3 + 4] - e.p[i * 3 + 1], l = Math.hypot(x, y) || 1; return [x / l * dir, y / l * dir] }
  /** Moves everything on by dt seconds. big = how much larger than life cars are drawn, so their gaps match. */
  step(dt, big = 1) {
    const rows = new Map(), key = (e, d) => e * 2 + (d > 0 ? 1 : 0)
    for (const a of this.agents[0]) { const k = key(a.e, a.dir); (rows.get(k) || rows.set(k, []).get(k)).push(a) }
    for (const r of rows.values()) r.sort((a, b) => b.d - a.d) // the leader first
    for (const [k, list] of this.agents.entries()) {
      const want = Math.round(this.want[k] * this.share); let live = 0; for (const a of list) if (!a.die) live++
      for (let n = Math.min(want - live, Math.ceil(want * dt * .9)); n > 0; n--) this.spawn(k)
      if (live > want) { let n = Math.min(live - want, Math.ceil(live * dt * .9)); for (const a of list) if (n > 0 && !a.die) { a.die = true; n-- } }
      for (const a of list) {
        let e = this.E[a.e]; a.life -= dt; if (a.life < 0 || !this.near[a.e]) a.die = true
        a.s = Math.max(0, Math.min(1, a.s + (a.die ? -dt : dt) * 1.8))
        if (k) { if (a.stop > 0) { a.stop -= dt; a.v = 0 } else { a.v = a.pace * 1.35; if (rnd() < dt * .03) a.stop = 1.5 + rnd() * 5 } } else {
          const row = rows.get(key(a.e, a.dir)), i = row ? row.indexOf(a) : -1; let gap = 1e3
          if (i > 0) gap = row[i - 1].d - a.d; else if (a.nx) { const q = rows.get(key(...a.nx))?.at(-1); if (q && q !== a) gap = e.len - a.d + q.d }
          let to = e.v * a.pace; const left = e.len - a.d; if (left < 14) to = Math.min(to, a.nx ? (a.turn > .8 ? to : 3.5 + 5 * Math.max(0, a.turn)) + left * .3 : 3)
          to = Math.min(to, Math.max(0, gap - 4.4 * big - 1.6) * .9); a.v += Math.max(-9 * dt, Math.min(3 * dt, to - a.v)); if (a.v < .05 && to < .05) a.v = 0
        }
        a.d += a.v * dt; a.walk += a.v * dt
        for (let guard = 0; a.d >= e.len && guard < 6; guard++) {
          if (!a.nx) { if (k) { a.dir = -a.dir; a.d = 0; this.next(a) } else { a.d = e.len; a.die = true; a.v = 0 } break }
          a.d -= e.len; [a.e, a.dir] = a.nx; e = this.E[a.e]; this.next(a)
        }
      }
      this.agents[k] = list.filter(a => a.s > 0 || !a.die)
    }
  }
  fill() { for (const k of [0, 1]) { this.agents[k] = []; for (let i = Math.round(this.want[k] * this.share); i > 0; i--) this.spawn(k, true) } }
  /** Writes [x, y, z, heading, size, step, r, g, b] per agent of a kind and returns how many. */
  write(k, out, zoom, size, dt) {
    let n = 0; const w = PX.map((_, i) => width(i, zoom)), ease = Math.min(1, dt * (k ? 9 : 7))
    for (const a of this.agents[k]) {
      const e = this.E[a.e], m = Math.max(0, Math.min(e.len, a.dir > 0 ? a.d : e.len - a.d)); let i = 1; while (i < e.l.length - 1 && e.l[i] < m) i++
      const j = i * 3, u = (m - e.l[i - 1]) / (e.l[i] - e.l[i - 1] || 1), p = e.p, dx = (p[j] - p[j - 3]) * a.dir, dy = (p[j + 1] - p[j - 2]) * a.dir, h = Math.atan2(dy, dx)
      if (a.h === null) a.h = h; else { let q = (h - a.h) % TAU; if (q > Math.PI) q -= TAU; if (q < -Math.PI) q += TAU; a.h += q * ease }
      const W = w[e.kind], off = k ? e.kind === 4 ? a.lat * (W * .5 + .3) : a.side * a.dir * (W * .5 + .5 + size * .2 + a.lat * .25) : e.one ? 0 : W * .25, sx = Math.sin(a.h), cx = Math.cos(a.h), o = n * 9
      a.off = a.off === undefined ? off : a.off + (off - a.off) * ease // to the right of the way it goes
      a.x = p[j - 3] + (p[j] - p[j - 3]) * u + sx * a.off; a.y = p[j - 2] + (p[j + 1] - p[j - 2]) * u - cx * a.off; a.z = p[j - 1] + (p[j + 2] - p[j - 1]) * u
      out[o] = a.x; out[o + 1] = a.y; out[o + 2] = a.z; out[o + 3] = a.h; out[o + 4] = size * a.s * (k ? .9 + .2 * a.seed : .94 + .12 * a.seed); out[o + 5] = a.v ? a.walk / size * 2.2 : 0; out[o + 6] = a.c[0]; out[o + 7] = a.c[1]; out[o + 8] = a.c[2]
      if (++n * 9 + 9 > out.length) break
    }
    return n
  }
}

// ---- models. Vertex = x forward, y left, z up, part: 0 paint or clothes, 1 glass, 2 headlight, 3 tail light, 4 dark, 5 skin, 6 leg, 7 other leg, 8 light on the road
function hull(o, lo, hi, part) { // two rectangles [x0, x1, y, z] joined into a box with sloping sides
  const c = ([a, b, y, z]) => [[a, -y, z], [b, -y, z], [b, y, z], [a, y, z]], p = c(lo), q = c(hi), t = (a, b, d) => o.push(...a, part, ...b, part, ...d, part)
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; t(p[i], p[j], q[j]); t(p[i], q[j], q[i]) } t(q[0], q[1], q[2]); t(q[0], q[2], q[3])
}
function carMesh() {
  const o = []; hull(o, [-2.1, 2.1, .88, .28], [-2.1, 2.05, .88, .78], 0); hull(o, [-2.1, 2.05, .88, .78], [-2, 1.9, .8, .92], 0); hull(o, [-1.8, 1, .78, .92], [-1.3, .3, .64, 1.4], 1); hull(o, [-1.3, .3, .64, 1.4], [-1.25, .22, .6, 1.46], 0)
  for (const x of [-1.3, 1.3]) hull(o, [x - .32, x + .32, .9, 0], [x - .3, x + .3, .9, .56], 4)
  for (const y of [-.6, .6]) for (const [x, p] of [[2.1, 2], [-2.1, 3]]) { const s = Math.sign(x), a = [x + .03 * s, y - .22, .55], b = [x + .03 * s, y + .22, .55], c = [x + .01 * s, y + .22, .74], d = [x + .01 * s, y - .22, .74]; o.push(...a, p, ...b, p, ...c, p, ...a, p, ...c, p, ...d, p) }
  return new Float32Array(o)
}
function personMesh() {
  const o = []; hull(o, [-.09, .09, .09, 0], [-.1, .1, .1, .85], 6); for (let i = 1; i < o.length; i += 4) o[i] += .11
  const r = o.length; hull(o, [-.09, .09, .09, 0], [-.1, .1, .1, .85], 7); for (let i = r + 1; i < o.length; i += 4) o[i] -= .11
  hull(o, [-.15, .15, .22, .8], [-.16, .16, .27, 1.42], 0); hull(o, [-.16, .16, .27, 1.42], [-.08, .08, .1, 1.5], 0); hull(o, [-.1, .1, .1, 1.5], [-.12, .12, .12, 1.64], 5); hull(o, [-.12, .12, .12, 1.64], [-.07, .07, .07, 1.78], 4)
  return new Float32Array(o)
}
const beam = new Float32Array([2.1, -.7, .12, 8, 13, -2.6, .12, 8, 13, 2.6, .12, 8, 2.1, -.7, .12, 8, 13, 2.6, .12, 8, 2.1, .7, .12, 8])
const VS = `#version 300 es
in vec4 v; in vec4 at; in vec2 ss; in vec3 col; uniform mat4 m; out vec3 P; out vec3 C; out vec3 Q; flat out float T;
void main() { vec3 q = v.xyz; if (v.w > 5.5 && v.w < 7.5) q.x += sin(ss.y + (v.w > 6.5 ? 3.14159 : 0.)) * .34 * (.85 - q.z); q *= ss.x; float c = cos(at.w), s = sin(at.w);
  P = at.xyz + vec3(q.x * c - q.y * s, q.x * s + q.y * c, q.z + .12); C = col; Q = v.xyz; T = v.w; gl_Position = m * vec4(P, 1.); }`
const FS = HEAD + `in vec3 P; in vec3 C; in vec3 Q; flat in float T; uniform float lamp; out vec4 o;
void main() { int t = int(T + .5); if (t == 8) { float a = (1. - smoothstep(2.1, 13., Q.x)) * (1. - smoothstep(.5, 2.6, abs(Q.y))) * .85 * lamp * up; o = vec4(vec3(1., .88, .62) * a, a * .3); return; }
  vec3 n = normalize(cross(dFdx(P), dFdy(P))); vec3 c = t == 0 ? C : t == 1 ? vec3(.16, .2, .24) : t == 4 ? vec3(.13, .12, .12) : t == 5 ? vec3(.86, .66, .53) : t > 5 ? C * .45 + .06 : vec3(.8);
  c = shade(c, normalize(n + vec3(0., 0., .25))) + c * (.1 + .25 * up); if (t == 2) c = mix(c, vec3(1., .95, .78), lamp); if (t == 3) c = mix(vec3(.5, .08, .07), vec3(1., .12, .08), lamp); o = vec4(c, 1.); }`

/** MapLibre custom layer. state: { mode, lamp, fps, running } and hooks: state.tick(dt) before each drawn step. */
export function trafficLayer(sim, state) {
  const [lon, lat] = sim.at, s = 1 / (40075016.6856 * Math.cos(lat * Math.PI / 180)), mx = (lon + 180) / 360, my = (1 - Math.asinh(Math.tan(lat * Math.PI / 180)) / Math.PI) / 2, model = [s, 0, 0, 0, 0, -s, 0, 0, 0, 0, s, 0, mx, my, 0, 1]
  let map, gl, prog, u, sets, bufs = [], last = 0; const data = [new Float32Array(9 * 440), new Float32Array(9 * 1200)]
  const buf = d => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, d === data[0] || d === data[1] ? gl.DYNAMIC_DRAW : gl.STATIC_DRAW); bufs.push(b); return b }
  const attr = (i, n, st, off, div) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, n, gl.FLOAT, false, st, off); gl.vertexAttribDivisor(i, div) }
  return {
    id: 'traffic', type: 'custom', renderingMode: '3d',
    onAdd(m, g) {
      map = m; gl = g; prog = gl.createProgram(); last = 0
      for (const [t, x] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) { const h = gl.createShader(t); gl.shaderSource(h, x); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS) && !gl.isContextLost()) console.warn('traffic shader', gl.getShaderInfoLog(h)); gl.attachShader(prog, h); gl.deleteShader(h) }
      ;['v', 'at', 'ss', 'col'].forEach((x, i) => gl.bindAttribLocation(prog, i, x)); gl.linkProgram(prog); u = Object.fromEntries(['m', 'sun', 'amb', 'low', 'dir', 'win', 'lit', 'up', 'lamp'].map(x => [x, gl.getUniformLocation(prog, x)]))
      const inst = data.map(buf); sets = [[carMesh(), 0], [personMesh(), 1], [beam, 0]].map(([mesh, k]) => { const a = gl.createVertexArray(); gl.bindVertexArray(a); buf(mesh); attr(0, 4, 16, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, inst[k]); attr(1, 4, 36, 0, 1); attr(2, 2, 36, 16, 1); attr(3, 3, 36, 24, 1); return { a, n: mesh.length / 4, k, b: inst[k] } })
      gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null)
    },
    onRemove() { gl.deleteProgram(prog); sets.forEach(x => gl.deleteVertexArray(x.a)); bufs.forEach(b => gl.deleteBuffer(b)); bufs = [] },
    render(g, args) {
      if (!state.running) return; const z = map.getZoom(), now = performance.now(), dt = last ? Math.min(.12, (now - last) / 1000) : .03; last = now
      const big = [Math.max(1.25, Math.min(3.4, 2 ** (17.6 - z))), Math.max(1.6, Math.min(5, 2 ** (18.7 - z)))]
      state.tick?.(dt); sim.step(dt, big[0]); const n = [0, 1].map(k => sim.write(k, data[k], z, big[k], dt)), L = LIGHTS[state.mode], l = Math.hypot(...L.dir)
      for (const k of [0, 1]) { gl.bindBuffer(gl.ARRAY_BUFFER, sets[k].b); gl.bufferSubData(gl.ARRAY_BUFFER, 0, data[k], 0, n[k] * 9) }
      gl.useProgram(prog); gl.uniformMatrix4fv(u.m, false, new Float32Array(mul(args.defaultProjectionData.mainMatrix, model))); for (const k of ['sun', 'amb', 'low', 'win']) gl.uniform3fv(u[k], L[k]); gl.uniform3fv(u.dir, L.dir.map(x => x / l)); gl.uniform1f(u.lit, L.lit); gl.uniform1f(u.up, L.up); gl.uniform1f(u.lamp, state.lamp)
      gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL)
      for (const q of sets.slice(0, 2)) { gl.bindVertexArray(q.a); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, n[q.k]) }
      if (L.up && state.lamp) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); const q = sets[2]; gl.bindVertexArray(q.a); gl.drawArraysInstanced(gl.TRIANGLES, 0, q.n, n[0]); gl.depthMask(true) }
      gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, null)
    },
  }
}
