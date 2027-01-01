import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { activity, carCount, figures, gatherings, dayInfo, reason } from '../lib/traffic.js'
const n = (d, h) => Object.values(figures(activity(d, h * 60))).reduce((a, b) => a + b, 0), c = (d, h) => carCount(activity(d, h * 60))
const MON = '2027-01-11', WED = '2027-01-13', THU = '2027-01-14', FRI = '2027-01-15', SAT = '2027-01-16', SUN = '2027-01-17'

test('the day has the expected shape', () => {
  assert.ok(c(THU, 7.8) > c(THU, 10.5) && c(THU, 17.6) > c(THU, 21) && c(THU, 3) < c(THU, 7.8) * .08)
  assert.ok(n(THU, 3) < 15 && n(SAT, 17.8) > n(THU, 15) && n(SAT, 17.8) > n(SUN, 17.8)); assert.ok(c(SUN, 7.8) < c(THU, 7.8) / 4)
  assert.ok(n(FRI, 21.5) > n(THU, 21.5)); assert.ok(n(SAT, .5) > n(THU, .5) * 3)
  assert.ok(figures(activity(MON, 600)).shop < figures(activity(THU, 600)).shop)
})
test('school days, breaks and public holidays', () => {
  assert.ok(activity(THU, 470).people.school > .9); assert.equal(activity('2027-01-04', 470).people.school, 0); assert.equal(activity(SUN, 470).people.school, 0)
  assert.ok(dayInfo('2027-01-04').schoolBreak); assert.equal(dayInfo('2027-01-06').kind, 'h'); assert.ok(c('2027-01-04', 7.8) < c(THU, 7.8))
})
test('markets and events gather people at the right time', () => {
  const ev = [{ v: ['Teatro', 12.66105, 45.95745], cat: 'stage', start: THU, end: THU, title: 'A' }, { v: ['Museo', 12.66, 45.95], cat: 'art', start: '2026-10-01', end: '2027-03-01', title: 'B' }, { v: ['X', 12.6, 45.9], cat: 'music', approx: true, start: THU, end: THU, title: 'C' }]
  assert.ok(gatherings(THU, 20.3 * 60, ev).some(p => p.name === 'A' && p.people > 40)); assert.ok(!gatherings(THU, 15 * 60, ev).some(p => p.name === 'A')); assert.ok(!gatherings(THU, 1220, ev).some(p => p.name === 'C'))
  const two = gatherings(THU, 1220, [ev[0], { ...ev[0], title: 'D' }]); assert.ok(two.length === 1 && two[0].people <= 70); assert.equal(gatherings(THU, 1220, [{ ...ev[0], v: ['Far', 12.5, 45.95] }]).length, 0)
  assert.ok(gatherings(WED, 600, []).length && gatherings(SAT, 600, []).length && !gatherings(THU, 600, []).length && !gatherings('2027-01-06', 600, []).length)
  assert.equal(reason(activity(THU, 1220), 1220, gatherings(THU, 1220, ev))[1], 'A'); assert.equal(reason(activity(THU, 470), 470)[0], 'schoolIn')
})
test('never negative, never wild, at any hour of two weeks', () => {
  for (let k = 1; k < 15; k++) for (let m = 0; m < 1440; m += 10) { const d = `2027-01-${String(k).padStart(2, '0')}`, x = n(d, m / 60), y = c(d, m / 60); assert.ok(x >= 0 && x < 560 && y >= 0 && y < 270, `${d} ${m} ${x} ${y}`) }
})
test('the street network is sound', () => {
  const d = JSON.parse(readFileSync(new URL('../public/data/traffic.json', import.meta.url)))
  for (const [a, b, , one, v, car, foot, g, w] of d.edges) { assert.ok(a < d.nodes.length && b < d.nodes.length && Math.abs(one) <= 1 && v > 5 && v < 91 && car + foot > 0 && g.length % 3 === 0 && g.length >= 6 && w.length === d.purposes.length); assert.ok(Math.hypot(g[0] - d.nodes[a][0], g[1] - d.nodes[a][1]) < 12) }
})
