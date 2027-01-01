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
  /** Next departures from a stop. Looks 18 hours ahead, or, when that is empty, at the next day that has any (up to 14 days). */
  departures(stop, n = 12, now = rome()) {
    const day = dayDiff(now.date, this.from); let out = []
    for (let d = -1; d <= 14; d++) {
      if (d > 1 && out.length) break
      for (const [m, tr] of this.dep[stop]) {
        const wait = m + d * 1440 - now.min
        if (wait >= -.5 && tr.days.has(day + d)) out.push({ in: wait, at: m, trip: tr, ahead: Math.floor((m + d * 1440) / 1440) })
      }
    }
    const soon = out.filter(x => x.in < 1080); if (soon.length) out = soon
    return out.sort((a, b) => a.in - b.in).slice(0, n)
  }
  /** Is there any trip on this date? */
  runsOn(date) { const d = dayDiff(date, this.from); return this.trips.some(tr => tr.days.has(d)) }
  /** First departure in the area after now, optionally for one line. Null when the timetable has none in the next 14 days. */
  nextDeparture(now = rome(), no = null) {
    const day = dayDiff(now.date, this.from); let best = null
    for (let d = -1; d <= 14 && !(best && d > 1 && best.in < (d - 1) * 1440); d++) for (const tr of this.trips) {
      if (!tr.days.has(day + d) || no && tr.route.no !== no) continue
      for (let k = 0; k < tr.st.length - 1; k++) {
        const wait = tr.tm[k] + d * 1440 - now.min
        if (wait < 0 || !this.stops[tr.st[k]].inside) continue
        if (!best || wait < best.in) best = { in: wait, at: tr.tm[k], trip: tr, stop: this.stops[tr.st[k]], ahead: Math.floor((tr.tm[k] + d * 1440) / 1440) }
        break
      }
    }
    return best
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
