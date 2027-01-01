import test from 'node:test'
import assert from 'node:assert/strict'
import { Addresses } from '../src/address.js'
import { build } from '../scripts/update-addresses.mjs'
const A = new Addresses({ updated: '2027-01-01', comuni: ['Pordenone', 'Cordenons'], places: [['Nogaredo', 1, 1270000, 4598000]],
  streets: [['Via Giuseppe Mazzini', 0, 1266000, 4595600, '1:0:0 12:10:20 12/A:12:20'], ['Via Mazzini', 1, 1270000, 4598500, '12:5:5'], ['Via 4 Novembre', 0, 1266500, 4595700, '4:1:1 7:2:2'], ['Piazza Venti Settembre', 0, 1266100, 4595800, '3:0:0'], ['Corso Vittorio Emanuele Secondo', 0, 1266100, 4595500, '2:0:0 10:1:1'], ['Via Rorai Grande', 0, 1264000, 4596000, ''], ['Viale della Libertà', 0, 1265000, 4596000, ''], ["Via dell'Autiere", 0, 1265100, 4596100, '3:0:0']] })
const top = q => { const r = A.find(q)[0]; return r && [r.n, r.num || '', r.town, r.missing || ''].join('|') }
test('finds streets, numbers and towns as people type them', () => {
  assert.equal(top('via mazzini 12'), 'Via Mazzini|12|Cordenons|'); assert.equal(top('via mazzini 12, pordenone'), 'Via Giuseppe Mazzini|12|Pordenone|')
  for (const q of ['Via G. Mazzini 12/a, 33170 Pordenone PN', 'mazzini 12a pordenone', 'v. mazzini, 12 A pordenone']) assert.match(top(q) || '', /^Via Giuseppe Mazzini\|12\/A/, q)
  assert.equal(top('via 4 novembre 7'), 'Via 4 Novembre|7|Pordenone|'); assert.equal(top('v.le liberta'), 'Viale della Libertà||Pordenone|'); assert.equal(top('via dell’autiere 3'), "Via dell'Autiere|3|Pordenone|")
  assert.equal(top('viale liberta 9'), 'Viale della Libertà||Pordenone|9'); assert.equal(top('nogaredo'), 'Nogaredo||Cordenons|'); assert.equal(top('via xyz'), undefined); assert.equal(top('v'), undefined)
  for (const q of ['piazza xx settembre 3', 'p.zza 20 settembre 3', 'piazza venti settembre 3']) assert.equal(top(q), 'Piazza Venti Settembre|3|Pordenone|')
  assert.equal(top('corso vittorio emanuele ii 10'), 'Corso Vittorio Emanuele Secondo|10|Pordenone|'); assert.equal(top('corso vittorio emanuele 2'), 'Corso Vittorio Emanuele Secondo|2|Pordenone|'); assert.equal(top('via roraigrande'), 'Via Rorai Grande||Pordenone|')
  const r = A.find('mazzini 12 pordenone')[0]; assert.deepEqual([r.lon, r.lat], [12.6601, 45.9562])
})
test('builds the file from raw OpenStreetMap answers', () => {
  const way = (...p) => ({ type: 'way', geometry: p.map(([lon, lat]) => ({ lon, lat })) })
  const areas = { elements: [{ tags: { name: 'X' }, members: [way([12.5, 45.9], [12.6, 45.9], [12.6, 46]), way([12.5, 45.9], [12.5, 46], [12.6, 46])] }] }
  const n = (lon, h, s) => ({ lon, lat: 45.95, tags: { 'addr:housenumber': h, ...(s && { 'addr:street': s }) } })
  const { data, stats } = build({ areas, numbers: { elements: [n(12.55, '2', 'Via Roma'), n(12.551, '1 a', 'via  Roma'), n(12.7, '9', 'Via Roma'), n(12.55, '5')] }, streets: { elements: [{ tags: { name: 'Via Roma' }, ...way([12.55, 45.95], [12.552, 45.95]) }] }, places: { elements: [{ lon: 12.51, lat: 45.91, tags: { name: 'Borgo' } }] } }, ['X'])
  assert.deepEqual(data.streets, [['Via Roma', 0, 1255000, 4595000, '1A:100:0 2:0:0']]); assert.equal(data.places.length, 1); assert.equal(stats[0].noStreet, 1)
})
