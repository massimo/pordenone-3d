import test from 'node:test'
import assert from 'node:assert/strict'
import { parseWhen, splitDates, parsePage, parseList, category } from '../scripts/update-events.mjs'
test('written Italian dates', () => {
  const w = s => { const r = parseWhen(s); return r && [r.start, r.end, r.approx || 0].join(' ') }
  assert.equal(w('Venerdì 22 gennaio 2027'), '2027-01-22 2027-01-22 0'); assert.equal(w('6 – 14 marzo 2027 (da confermare)'), '2027-03-06 2027-03-14 0')
  assert.equal(w('Luglio – settembre 2027 · periodo indicativo'), '2027-07-01 2027-09-30 1'); assert.equal(w('Dal 30 ottobre 2027 a gennaio 2028 (anche a Portogruaro)'), '2027-10-30 2028-01-31 1')
  assert.equal(w('10 novembre – 19 dicembre 2026'), '2026-11-10 2026-12-19 0'); assert.equal(w('Autunno 2027'), '2027-09-23 2027-12-20 1'); assert.equal(w('Da ottobre 2027, prosegue nel 2028'), '2027-10-01 2027-12-31 1'); assert.equal(w('date da annunciare'), null)
  assert.deepEqual(splitDates('12 e 14 marzo 2027'), ['2027-03-12', '2027-03-14']); assert.equal(splitDates('12 marzo 2027'), null)
})
test('page and list parsing', () => {
  const p = parsePage('<h1>A &amp; B</h1><dl><dt>Quando</dt><dd>14/01/2027</dd><dt>Dove</dt><dd>Auditorium Concordia, Pordenone</dd></dl><script type="application/ld+json">{"@type":"Event","name":"A & B","startDate":"2027-01-14"}</script>')
  assert.equal(p.title, 'A & B'); assert.equal(p.end, '2027-01-14'); assert.equal(p.place, 'Auditorium Concordia, Pordenone')
  assert.deepEqual(parseList('<a href="/it/eventi/x-1">a</a><a href="/it/eventi/x-1">b</a><a href="/it/eventi">c</a>'), ['x-1']); assert.equal(category('Musica', 'x', 'y'), 'music')
})
