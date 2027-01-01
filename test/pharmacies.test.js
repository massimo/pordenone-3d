import test from 'node:test'
import assert from 'node:assert/strict'
import { nice, shortName, build } from '../scripts/update-pharmacies.mjs'
import { shorten } from '../scripts/update-wikipedia.mjs'
test('pharmacy names and addresses', () => {
  assert.equal(nice('VIA XXVII FEBBRAIO 1511, 1'), 'Via XXVII Febbraio 1511, 1'); assert.equal(nice("VIALE DELLA LIBERTA', 41"), 'Viale della Libertà, 41'); assert.equal(nice('VIA PIAVE, 93/A - FRAZ. TORRE'), 'Via Piave, 93/A, Torre')
  for (const [a, b] of [["FARMACIA RIMONDI SOCIETA' A RESPONSABILITA' LIMITATA", 'Farmacia Rimondi'], ['FARMACIA KOSSLER DR. CARLO', 'Farmacia Kossler'], ['FARMACIA COMUNALE DI AZZANO DECIMO S.R.L.', 'Farmacia Comunale di Azzano Decimo'], ["FARMACIA ALL'IGEA S.A.S. DEL DR. RENZO TOFFOLO & C.", "Farmacia all'Igea"]]) assert.equal(shortName(a), b)
  const d = build({ duty: [['PORDENONE', 'FARMACIA X', 'VIA ROMA, 2', ['0434-1'], '2027-01-01', '2027-01-02', 1], ['ARBA', 'FARMACIA Y', 'VIA ROMA, 2', [], '2027-01-01', '2027-01-08', 0]], extra: [['PORDENONE', 'FARMACIA X', 'VIA ROMA, 2', '2027-01-06', ['08:30–12:30']], ['PORDENONE', 'FARMACIA X', 'VIA ROMA, 2', '2027-01-06', ['08:30–12:30']]] }, { comuni: ['Pordenone'], places: [], streets: [['Via Roma', 0, 1266000, 4595600, '2:5:5']] }, [], '2027-01-01').data
  assert.deepEqual(d.list[0].at, [12.66005, 45.95605]); assert.equal(d.list[1].at, null); assert.equal(d.to, '2027-01-08'); assert.equal(d.extra.length, 1); assert.deepEqual(d.duty[1], [1, '2027-01-01', '2027-01-08', 0])
})
test('summaries end at a sentence', () => assert.equal(shorten(`${'Il duomo è una chiesa di Pordenone. '.repeat(6)}La torre è alta`, 190).at(-1), '.'))
