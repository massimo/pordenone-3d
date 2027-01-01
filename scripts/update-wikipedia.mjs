// Wikipedia summaries and photos for culture places -> public/data/wiki.json
// Which article belongs to which place is decided by hand in data-pipeline/wiki-places.json: a wrong match is worse than none.
// Text is CC BY-SA 4.0. Each photo keeps its own licence and author.
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
const FILE = 'public/data/wiki.json', sleep = ms => new Promise(r => setTimeout(r, ms))
const plain = s => (s || '').replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&[a-z]+;/g, ' ').replace(/\s+/g, ' ').trim()
const author = s => plain(s).replace(/^(Nessun autore leggibile automaticamente\. |L'utente che ha caricato in origine il file è stato )/, '').replace(/( presunto|~commonswiki| di Wikipedia in).*$/, '').slice(0, 80)
/** At most about `max` characters, ending at a sentence. */
export function shorten(s, max = 520) {
  s = s.replace(/\s+/g, ' ').replace(/\(\s*[,;]?\s*\)/g, '').replace(/ +([,.;])/g, '$1').trim(); if (s.length <= max) return s
  const c = s.slice(0, max), i = Math.max(...[...c.matchAll(/[a-zà-ú0-9)»"]{3}\.(?= [A-ZÀ-Ú«"])/g)].map(m => m.index + 4), -1)
  return i > 120 ? c.slice(0, i) : c.slice(0, c.lastIndexOf(' ')) + '…'
}
let calls = 0
async function api(lang, p) {
  const u = `https://${lang}.wikipedia.org/w/api.php?` + new URLSearchParams({ action: 'query', format: 'json', formatversion: 2, redirects: 1, ...p })
  for (let i = 0; i < 12; i++) {
    const r = await fetch(u, { headers: { 'User-Agent': 'city-map-app/1.0' }, signal: AbortSignal.timeout(30000) }).catch(() => null)
    if (r?.ok) { calls++; await sleep(1000); return r.json() }
    await sleep(1000 * ((+r?.headers.get('retry-after') || 5) + 1))
  }
  throw Error('Wikipedia is not answering')
}
/** Pages by the title that was asked for, following redirects. */
async function pages(lang, titles, p, n = 20) {
  const out = {}
  for (let i = 0; i < titles.length; i += n) {
    const part = titles.slice(i, i + n); let cont = {}
    do {
      const r = await api(lang, { titles: part.join('|'), ...p, ...cont }), to = Object.fromEntries([...(r.query.normalized || []), ...(r.query.redirects || [])].map(x => [x.from, x.to]))
      for (const t of part) { const x = to[to[t]] || to[t] || t, pg = r.query.pages.find(q => q.title === x); if (pg && (!pg.missing || pg.imageinfo)) out[t] = { ...out[t], ...pg } }
      cont = r.continue
    } while (cont)
  }
  return out
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const want = JSON.parse(readFileSync('data-pipeline/wiki-places.json', 'utf8')).places
  const it = await pages('it', want.map(w => w.title), { prop: 'extracts|pageimages|langlinks|coordinates', exintro: 1, explaintext: 1, exlimit: 20, piprop: 'name', pilimit: 20, lllang: 'en', lllimit: 50, colimit: 50 })
  // Some articles open with a single short line: take the text that follows too.
  for (const p of new Set(Object.values(it))) if (p.extract && p.extract.length < 150) { const r = await api('it', { titles: p.title, prop: 'extracts', explaintext: 1, exsectionformat: 'wiki', exchars: 1100 }), b = r.query.pages[0].extract || ''; p.extract = b.split('\n').filter(l => l.length > 50 && !l.startsWith('=')).slice(0, 3).join(' ') || p.extract }
  const enT = Object.values(it).map(p => p.langlinks?.[0]?.title).filter(Boolean), en = enT.length ? await pages('en', enT, { prop: 'extracts', exintro: 1, explaintext: 1, exlimit: 20 }) : {}
  const files = [...new Set(Object.values(it).map(p => p.pageimage).filter(Boolean))].map(f => `File:${f.replace(/_/g, ' ')}`)
  const img = await pages('it', files, { prop: 'imageinfo', iiprop: 'url|size|extmetadata', iiurlwidth: 640, iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl' }, 40)
  const out = []
  for (const w of want) {
    const p = it[w.title]; if (!p?.extract) { console.warn('No article:', w.title); continue }
    const f = p.pageimage && img[`File:${p.pageimage.replace(/_/g, ' ')}`]?.imageinfo?.[0], m = f?.extmetadata || {}, et = p.langlinks?.[0]?.title, e = { t: p.title, x: shorten(p.extract) }
    if (w.poi) e.poi = w.poi; else { e.n = w.name || p.title.replace(/ \([^)]*\)$/, ''); e.at = w.at; e.c = w.comune }
    if (w.at && !w.poi && !e.at) continue
    if (et && en[et]?.extract) e.en = [en[et].title, shorten(en[et].extract)]
    // Only photos with a stated free licence; the licence and author are shown with the photo.
    if (f?.thumburl && /^(cc|public domain|pd|gfdl|no restrictions|copyrighted free use)/i.test(m.LicenseShortName?.value || '') && !/\.svg$/i.test(p.pageimage)) e.img = { u: f.thumburl.split('?')[0], w: f.thumbwidth, h: f.thumbheight, p: f.descriptionurl, a: author(m.Artist?.value), l: plain(m.LicenseShortName.value), lu: m.LicenseUrl?.value || '' }
    out.push(e)
  }
  const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : { places: [] }
  if (out.length < old.places.length * .8) throw Error(`Only ${out.length} articles, ${old.places.length} before. Keeping the old file.`)
  if (JSON.stringify(out) !== JSON.stringify(old.places)) writeFileSync(FILE, JSON.stringify({ updated: new Date().toISOString().slice(0, 10), places: out }))
  console.log(`${out.length} places, ${out.filter(o => o.img).length} with a photo, ${out.filter(o => o.en).length} in English, ${calls} requests`)
}
