// Address search over data/addresses.json (OpenStreetMap). Runs in the browser, so nothing typed leaves the device.
const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const words = s => fold(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean)
const ABBR = [[/^\s*p\.?\s?(zz?a|le)\.?(?=\s)/, (_, x) => x === 'le' ? 'piazzale' : 'piazza'], [/^\s*v\.?\s?le\.?(?=\s)/, 'viale'], [/^\s*c\.?\s?so\.?(?=\s)/, 'corso'], [/^\s*l\.?\s?go\.?(?=\s)/, 'largo'], [/^\s*v\.(?=\s?\S)/, 'via '], [/^\s*b\.?\s?go\.?(?=\s)/, 'borgo'], [/^\s*vic\.(?=\s?\S)/, 'vicolo ']]
const SKIP = new Set(['pn', 'italia', 'italy', 'n', 'nr', 'num', 'civico'])
const LINK = new Set(['di', 'del', 'della', 'dei', 'delle', 'dello', 'degli', 'al', 'alla', 'la', 'il', 'lo', 'le', 'l', 'd', 'e', 'in'])
const TYPE = new Set(['via', 'viale', 'piazza', 'piazzale', 'piazzetta', 'vicolo', 'corso', 'largo', 'borgo', 'strada', 'galleria', 'vial', 'salita', 'contrada', 'localita', 'rotonda'])

// Street signs, OpenStreetMap and people write numbers differently: "XX Settembre", "Venti Settembre", "20 Settembre".
const NUM = Object.fromEntries('uno due tre quattro cinque sei sette otto nove dieci undici dodici tredici quattordici quindici sedici diciassette diciotto diciannove venti ventuno ventidue ventitre ventiquattro venticinque ventisei ventisette ventotto ventinove trenta trentuno'.split(' ').map((w, i) => [w, String(i + 1)]))
'ii iii iv vi vii viii ix xi xii xiii xiv xv xvi xvii xviii xix xx xxi xxii xxiii xxiv xxv xxvi xxvii xxviii xxix xxx xxxi'.split(' ').forEach(r => { let n = 0; const v = { i: 1, v: 5, x: 10 }; [...r].forEach((c, i) => { n += v[c] < (v[r[i + 1]] || 0) ? -v[c] : v[c] }); NUM[r] = String(n) })
// After a name, as in "Vittorio Emanuele II", a digit is more likely a house number, so these only match each other.
const ORD = { primo: 'o1', secondo: 'o2', ii: 'o2', terzo: 'o3', iii: 'o3', quarto: 'o4', iv: 'o4', xxiii: 'o23', ventitreesimo: 'o23' }
const same = (w, x) => w === x || (NUM[w] || w) === (NUM[x] || x) || (ORD[w] && ORD[w] === ORD[x])

export class Addresses {
  constructor(d) {
    this.updated = d.updated
    this.towns = d.comuni.map(n => ({ n, w: words(n) }))
    this.list = [...d.streets.map(([n, c, x, y, h]) => ({ n, c, x, y, h })), ...d.places.map(([n, c, x, y]) => ({ n, c, x, y, place: true }))].map(s => ({ ...s, w: words(s.n) }))
  }
  numbers(s) { return s.nums ||= (s.h || '').split(' ').filter(Boolean).map(t => { const [h, x, y] = t.split(':'); return { h, lon: (s.x + +x) / 1e5, lat: (s.y + +y) / 1e5 } }) }
  /** Best matches first: { n, town, lon, lat, num, missing, place, k }. A lower k is a better match. */
  find(text, [lon, lat] = [12.6601, 45.9564], max = 12) {
    let q = ` ${fold(text)} `; for (const [r, s] of ABBR) q = q.replace(r, s)
    q = q.replace(/\b\d{5}\b/g, ' ').replace(/(\d)\s*[/-]\s*([a-z0-9]{1,3})\b/g, '$1/$2').replace(/\b(\d+)\s+([a-z])(?=[\s,]|$)/, '$1/$2')
    const tk = q.split(/[^a-z0-9/]+/).filter(x => x && !SKIP.has(x)); if (!tk.some(x => /[a-z]{2}|\d/.test(x)) || tk.join('').length < 2) return []
    const out = []
    for (const s of this.list) {
      const tw = this.towns[s.c].w; let num = '', last = -1, score = 0, ok = true, core = 0, used = new Set()
      tk.forEach((x, i) => {
        if (!ok) return
        const end = i === tk.length - 1, full = s.w.findIndex((w, j) => !used.has(j) && same(w, x)), j = full >= 0 ? full : /^\d/.test(x) ? -1 : s.w.findIndex((w, j) => !used.has(j) && w.startsWith(x))
        if (j >= 0 && !(x.length < 3 && full < 0 && !end && !text.includes('.'))) { used.add(j); score += (full >= 0 ? 0 : .15) + (j < last ? .3 : 0); last = j; if (!TYPE.has(x) && !LINK.has(x)) core++ }
        else if (tw.some(w => w === x || (x.length > 2 && w.startsWith(x)))) score += .02
        else if (/^\d+([a-z]|\/[a-z0-9]+)?$/.test(x) && !num && i && !s.place) num = x
        else if (!LINK.has(x)) ok = false
      })
      if (!ok || !used.size) continue
      const left = s.w.filter((w, j) => !used.has(j) && !TYPE.has(w) && !LINK.has(w)).length
      const rank = score + left * .12 + (core ? 0 : .6) + Math.hypot((s.x / 1e5 - lon) * .7, s.y / 1e5 - lat) * 1.5
      out.push({ s, num, k: rank })
    }
    if (!out.length) { const j = tk.join(''); if (j.length > 4) for (const s of this.list) if (s.w.join('').startsWith(j)) out.push({ s, num: '', k: .5 }) }
    return out.sort((a, b) => a.k - b.k).slice(0, max).flatMap(({ s, num, k }) => {
      const base = { n: s.n, town: this.towns[s.c].n, place: !!s.place, k }, street = { ...base, lon: s.x / 1e5, lat: s.y / 1e5 }
      if (!num) return [street]
      const flat = h => h.toLowerCase().replace(/[^a-z0-9]/g, ''), want = flat(num), all = this.numbers(s)
      const same = all.filter(a => flat(a.h) === want), near = all.filter(a => new RegExp(`^${want}[a-z]`).test(flat(a.h))).slice(0, 3)
      const hit = [...same, ...near].map((a, i) => ({ ...base, num: a.h, lon: a.lon, lat: a.lat, k: k - 1 + i * .01 }))
      return hit.length ? hit : [{ ...street, missing: num.toUpperCase(), k: k + .5 }]
    }).sort((a, b) => a.k - b.k).slice(0, max)
  }
}
