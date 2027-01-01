// Opening hours in OpenStreetMap's notation: https://wiki.openstreetmap.org/wiki/Key:opening_hours
// Reads the forms used around Pordenone: days, months, times, breaks, "off", public holidays. Anything else gives null and is shown as written.
const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'], MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const D = `(?:${DAYS.join('|')}|PH)`, M = `(?:${MONTHS.join('|')})`, T = '\\d\\d?:\\d\\d', SPAN = `${T}\\s*-\\s*${T}\\+?|${T}\\+`
const RULE = new RegExp(`^(?:(${M}(?: \\d\\d?(?![\\d:]))?(?:\\s*-\\s*${M}(?: \\d\\d?(?![\\d:]))?)?)\\s*:?\\s*)?(?:(${D}(?:\\s*[-,]\\s*${D})*)\\s*:?\\s*)?(24/7|off|closed|(?:${SPAN})(?:\\s*,\\s*(?:${SPAN}))*)?$`)
const min = s => { const [h, m] = s.split(':'); return +h * 60 + +m }
const plus = (d, n) => new Date(Date.parse(d + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10)
const weekday = d => (new Date(d + 'T00:00Z').getUTCDay() + 6) % 7

export function parseHours(text) {
  const rules = []
  for (const [i, group] of text.replace(/\s+/g, ' ').split(';').entries()) for (const [j, part] of group.split(new RegExp(`(?<=\\d\\+?|off|closed)\\s*,\\s*(?=(?:${D}|${M})\\b)`)).entries()) {
    if (!part.trim()) continue
    const m = RULE.exec(part.trim()); if (!m || !m[3] && !m[1]) return null
    const r = { add: j > 0 && i >= 0, days: null, ph: false, span: null, times: [] }
    if (m[1]) {
      const [a, b] = m[1].split(/\s*-\s*/), md = (s, end) => { const [n, d] = s.split(' '); return (MONTHS.indexOf(n) + 1) * 100 + +(d || (end ? 31 : 1)) }
      r.span = [md(a), md(b || a, true)]
    }
    if (m[2]) {
      r.days = new Set()
      for (const p of m[2].split(/\s*,\s*/)) {
        const [a, b] = p.split(/\s*-\s*/).map(x => x === 'PH' ? 'PH' : DAYS.indexOf(x))
        if (a === 'PH') { if (b !== undefined) return null; r.ph = true } else if (b === 'PH') return null
        else for (let k = a; ; k = (k + 1) % 7) { r.days.add(k); if (k === (b ?? a)) break }
      }
    }
    if (!m[3] || m[3] === '24/7') r.times = [[0, 1440]]
    else if (/\d/.test(m[3])) for (const s of m[3].split(/\s*,\s*/)) {
      const open = s.endsWith('+'), [a, b] = s.replace('+', '').split(/\s*-\s*/).map(min), e = b === undefined ? null : b <= a ? b + 1440 : b
      if (a > 1440 || e > 2880) return null
      r.times.push([a, e, open])
    }
    rules.push(r)
  }
  return rules.length ? rules : null
}
/** Italian public holidays, with Easter Monday. */
export function holiday(d) {
  const y = +d.slice(0, 4), a = y % 19, b = y / 100 | 0, c = y % 100, h = (19 * a + b - (b / 4 | 0) - ((b - ((b + 8) / 25 | 0) + 1) / 3 | 0) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * (c / 4 | 0) - h - c % 4) % 7, m = (a + 11 * h + 22 * l) / 451 | 0, q = h + l - 7 * m + 114
  const easter = `${y}-${String(q / 31 | 0).padStart(2, '0')}-${String(q % 31 + 1).padStart(2, '0')}`
  return ['01-01', '01-06', '04-25', '05-01', '06-02', '08-15', '10-04', '11-01', '12-08', '12-25', '12-26'].includes(d.slice(5)) || d === easter || d === plus(easter, 1)
}
/** The opening times of one day: { times: [[from, to, open-ended]], unsure } in minutes. Unsure on a holiday the hours say nothing about. */
export function hoursOn(rules, d) {
  const w = weekday(d), md = +d.slice(5, 7) * 100 + +d.slice(8), hol = holiday(d)
  const inSpan = r => !r.span || (r.span[0] <= r.span[1] ? md >= r.span[0] && md <= r.span[1] : md >= r.span[0] || md <= r.span[1])
  const run = ok => rules.filter(r => inSpan(r) && ok(r)).reduce((t, r) => r.add && t ? [...t, ...r.times] : r.times, null)
  const ph = hol ? run(r => r.ph) : null, times = ph || run(r => !r.days && !r.ph || r.days?.has(w)) || []
  return { times: [...times].sort((a, b) => a[0] - b[0]), unsure: hol && !ph && !always(rules) }
}
export const always = rules => rules.every(r => !r.days && !r.span && r.times.length === 1 && r.times[0][0] === 0 && r.times[0][1] === 1440)
/** Now: { open, until } (until null when open-ended) or { open: false, next: [days ahead, minute] }, or null when a holiday makes it uncertain. */
export function status(rules, d, m) {
  if (always(rules)) return { open: true, all: true }
  const y = hoursOn(rules, plus(d, -1)), t = hoursOn(rules, d)
  const late = !y.unsure && y.times.find(([a, b]) => b > 1440 && m < b - 1440); if (late) return { open: true, until: late[1] - 1440 }
  if (t.unsure) return null
  const cur = t.times.find(([a, b]) => m >= a && (b === null || m < b))
  if (cur) {
    let end = cur[1]; if (end === null || cur[2]) return { open: true, until: null }
    for (let n = 1; end === 1440 && n < 8; n++) { const x = hoursOn(rules, plus(d, n)), f = !x.unsure && x.times.find(s => s[0] === 0); if (!f) break; if (f[1] !== 1440 || f[2]) return { open: true, until: f[1], ahead: n } }
    return { open: true, until: end }
  }
  for (let n = 0; n < 8; n++) { const x = hoursOn(rules, plus(d, n)); if (x.unsure) continue; const f = x.times.find(s => n || s[0] > m); if (f) return { open: false, next: [n, f[0]] } }
  return { open: false }
}

// ---- which hours belong to which place
const COMMON = new Set('il lo la i gli le l un di da de del della dei delle dello al alla allo ai alle e ed a in per con d and the s srl snc spa sas ristorante trattoria osteria pizzeria bar caffe cafe cafè gelateria pasticceria farmacia panificio panetteria supermercato albergo hotel negozio pub enoteca pordenone biblioteca civica comunale banca ufficio postale'.split(' '))
const words = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ')
const own = (s, town) => { const t = new Set(words(town || '')); return words(s).filter(x => !COMMON.has(x) && !t.has(x)) }
/** 0 to 1: how well two names agree, looking only at the words that tell places apart. */
export function sameName(a, b, town) {
  if (words(a).join('') === words(b).join('')) return 1
  const x = own(a, town), y = own(b, town); if (!x.length || !y.length) return 0
  if (x.join('') === y.join('')) return .95
  const n = x.filter(w => y.includes(w)).length, big = x.filter(w => y.includes(w) && w.length > 3).length
  return big ? n / Math.min(x.length, y.length) * .6 + n / Math.max(x.length, y.length) * .3 : 0
}
const KIND = { restaurant: 'food', fast_food: 'food', food_court: 'food', cafe: 'drink', bar: 'drink', pub: 'drink', ice_cream: 'drink', pharmacy: 'health', doctors: 'health', dentist: 'health', library: 'culture', museum: 'culture', bank: 'service', post_office: 'service', police: 'service', marketplace: 'shop', hotel: 'stay', park: 'nature' }
const GROUP = { food: 'eat', drink: 'eat', shop: 'eat' } // a bar can be listed as a restaurant, a pastry shop as a café
export const kindOf = tag => tag.startsWith('shop=') ? 'shop' : KIND[tag.split('=')[1]]
/** Gives each place its hours. Returns { hours: Map(place index -> row), extra: [rows that match no place] }. */
export function matchHours(places, list) {
  list = list.filter(h => !/^unknown$|^24\/7 (closed|off)$/.test(h[4]))
  const pairs = [], dist = (p, h) => Math.hypot((p.lon - h[2]) * 77400, (p.lat - h[3]) * 111320)
  list.forEach((h, j) => {
    const k = kindOf(h[1])
    places.forEach((p, i) => {
      const d = dist(p, h); if (d > 200) return
      if (k && (GROUP[k] || k) !== (GROUP[p.k] || p.k)) return
      if (!k && !['culture', 'service', 'health', 'sport', 'nature'].includes(p.k)) return // a school must not lend its hours to the bar next door
      const s = d < 50 && [p.n, h[0]].every(n => words(n).includes('biblioteca')) ? .8 : sameName(p.n, h[0], p.town); if (s >= .95 || s >= .6 && d < 120 || s >= .5 && d < 50) pairs.push([s - d / 1000, i, j])
    })
  })
  const hours = new Map(), used = new Set()
  for (const [, i, j] of pairs.sort((a, b) => b[0] - a[0])) if (!hours.has(i) && !used.has(j)) { hours.set(i, list[j]); used.add(j) }
  const twin = h => [...hours].some(([i]) => dist(places[i], h) < 60 && sameName(places[i].n, h[0], places[i].town) >= .5) // mapped twice
  return { hours, extra: list.filter((h, j) => !used.has(j) && !twin(h) && kindOf(h[1]) && places.some(p => dist(p, h) < 1000)) }
}
