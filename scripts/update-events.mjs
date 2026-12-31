// Refresh public/data/events.json from Pordenone City Experience (schema.org Event data on each page).
// Only pages that are new, or not checked for a week, are fetched, a few at a time.
import fs from 'node:fs'
import { VENUES, PRESS, matchVenue } from '../lib/venues.js'
const SITE = 'https://pordenonecityexperience.com', UA = { 'User-Agent': 'city-map-app (daily event refresh)' }
const file = new URL('../public/data/events.json', import.meta.url), cacheFile = new URL('./events-cache.json', import.meta.url)
const today = process.env.TODAY || new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' }).format(new Date())
const cache = fs.existsSync(cacheFile) ? JSON.parse(fs.readFileSync(cacheFile)) : {}
const get = async u => { const r = await fetch(u, { headers: UA, signal: AbortSignal.timeout(25000) }); if (!r.ok) throw Error(`${r.status} ${u}`); return r.text() }
export const dec = s => String(s || '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(n)).replace(/&#x([\da-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
export const parseList = h => [...new Set([...h.matchAll(/href="\/it\/eventi\/([^"?#/]+)"/g)].map(m => m[1]))]
const iso = d => /^\d{4}-\d\d-\d\d/.test(d || '') ? d.slice(0, 10) : ''
export function parsePage(h) {
  let ld = null
  for (const m of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) try { const j = JSON.parse(m[1]), e = [j['@graph'] || j].flat().find(x => /Event$/.test(x['@type'])); if (e) ld = e } catch {}
  const dl = Object.fromEntries([...h.matchAll(/<dt[^>]*>([\s\S]*?)<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/g)].map(m => [dec(m[1]).toLowerCase(), dec(m[2])]))
  const title = dec(ld?.name || (h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1])
  return { title, start: iso(ld?.startDate), end: iso(ld?.endDate) || iso(ld?.startDate), when: dl.quando || '', place: dl.dove || dec(ld?.location?.name), cat: dl.categoria || '', desc: dec(ld?.description).slice(0, 400) }
}
const MONTHS = 'gennaio febbraio marzo aprile maggio giugno luglio agosto settembre ottobre novembre dicembre'.split(' ')
const pad = n => String(n).padStart(2, '0')
/** "12 e 14 marzo 2027" -> two separate dates. */
export function splitDates(s) {
  const m = s.match(/^((?:\d{1,2}(?:, | e )?)+) ([a-z]+) (\d{4})$/i), k = m && MONTHS.indexOf(m[2].toLowerCase())
  return m && k >= 0 && / e |, /.test(m[1]) ? m[1].split(/, | e /).map(d => `${m[3]}-${pad(k + 1)}-${pad(d)}`) : null
}
const SEASON = { primavera: ['03-21', '06-20'], estate: ['06-21', '09-22'], autunno: ['09-23', '12-20'] }
const last = (y, m) => `${y}-${pad(m)}-${new Date(Date.UTC(y, m, 0)).getUTCDate()}`
/** Dates written out in Italian, for pages without machine-readable ones: exact days, months or seasons. */
export function parseWhen(s) {
  s = String(s || '').toLowerCase(); const M = MONTHS.join('|'), Y = +(s.match(/20\d\d/) || [])[0]; if (!Y) return null
  const one = s.match(new RegExp(`(\\d{1,2})\\s*[–-]\\s*(\\d{1,2}) (${M}) (\\d{4})`)); if (one) { const m = pad(MONTHS.indexOf(one[3]) + 1); return { start: `${one[4]}-${m}-${pad(one[1])}`, end: `${one[4]}-${m}-${pad(one[2])}` } }
  const all = [...s.matchAll(new RegExp(`(?:(\\d{1,2}) )?(${M})(?: (\\d{4}))?`, 'g'))].map(m => ({ d: m[1] && +m[1], m: MONTHS.indexOf(m[2]) + 1, y: +m[3] || 0 }))
  if (all.length) {
    const a = all[0], b = all.reduce((p, c) => (c.y || Y) * 12 + c.m > (p.y || Y) * 12 + p.m ? c : p), yb = b.y || Y, ya = a.y || (a.m > b.m ? yb - 1 : yb)
    return { start: `${ya}-${pad(a.m)}-${pad(a.d || 1)}`, end: /prosegue nel (\d{4})/.test(s) ? `${Y}-12-31` : b.d ? `${yb}-${pad(b.m)}-${pad(b.d)}` : last(yb, b.m), ...(all.every(x => x.d) ? {} : { approx: 1 }) }
  }
  const k = Object.keys(SEASON).find(k => s.includes(k)); return k ? { start: `${Y}-${SEASON[k][0]}`, end: `${Y}-${SEASON[k][1]}`, approx: 1 } : null
}
const CAT = [[/fier|expo|espos.*commerc/i, 'fair'], [/music|concert/i, 'music'], [/teatr|danza|spettacol/i, 'stage'], [/cinema|film/i, 'film'], [/famigl|bambin|ragazz|laborator/i, 'family'], [/arte|mostr|fumett|fotograf|museo/i, 'art'], [/libr|letterat|incontr|conferen|festival cultural/i, 'books'], [/sport/i, 'sport'], [/tradizion|natale|ricorren|manifestaz|sagr/i, 'tradition']]
export const category = (cat, title, slug) => /^fiera-/.test(slug) ? 'fair' : /happy kids|opera baby/i.test(title) ? 'family' : (CAT.find(([r]) => r.test(cat)) || CAT.find(([r]) => r.test(title)) || [, 'culture'])[1]
const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const STOP = new Set('il lo la i gli le l un una di del della dei e a al the and pordenone festival 2026 2027 mostra tour grande tributo per dal d con'.split(' '))
const words = s => new Set(norm(s).split(' ').filter(w => w.length > 2 && !STOP.has(w)))
const same = (a, b) => { if (a.end < b.start || b.end < a.start || Math.abs(Date.parse(a.start) - Date.parse(b.start)) > 3 * 864e5) return false; const x = words(a.title), y = words(b.title), n = [...x].filter(w => y.has(w)).length; return n > 0 && n >= Math.min(x.size, y.size) * .6 }
const SKIP = /chiusura uffici|calendario isia/i

async function main() {
  const slugs = parseList(await get(SITE + '/it/events'))
  if (slugs.length < 40) throw Error(`only ${slugs.length} events in the listing: the page has probably changed, keeping the old file`)
  const week = Date.now() - 7 * 864e5, todo = slugs.filter(s => !cache[s] || cache[s].at < week)
  let failed = 0
  const work = async () => { for (let s; s = todo.shift();) { try { cache[s] = { at: Date.now(), ...parsePage(await get(`${SITE}/it/eventi/${s}`)) } } catch (e) { failed++; console.warn(e.message) } await new Promise(r => setTimeout(r, 250)) } }
  await Promise.all([1, 2, 3, 4].map(work))
  for (const s in cache) if (!slugs.includes(s)) delete cache[s]
  const { pois } = JSON.parse(fs.readFileSync(new URL('../public/data/pois.json', import.meta.url)))
  const places = pois.filter(p => ['culture', 'nature', 'sport', 'service'].includes(p[1]) && norm(p[0]).split(' ').length > 1).map(p => [norm(p[0]), p]).sort((a, b) => b[0].length - a[0].length)
  const out = []
  // curated pages (no source prefix or trailing date) come first, so they win over duplicates
  const rank = s => (/^(pt|pl|n26|n2026|n2027)-/.test(s) ? 2 : /\d{4}-\d\d-\d\d$/.test(s) ? 1 : 0)
  for (const id of slugs.sort((a, b) => rank(a) - rank(b))) {
    const c = { ...cache[id] }, w = !c.start && parseWhen(c.when); if (w) Object.assign(c, w)
    if (!c.start || !c.title || SKIP.test(c.title) || c.end < today) continue
    if (/da annunciare|^varie$/i.test(c.place)) c.place = ''
    const e = { id, title: c.title === c.title.toUpperCase() && c.title.length > 6 ? c.title.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()) : c.title, start: c.start, end: c.end, venue: matchVenue(c.place) || PRESS[id] || (/^verdi-/.test(id) ? 'verdi' : /^fiera-/.test(id) && !c.place ? 'fiera' : ''), cat: category(c.cat, c.title, id), url: `${SITE}/it/eventi/${id}` }
    if (c.desc) e.desc = c.desc
    const d = splitDates(c.when); if (d) { e.dates = d; e.start = d[0]; e.end = d.at(-1) }
    if (c.approx || /indicativ|da annunciare|da confermare/i.test(c.when)) e.approx = 1
    if (!e.venue && c.place && norm(c.place) !== 'pordenone') {
      e.venueName = c.place.slice(0, 120); const n = ` ${norm(c.place)} `, p = places.find(([k]) => n.includes(` ${k} `))
      if (p) { e.lon = p[1][2]; e.lat = p[1][3] }
    }
    const twin = out.find(o => same(o, e)); if (twin) { if (!twin.venue && !twin.lon && (e.venue || e.lon)) Object.assign(twin, { venue: e.venue, venueName: e.venueName, lon: e.lon, lat: e.lat }); twin.desc ||= e.desc; continue }
    out.push(e)
  }
  if (out.length < 30) throw Error(`only ${out.length} usable events, keeping the old file`)
  out.sort((a, b) => a.start < b.start ? -1 : a.start > b.start ? 1 : a.id < b.id ? -1 : 1)
  fs.writeFileSync(file, JSON.stringify({ updated: today, events: out })); fs.writeFileSync(cacheFile, JSON.stringify(cache, null, 0))
  console.log(`${slugs.length} listed, ${out.length} kept, ${out.filter(e => VENUES[e.venue]?.[1] || e.lon).length} on the map, ${failed} pages failed`)
}
if (process.argv[1]?.endsWith('update-events.mjs')) await main()
