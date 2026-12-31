import { rome, dayDiff, dist } from './util.js'
/** Timetable maths on the compact JSON made by data-pipeline/build_gtfs.py. No DOM in here. */
export class Transit {
  constructor(s, tt, shapes) {
    this.stops = s.stops.map(([id, name, lon, lat, inside, routes], i) => ({ i, id, name, lon, lat, inside, routes }))
    this.routes = s.routes.map(([id, no, name, color, ink], i) => ({ i, id, no, name, color, ink }))
    this.stopById = new Map(this.stops.map(x => [x.id, x]))
    this.from = tt.from; this.to = `${tt.to.slice(0, 4)}-${tt.to.slice(4, 6)}-${tt.to.slice(6)}`
    const days = tt.services.map(d => new Set(d))
    this.trips = tt.trips.map(([id, r, h, v, sh, st, dt], i) => { let a = 0; return { i, id, route: this.routes[r], head: tt.headsigns[h], days: days[v], sh, st, tm: dt.map(x => a += x) } })
    this.tripById = new Map(this.trips.map(x => [x.id, x]))
    this.raw = shapes; this.geo = []
    this.dep = this.stops.map(() => [])
    for (const x of this.trips) x.st.forEach((s, k) => k < x.st.length - 1 && this.dep[s].push([x.tm[k], x]))
    this.dep.forEach(l => l.sort((a, b) => a[0] - b[0]))
  }
  shape(i) {
    if (this.geo[i]) return this.geo[i]
    const c = [], d = []; let x = 0, y = 0, l = 0; const r = this.raw[i]
    for (let k = 0; k < r.length; k += 2) { x += r[k]; y += r[k + 1]; const p = [x / 1e5, y / 1e5]; if (c.length) l += dist(...c.at(-1), ...p); c.push(p); d.push(l) }
    return this.geo[i] = { c, d }
  }
  /** Distance of every stop along the trip's shape, always moving forward. */
  along(tr) {
    if (tr.along) return tr.along
    const { c, d } = this.shape(tr.sh); let from = 0
    return tr.along = tr.st.map(s => {
      const p = this.stops[s]; let best = 1e9, at = d[from] || 0, bi = from
      for (let k = from; k < c.length - 1; k++) {
        const ax = (c[k + 1][0] - c[k][0]) * 77400, ay = (c[k + 1][1] - c[k][1]) * 111320, px = (p.lon - c[k][0]) * 77400, py = (p.lat - c[k][1]) * 111320
        const u = Math.max(0, Math.min(1, (ax * px + ay * py) / (ax * ax + ay * ay || 1))), e = Math.hypot(px - u * ax, py - u * ay)
        if (e < best - 1) { best = e; at = d[k] + u * (d[k + 1] - d[k]); bi = k }
        else if (best < 40 && e > 600) break // passed the stop: do not jump to a later loop
      }
      from = bi; return at
    })
  }
  at(sh, m) {
    const { c, d } = this.shape(sh); let lo = 0, hi = d.length - 1
    while (hi - lo > 1) { const k = lo + hi >> 1; d[k] <= m ? lo = k : hi = k }
    const u = d[hi] > d[lo] ? (m - d[lo]) / (d[hi] - d[lo]) : 0, a = c[lo], b = c[hi]
    return { lon: a[0] + (b[0] - a[0]) * u, lat: a[1] + (b[1] - a[1]) * u, bearing: (Math.atan2((b[0] - a[0]) * 77400, (b[1] - a[1]) * 111320) * 180 / Math.PI + 360) % 360 }
  }
  /** Trips on the road now, placed where the timetable says they should be. */
  scheduled(now = rome()) {
    const day = dayDiff(now.date, this.from), out = []
    for (const tr of this.trips) for (const o of [0, 1440]) {
      const m = now.min + o
      if (m < tr.tm[0] || m >= tr.tm.at(-1) || !tr.days.has(day - (o ? 1 : 0))) continue
      let k = 0; while (tr.tm[k + 1] <= m) k++
      const al = this.along(tr), span = tr.tm[k + 1] - tr.tm[k] || 1, u = Math.max(0, Math.min(1, ((m - tr.tm[k]) / span - .1) / .9))
      if (!this.shape(tr.sh).c.length) continue
      out.push({ id: 't:' + tr.id, trip: tr, route: tr.route, live: false, next: this.stops[tr.st[k + 1]], ...this.at(tr.sh, al[k] + (al[k + 1] - al[k]) * u) })
    }
    return out
  }
  departures(stop, n = 12, now = rome()) {
    const day = dayDiff(now.date, this.from), out = []
    for (const [o, d] of [[1440, -1], [0, 0], [-1440, 1]]) for (const [m, tr] of this.dep[stop])
      if (m - o >= now.min - .5 && m - o < now.min + 1080 && tr.days.has(day + d)) out.push({ in: m - o - now.min, at: m, trip: tr, tomorrow: d === 1 && m < 1440 && m - o >= 1440 })
    return out.sort((a, b) => a.in - b.in).slice(0, n)
  }
  /** One shape per direction: the most used one. */
  routeShapes(no) {
    const n = {}
    for (const tr of this.trips) if (tr.route.no === no) { const k = tr.route.id + '|' + tr.sh; n[k] = (n[k] || 0) + 1 }
    const best = {}
    for (const k in n) { const r = k.split('|')[0]; if (!best[r] || n[k] > n[best[r]]) best[r] = k }
    return Object.values(best).map(k => +k.split('|')[1])
  }
}
