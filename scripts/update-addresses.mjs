// Streets, house numbers and localities from OpenStreetMap (© OpenStreetMap contributors, ODbL) -> public/data/addresses.json
// Runs in the GitHub Action. By hand: node scripts/update-addresses.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const FILE = 'public/data/addresses.json'
const BOX = [12.44, 45.83, 12.93, 46.10] // what the map covers: W S E N
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
const b = `[bbox:${BOX[1]},${BOX[0]},${BOX[3]},${BOX[2]}]`
const QUERIES = {
  areas: `[out:json][timeout:170]${b};rel["boundary"="administrative"]["admin_level"="8"];out geom;`,
  numbers: `[out:json][timeout:170]${b};nwr["addr:housenumber"];out tags center qt;`,
  streets: `[out:json][timeout:170]${b};way["highway"]["name"];out tags geom qt;`,
  places: `[out:json][timeout:170]${b};node["place"~"^(village|hamlet|suburb|quarter|neighbourhood|locality)$"]["name"];out qt;`,
}
const sleep = ms => new Promise(r => setTimeout(r, ms))
async function ask(name) {
  for (let i = 0; i < 6; i++) {
    const u = SERVERS[i % SERVERS.length]
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'User-Agent': 'city-map-app', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: QUERIES[name] }), signal: AbortSignal.timeout(180000) })
      if (!r.ok) throw Error(`HTTP ${r.status}`)
      const d = await r.json(); if (d.remark || !d.elements?.length) throw Error(d.remark || 'empty answer')
      console.log(name, d.elements.length, d.osm3s?.timestamp_osm_base, new URL(u).host); return d
    } catch (e) { console.warn(name, new URL(u).host, e.message); await sleep(8000 * (i + 1)) }
  }
  throw Error(`No answer for ${name}`)
}
const r5 = x => Math.round(x * 1e5)
const inBox = (x, y) => x >= BOX[0] && x <= BOX[2] && y >= BOX[1] && y <= BOX[3]
const tidy = s => s.replace(/\s+/g, ' ').trim()
const key = s => tidy(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

/** Turns the raw answers into { comuni, streets: [[name, comune, lon, lat, "number:dx:dy ..."]], places: [[name, comune, lon, lat]] }. Coordinates are in 1e-5 degrees. */
export function build({ areas, numbers, streets, places }, names) {
  const A = names.map(n => {
    const rel = areas.elements.find(e => e.tags?.name === n); if (!rel) throw Error(`No boundary for ${n}`)
    // Even-odd test over every boundary segment, so the ways need no joining.
    const seg = rel.members.filter(m => m.type === 'way' && m.geometry).flatMap(m => m.geometry.slice(1).map((p, i) => [m.geometry[i].lon, m.geometry[i].lat, p.lon, p.lat]))
    return { seg, x0: Math.min(...seg.map(s => s[0])), x1: Math.max(...seg.map(s => s[0])), y0: Math.min(...seg.map(s => s[1])), y1: Math.max(...seg.map(s => s[1])) }
  })
  const where = (x, y) => A.findIndex(a => x >= a.x0 && x <= a.x1 && y >= a.y0 && y <= a.y1 && a.seg.reduce((c, [p, q, r, s]) => (q > y) !== (s > y) && x < (r - p) * (y - q) / (s - q) + p ? !c : c, false))
  const S = new Map(), noStreet = Array(names.length).fill(0)
  const street = (n, c) => { const k = `${c}|${key(n)}`; if (!S.has(k)) S.set(k, { n: tidy(n), c, v: [], h: new Map() }); return S.get(k) }
  for (const w of streets.elements) for (const p of w.geometry || []) if (inBox(p.lon, p.lat)) { const c = where(p.lon, p.lat); if (c >= 0) street(w.tags.name, c).v.push([p.lon, p.lat]) }
  for (const e of numbers.elements) {
    const x = e.lon ?? e.center?.lon, y = e.lat ?? e.center?.lat; if (x == null || !inBox(x, y)) continue
    const c = where(x, y); if (c < 0) continue
    const n = e.tags['addr:street'] || e.tags['addr:place']; if (!n) { noStreet[c]++; continue }
    const s = street(n, c)
    for (const h of e.tags['addr:housenumber'].split(/[;,]/)) { const k = h.replace(/\s+/g, '').replace(/:/g, '').toUpperCase(); if (/\d/.test(k) && k.length < 12 && !s.h.has(k)) s.h.set(k, [x, y]) }
  }
  const mid = l => { const mx = l.reduce((a, p) => a + p[0], 0) / l.length, my = l.reduce((a, p) => a + p[1], 0) / l.length; return l.reduce((a, p) => Math.hypot((p[0] - mx) * .7, p[1] - my) < Math.hypot((a[0] - mx) * .7, a[1] - my) ? p : a) }
  const out = [...S.values()].sort((a, z) => a.c - z.c || a.n.localeCompare(z.n, 'it')).map(s => {
    const [X, Y] = mid(s.v.length ? s.v : [...s.h.values()]).map(r5)
    return [s.n, s.c, X, Y, [...s.h].sort((a, z) => parseInt(a[0]) - parseInt(z[0]) || (a[0] < z[0] ? -1 : 1)).map(([h, [x, y]]) => `${h}:${r5(x) - X}:${r5(y) - Y}`).join(' ')]
  })
  const P = places.elements.map(e => [tidy(e.tags.name), where(e.lon, e.lat), r5(e.lon), r5(e.lat)]).filter(p => p[1] >= 0 && p[0] !== names[p[1]]).sort((a, z) => a[1] - z[1] || a[0].localeCompare(z[0], 'it'))
  const stats = names.map((n, c) => { const l = out.filter(s => s[1] === c); return { comune: n, streets: l.length, withNumbers: l.filter(s => s[4]).length, numbers: l.reduce((a, s) => a + (s[4] ? s[4].split(' ').length : 0), 0), noStreet: noStreet[c] } })
  return { data: { updated: (numbers.osm3s?.timestamp_osm_base || new Date().toISOString()).slice(0, 10), comuni: names, streets: out, places: P }, stats }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const names = JSON.parse(readFileSync('public/data/comuni.json', 'utf8')).map(c => c.n), raw = {}
  for (const q of Object.keys(QUERIES)) { raw[q] = await ask(q); await sleep(2000) } // one at a time, to be light on the public servers
  const { data, stats } = build(raw, names), count = d => d.streets.reduce((a, s) => a + (s[4] ? s[4].split(' ').length : 0), 0)
  console.table(stats)
  const was = existsSync(FILE) ? count(JSON.parse(readFileSync(FILE, 'utf8'))) : 0, now = count(data)
  if (now < was * .8 || !now) throw Error(`Only ${now} house numbers, ${was} before. Keeping the old file.`)
  writeFileSync(FILE, JSON.stringify(data)); console.log(`${now} house numbers, ${data.streets.length} streets, ${data.places.length} localities`)
}
