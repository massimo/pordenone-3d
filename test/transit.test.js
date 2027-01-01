import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { Transit } from '../src/transit.js'
import { parsePoints, validCoord } from '../src/points.js'
import { trimVehicles } from '../api/vehicles.js'
import { matchVenue } from '../lib/venues.js'
const j = f => JSON.parse(fs.readFileSync(new URL(`../public/data/${f}.json`, import.meta.url)))
const T = new Transit(j('stops'), j('timetable'), j('shapes')), noon = { date: '2027-01-11', min: 750 }
test('buses run on a school day and sit near their next stop route', () => {
  const l = T.scheduled(noon); assert.ok(l.length > 20, `${l.length} buses`)
  for (const b of l) assert.ok(b.lon > 12 && b.lon < 13.6 && b.lat > 45.5 && b.lat < 46.5 && b.bearing >= 0, b.id)
})
test('stops project onto their trip shape in order and close by', () => {
  let bad = 0, n = 0
  for (const tr of T.trips.filter((_, i) => i % 25 === 0)) { const a = T.along(tr); if (!T.shape(tr.sh).c.length) continue
    a.forEach((m, i) => { n++; if (i && m < a[i - 1] - 1) bad++; const p = T.at(tr.sh, m), s = T.stops[tr.st[i]]; if (Math.hypot((p.lon - s.lon) * 77400, (p.lat - s.lat) * 111320) > 150) bad++ }) }
  assert.ok(bad / n < .02, `${bad}/${n}`)
})
test('departures are sorted, in the future and roll over midnight', () => {
  const i = T.dep.findIndex(l => l.length > 60), d = T.departures(i, 12, noon); assert.ok(d.length); assert.ok(d.every((x, k) => x.in >= -1 && (!k || x.in >= d[k - 1].in)))
  const late = T.departures(i, 5, { date: '2027-01-11', min: 1435 }); assert.ok(late.length && late.at(-1).ahead === 1)
})
test('a day without service points to the next departure', () => {
  const now = { date: '2027-01-01', min: 640 }; assert.equal(T.scheduled(now).length, 0); assert.ok(!T.runsOn('2027-01-01') && T.runsOn('2027-01-02'))
  const d = T.nextDeparture(now); assert.equal(d.ahead, 1); assert.ok(d.at >= 240 && d.at < 360, `${d.at}`); assert.ok(d.stop.inside)
  const i = T.dep.findIndex(l => l.length > 60), l = T.departures(i, 12, now); assert.ok(l.length === 12 && l.every((x, k) => x.ahead >= 1 && (!k || x.in >= l[k - 1].in)))
  assert.equal(T.nextDeparture(noon).ahead, 0); assert.equal(T.nextDeparture({ date: '2027-04-01', min: 10 }), null)
})
test('no service after the timetable ends', () => assert.equal(T.scheduled({ date: '2027-04-01', min: 750 }).length, 0))
test('points: csv, semicolon csv with decimal commas, geojson, junk', () => {
  assert.deepEqual(parsePoints('name,lat,lon\n"Bar, Uno",45.95,12.66'), [{ lat: 45.95, lon: 12.66, name: 'Bar, Uno' }])
  assert.deepEqual(parsePoints('Nome;Latitudine;Longitudine\nA;45,95;12,66'), [{ lat: 45.95, lon: 12.66, name: 'A' }])
  assert.equal(parsePoints('45.9,12.6,X\n45.8,12.7,Y').length, 2)
  assert.equal(parsePoints('{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"name":"G"},"geometry":{"type":"Point","coordinates":[12.6,45.9]}}]}')[0].lat, 45.9)
  assert.equal(parsePoints('hello\nworld').length, 0); assert.ok(!validCoord(95, 12))
})
test('live feed is cut to the area and joined with delays', () => {
  const f = { header: { timestamp: '9' }, entity: [{ id: 'a', vehicle: { trip: { trip_id: 'TPLFVG#1:P13R-00-1', route_id: 'TPLFVG#1:P13R' }, position: { latitude: 45.95, longitude: 12.66 }, current_stop_sequence: 3 } }, { id: 'b', vehicle: { position: { latitude: 45.64, longitude: 13.8 } } }] }
  const u = { entity: [{ trip_update: { trip: { trip_id: 'TPLFVG#1:P13R-00-1' }, stop_time_update: [{ stop_sequence: 2, arrival: { delay: 5 } }, { stop_sequence: 4, arrival: { delay: 120 } }] } }] }
  const r = trimVehicles(f, u); assert.equal(r.vehicles.length, 1); assert.equal(r.vehicles[0].trip, 'P13R-00-1'); assert.equal(r.vehicles[0].delay, 120)
})
test('venues', () => { assert.equal(matchVenue('Teatro Comunale Giuseppe Verdi, Pordenone'), 'verdi'); assert.equal(matchVenue('Sala parrocchiale'), '') })
