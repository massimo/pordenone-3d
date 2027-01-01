// Opening hours from OpenStreetMap (© OpenStreetMap contributors, ODbL) -> public/data/hours.json
// Runs weekly in a GitHub Action. By hand: node scripts/update-hours.mjs. The app matches them to its places (lib/hours.js).
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const FILE = 'public/data/hours.json', BOX = '45.83,12.44,46.10,12.93'
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter']
const QUERY = `[out:json][timeout:170][bbox:${BOX}];nwr["opening_hours"]["name"];out tags center qt;`
const KINDS = ['shop', 'amenity', 'tourism', 'healthcare', 'leisure', 'office', 'craft', 'historic']
const r5 = x => Math.round(x * 1e5) / 1e5, tidy = s => (s || '').replace(/\s+/g, ' ').trim()

export function build(d) {
  const list = d.elements.map(({ type, id, lon, lat, center, tags: g }) => {
    const k = KINDS.find(k => g[k] && g[k] !== 'no' && g[k] !== 'vacant'), x = lon ?? center?.lon, y = lat ?? center?.lat
    if (!k || x == null || !tidy(g.opening_hours)) return
    return [tidy(g.name), `${k}=${g[k].split(';')[0]}`, r5(x), r5(y), tidy(g.opening_hours), type[0] + id, tidy([g['addr:street'], g['addr:housenumber']].filter(Boolean).join(' ')), tidy(g.phone || g['contact:phone']).split(';')[0], tidy(g.website || g['contact:website']).split(';')[0], g['check_date:opening_hours'] || g.check_date || '']
  }).filter(Boolean).sort((a, z) => a[5] < z[5] ? -1 : 1)
  return { updated: (d.osm3s?.timestamp_osm_base || new Date().toISOString()).slice(0, 10), list }
}
async function ask() {
  for (let i = 0; i < 6; i++) {
    const u = SERVERS[i % SERVERS.length]
    try {
      const r = await fetch(u, { method: 'POST', headers: { 'User-Agent': 'city-map-app', 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ data: QUERY }), signal: AbortSignal.timeout(180000) })
      if (!r.ok) throw Error(`HTTP ${r.status}`)
      const d = await r.json(); if (d.remark || !d.elements?.length) throw Error(d.remark || 'empty answer')
      return d
    } catch (e) { console.warn(new URL(u).host, e.message); await new Promise(r => setTimeout(r, 8000 * (i + 1))) }
  }
  throw Error('No answer')
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const d = build(await ask()), was = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')).list.length : 0
  if (d.list.length < was * .8) throw Error(`Only ${d.list.length} places with hours, ${was} before. Keeping the old file.`)
  writeFileSync(FILE, JSON.stringify(d)); console.log(`${d.list.length} places with opening hours`)
}
