import test from 'node:test'
import assert from 'node:assert/strict'
import { parseHours as P, hoursOn, status, holiday, sameName, matchHours } from '../lib/hours.js'
const on = (s, d) => hoursOn(P(s), d).times, MON = '2027-01-11', WED = '2027-01-13', SAT = '2027-01-16', SUN = '2027-01-17'
const SHOP = 'Mo-Fr 09:00-12:30,15:30-19:30; Sa 09:00-13:00; PH off'

test('days, breaks and overrides', () => {
  assert.deepEqual(on(SHOP, MON), [[540, 750, false], [930, 1170, false]]); assert.deepEqual(on(SHOP, SUN), [])
  assert.deepEqual(on('08:00-20:00; We off', WED), []); assert.equal(on('08:00-20:00; We off', MON).length, 1)
  assert.equal(on('Fr-Mo 10:00-12:00', SUN).length, 1); assert.equal(on('Fr-Mo 10:00-12:00', WED).length, 0)
  assert.equal(on('Mo 08:00-12:00, Mo 14:00-18:00', MON).length, 2); assert.equal(on('Mo-Sa 9:00-13:00, 15:00-19:00', SAT).length, 2)
})
test('months', () => {
  const s = 'Mar 01-Sep 30 06:30-21:00; Oct 01-Feb 28 07:00-18:00'; assert.equal(on(s, '2027-05-05')[0][0], 390); assert.equal(on(s, MON)[0][0], 420)
  assert.equal(on('Nov-Mar 07:00-16:30; Apr-Oct 07:00-20:00', '2027-03-31')[0][1], 990)
})
test('open now, breaks, past midnight, and the next opening', () => {
  assert.deepEqual(status(P(SHOP), MON, 600), { open: true, until: 750 }); assert.deepEqual(status(P(SHOP), MON, 800), { open: false, next: [0, 930] })
  assert.deepEqual(status(P(SHOP), SAT, 800), { open: false, next: [2, 540] })
  assert.deepEqual(status(P('Fr,Sa 19:00-02:00'), SUN, 60), { open: true, until: 120 }); assert.equal(status(P('Fr,Sa 19:00-02:00'), SUN, 130).open, false)
  assert.equal(status(P('24/7'), '2027-01-01', 5).all, true)
})
test('public holidays', () => {
  assert.ok(holiday('2027-03-29') && holiday('2027-01-01') && !holiday('2027-01-04'))
  assert.equal(status(P(SHOP), '2027-01-01', 600).open, false); assert.equal(status(P('Mo-Fr 09:00-18:00'), '2027-01-01', 600), null)
  assert.equal(on('Mo-Fr 09:00-18:00; PH,Su 10:00-12:00', '2027-01-06')[0][0], 600)
})
test('what it cannot read is left alone', () => { for (const s of ['unknown', '24/7 closed', 'Mo-Fr 20:00-08:00, PH -1 day 10:00-08:00', 'sunrise-sunset', '']) assert.equal(P(s), null) })
test('names and kinds are matched with care', () => {
  assert.ok(sameName('Ristorante Alla Catina', 'Alla Catina') > .9); assert.equal(sameName('Farmacia Comunale', 'Farmacia Cristofoli'), 0)
  const at = { lon: 12.66, lat: 45.95, town: 'Pordenone' }, row = (n, k) => [n, k, 12.66, 45.95, '24/7', 'n1', '', '', '', '']
  assert.equal(matchHours([{ n: 'Pasticceria Don Bosco', k: 'food', ...at }], [row('Istituto Don Bosco', 'amenity=school')]).hours.size, 0)
  assert.equal(matchHours([{ n: 'Al Canton', k: 'food', ...at }], [row('Bar Al Canton', 'amenity=bar')]).hours.size, 1)
  assert.equal(matchHours([{ n: 'Al Canton', k: 'food', ...at }], [row('OVS', 'shop=clothes')]).extra.length, 1)
})
