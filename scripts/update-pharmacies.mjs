// Pharmacy rota -> public/data/pharmacies.json. Downloads the two public PDFs, reads them, and finds each pharmacy on the map.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { Addresses } from '../src/address.js'
export const SITE = 'https://www.farmaciecomunalifvg.it/turni/'
const FILE = 'public/data/pharmacies.json', LOW = new Set('di del della delle dei dello degli e ed al alla alle ai da in'.split(' '))
const ACCENT = { a: 'à', e: 'è', i: 'ì', o: 'ò', u: 'ù' }
/** "VIA XX SETTEMBRE, 49 - FRAZ. TORRE" -> "Via XX Settembre, 49, Torre" */
export const nice = s => s.toLowerCase().replace(/([aeiou])'(?=$|[\s,])/g, (_, v) => ACCENT[v]).replace(/\s*-\s*(fraz\.\s*)?(?=[a-z])/g, ', ').replace(/\s+,/g, ',').replace(/,(?=\S)/g, ', ').replace(/\bn\.\s*(?=\d)/g, '').replace(/\.(?=[a-z]{3})/g, '. ')
  .replace(/[\p{L}\d]+/gu, (w, i, all) => i && all[i + w.length] === "'" && /^(all|dell|nell|sull|un|l)$/.test(w) ? w : LOW.has(w) && i ? w : /^(i{2,3}|iv|vi{1,3}|ix|x{1,3}(i{1,3}|iv|vi{0,3}|ix)?)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)).replace(/ D'(?=Italia|Asio)/g, " d'").trim()
export function shortName(s) {
  s = s.replace(/^(FARMACI[AE])\s+(DOTT\.?RI|DR\.I|DOTTORI|DOTTORESSA|DR\.SSA)\s+/i, '$1 ')
  s = s.split(/,?\s+(?:S\.?\s?R\.?\s?L\b|S\.?N\.?C\b|S\.?A\.?S\b|S\.P\.A|SOCIETA'|DE(?:L|LLA|LLE|I) (?:DR|DOTT|D\.RI)|(?:- )?SRL\b|DR\.|DR\.SSA|DOTT\.)/i)[0].replace(/\s*-\s*$/, '')
  s = s.replace(/^(FARMACIA (?!COMUNALE\b)(?:(?!DI )\S+ )+?)DI .*$/i, '$1').replace(/^FARMACIE COMUNALI F\.?V\.?G\.?.*/i, 'FARMACIA COMUNALE')
  return nice(s).replace(/^Lafarmacia\. ?/, 'Lafarmacia.')
}
export function build({ duty, extra }, addresses, pois, stamp) {
  const A = new Addresses(addresses), inMap = new Map(addresses.comuni.map(n => [n.toLowerCase(), n])), list = [], ix = new Map(), loose = []
  const tel = s => s.replace(/\D/g, '').replace(/^39(?=\d{9})/, ''), phone = new Map(pois.filter(p => p[7]).map(p => [tel(p[7]), p]))
  const id = (c, n, a, ph = []) => {
    const k = `${c}|${a}`.toUpperCase().replace(/[^A-Z0-9|]/g, ''); if (ix.has(k)) return ix.get(k)
    const town = inMap.get(c.toLowerCase()) || nice(c), f = { n: shortName(n), a: nice(a), c: town, t: ph.map(p => p.trim()), at: null }
    if (inMap.has(c.toLowerCase())) {
      const [street, ...num] = f.a.split(', '), no = (num.join(' ').match(/^\d+(\/[A-Z]\b)?/i) || [''])[0], h = A.find(`${street} ${no}, ${town}`).find(r => r.town === town && !r.place), p = ph.map(tel).map(x => phone.get(x)).find(Boolean)
      if (h?.num) f.at = [h.lon, h.lat]; else if (p) f.at = [p[2], p[3]]; else if (h) { f.at = [h.lon, h.lat]; f.near = 1; loose.push(`${f.n}, ${f.a}, ${town}`) } else loose.push(`NOT FOUND ${f.a}, ${town}`)
    }
    list.push(f); ix.set(k, list.length - 1); return list.length - 1
  }
  const d = duty.map(([c, n, a, ph, from, to, night]) => [id(c, n, a, ph), from, to, night]), x = extra.map(([c, n, a, day, hours]) => [id(c, n, a), day, hours])
  const once = [...new Map(x.map(r => [r[0] + r[1], r])).values()]
  return { data: { updated: stamp, from: d.reduce((m, r) => r[1] < m ? r[1] : m, '9'), to: d.reduce((m, r) => r[2] > m ? r[2] : m, ''), list, duty: d, extra: once }, loose }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = mkdtempSync(join(tmpdir(), 'rota-')), read = f => JSON.parse(readFileSync(f, 'utf8')), files = []
  for (const f of ['TURNISETTIMANE.PDF', 'APERTURESTRAORDINARIE.PDF']) { const r = await fetch(SITE + f, { headers: { 'User-Agent': 'city-map-app' }, signal: AbortSignal.timeout(60000) }); if (!r.ok) throw Error(`${f}: HTTP ${r.status}`); files.push(join(dir, f)); writeFileSync(files.at(-1), Buffer.from(await r.arrayBuffer())) }
  const raw = JSON.parse(execFileSync('python3', ['data-pipeline/read_pharmacies.py', ...files], { maxBuffer: 5e7, stdio: ['ignore', 'pipe', 'inherit'] }))
  const { data, loose } = build(raw, read('public/data/addresses.json'), read('public/data/pois.json').pois, new Date().toISOString().slice(0, 10))
  let old = {}; try { old = read(FILE) } catch {}
  const same = JSON.stringify({ ...old, updated: 0 }) === JSON.stringify({ ...data, updated: 0 })
  if (!same) writeFileSync(FILE, JSON.stringify(data))
  console.log(`${data.list.length} pharmacies, rota ${data.from} to ${data.to}${same ? ', no change' : ''}`); loose.forEach(l => console.log('approximate:', l))
}
