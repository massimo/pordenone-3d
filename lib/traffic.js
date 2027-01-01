// How busy central Pordenone is likely to be, by date and hour. Estimates, not counts: the curves below are assumptions
// about Italian town life, and the real inputs are the calendar, the events list, the bus timetable and where places are.
import { holiday } from './hours.js'
const plus = (d, n) => new Date(Date.parse(d + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10)
const at = (c, h) => { if (h <= c[0][0]) return c[0][1]; for (let i = 1; i < c.length; i++) if (h <= c[i][0]) { const [a, x] = c[i - 1], [b, y] = c[i]; return x + (y - x) * (h - a) / (b - a) } return c.at(-1)[1] }
const hump = (...p) => p.flatMap(([a, b, c, d, v]) => [[a, 0], [b, v], [c, v], [d, 0]])

/** People out per purpose, 0 to 1. w = working day, s = Saturday, h = Sunday or public holiday. Hours run from 0 to 24. */
const PEOPLE = {
  shop: { w: [[8.5, 0], [10, .42], [12, .5], [12.8, .2], [15, .2], [16, .5], [17.75, .8], [19.2, .5], [20, .05], [21, 0]], s: [[8.5, 0], [10, .7], [11.5, .9], [13, .3], [15, .4], [16.5, .95], [18, 1], [19.5, .5], [20.5, 0]], h: [[9.5, 0], [11, .22], [12.5, .15], [15, .2], [17, .42], [19, .25], [20, 0]] },
  food: { w: hump([11.8, 12.6, 13.6, 14.8, .5], [18.8, 20, 21.5, 23.2, .4]), s: hump([11.8, 12.6, 13.8, 15, .6], [18.8, 20, 22, 24, 1]), h: hump([11.8, 12.6, 14, 15.3, .8], [18.8, 19.8, 21.3, 23, .5]) },
  drink: { w: [[0, .05], [1, 0], [6, 0], [8, .42], [10, .4], [11.5, .2], [13, .3], [15, .15], [17, .25], [18.6, .65], [20, .45], [22, .3], [24, .08]], s: [[0, .5], [1.5, .1], [3, 0], [7, .1], [10, .5], [12, .5], [15, .25], [17, .5], [18.8, 1], [20.5, .7], [22.5, .8], [24, .5]], h: [[0, .5], [1.5, .1], [3, 0], [7.5, .1], [10.5, .55], [12, .5], [15, .25], [18.5, .55], [21, .25], [23, .05]] },
  work: { w: [[6.5, 0], [7.9, .85], [8.7, .75], [9.5, .3], [12, .35], [12.7, .75], [14, .6], [15, .3], [17, .5], [17.8, .85], [18.8, .4], [20, .05], [21, 0]], s: [[7.5, 0], [9, .22], [12.5, .2], [14, .03]], h: [[0, .01]] },
  school: { w: [...hump([7.2, 7.75, 7.95, 8.35, 1], [12.6, 13, 13.4, 14, .8], [15.7, 16, 16.3, 16.9, .45])], s: hump([7.2, 7.75, 7.95, 8.35, .25], [12.6, 13, 13.3, 13.9, .25]), h: [[0, 0]] },
  culture: { w: hump([9, 10.5, 18, 19.5, .5]), s: hump([9.5, 10.5, 18, 19.5, .9]), h: hump([8.5, 10, 18, 19.3, 1]) },
  park: { w: [[6, 0], [7.5, .15], [10, .3], [13, .2], [16, .6], [18, .4], [20, .1], [22, 0]], s: [[7, 0], [10, .6], [12.5, .4], [15.5, .85], [17.5, .6], [20, .1], [22, 0]], h: [[7, 0], [10, .7], [12.5, .4], [15.5, 1], [17.5, .7], [20, .1], [22, 0]] },
  station: { w: [[4.5, 0], [6, .4], [7.4, 1], [8.3, .7], [10, .3], [13, .6], [15, .35], [17.5, .9], [19, .6], [21, .2], [23.5, .05]], s: [[5, 0], [8, .4], [11, .45], [17, .5], [20, .35], [23.5, .1]], h: [[6, 0], [10, .3], [17, .5], [20.5, .5], [23, .05]] },
  home: { w: [[5, .02], [7.5, .7], [9, .4], [12.5, .5], [15, .35], [18.3, .8], [20, .45], [22, .2], [24, .05]], s: [[6, .02], [9.5, .6], [12, .6], [16, .6], [19, .7], [22, .35], [24, .15]], h: [[6.5, .02], [10, .6], [12, .5], [16, .6], [19, .5], [22, .2], [24, .05]] },
}
/** How many figures each purpose puts in the centre at 1. Together they set the mix, not a head count. */
const FIGURES = { shop: 240, food: 130, drink: 120, work: 130, school: 170, culture: 30, park: 55, station: 45, home: 60 }
const CARS = { // through = everyone driving; school, shop and home add cars near those places
  w: [[0, .07], [3, .02], [5, .06], [6.5, .4], [7.7, 1], [8.4, .95], [9.5, .6], [11.5, .58], [12.4, .78], [13.3, .8], [14.3, .6], [16, .74], [17.6, 1], [18.5, .9], [19.5, .58], [21, .3], [24, .08]],
  s: [[0, .2], [3, .05], [6, .07], [8.5, .4], [10.5, .72], [12, .74], [13.5, .5], [15, .5], [17, .72], [18.8, .7], [20, .48], [22, .34], [24, .24]],
  h: [[0, .24], [3, .06], [7, .07], [10, .36], [11.8, .5], [13.5, .3], [15.5, .42], [18, .56], [20, .36], [22, .2], [24, .07]],
}
// Region's 2026-27 school calendar (lessons 14 Sep 2026 to 9 Jun 2027). Other years fall back to summer and Christmas only.
const BREAKS = [['2026-12-07', '2026-12-08'], ['2026-12-23', '2027-01-06'], ['2027-02-08', '2027-02-10'], ['2027-03-25', '2027-03-30']]
export function dayInfo(d) {
  const wd = (new Date(d + 'T00:00Z').getUTCDay() + 6) % 7, hol = holiday(d), md = d.slice(5)
  const off = BREAKS.some(([a, b]) => d >= a && d <= b) || md > '06-09' && md < '09-14' || md >= '12-23' || md <= '01-06'
  return { wd, hol, kind: hol || wd === 6 ? 'h' : wd === 5 ? 's' : 'w', school: !hol && wd < 6 && !off, schoolBreak: off && !hol && wd < 5, market: !hol && (wd === 2 || wd === 5) }
}
/** Activity at a date and minute. Small hours belong to the evening before, so Friday night runs past midnight. */
export function activity(d, min) {
  const i = dayInfo(d), h = min / 60, before = dayInfo(plus(d, -1)), people = {}
  for (const k in PEOPLE) people[k] = at(PEOPLE[k][i.kind], h)
  const fri = i.wd === 4 && i.kind === 'w' && h > 17; if (fri) { people.food = Math.max(people.food, at(PEOPLE.food.s, h) * .85); people.drink = Math.max(people.drink, at(PEOPLE.drink.s, h) * .85) }
  if (h < 4) people.drink = before.kind === 's' || before.wd === 4 && before.kind === 'w' ? at(PEOPLE.drink.s, h) : at(PEOPLE.drink.w, h)
  if (i.wd === 0 && h < 13.5) people.shop *= .45 // many shops stay shut on Monday morning
  if (!i.school) people.school = 0
  if (d.slice(5) === '01-01' || d.slice(5) === '12-25') for (const k of ['shop', 'food', 'culture']) people[k] *= .5
  let through = at(CARS[i.kind], h); if (!i.school && i.kind === 'w') through *= h < 9 ? .82 : .93
  return { ...i, people, cars: { through, school: people.school, shop: people.shop, home: at(PEOPLE.home[i.kind], h) } }
}
export const figures = a => Object.fromEntries(Object.entries(a.people).map(([k, v]) => [k, v * FIGURES[k]]))
export const carCount = a => a.cars.through * 185 + a.cars.school * 28 + a.cars.shop * 34 + a.cars.home * 18

/** Places that fill up on one date: [{ lon, lat, r, people, why, name }]. The listings give days, not hours, so the hours are typical ones. */
export function gatherings(d, min, events) {
  const h = min / 60, out = [], i = dayInfo(d), venues = new Map()
  if (i.market) { const v = at(hump([7.3, 9, 12, 13.8, 1]), h); if (v) out.push({ lon: 12.6599, lat: 45.9579, r: 75, people: 95 * v, why: 'market' }) }
  for (const e of events) {
    if (e.approx || !e.v?.[1] || Math.hypot((e.v[1] - 12.6601) * 77400, (e.v[2] - 45.9564) * 111320) > 1250 || !(e.dates ? e.dates.includes(d) : d >= e.start && d <= e.end)) continue
    const days = e.dates ? 1 : (Date.parse(e.end) - Date.parse(e.start)) / 864e5 + 1, night = ['stage', 'music', 'film'].includes(e.cat)
    const c = days > 12 ? hump([9.5, 11, 18, 19.5, .1]) : night ? [[19, 0], [20.1, 1], [20.6, .9], [21, .15], [22.3, .15], [22.8, .9], [23.4, 0]] : hump([9.5, 11, 18, 20, ['fair', 'tradition', 'family'].includes(e.cat) ? .55 : .2]), v = at(c, h)
    if (v) (venues.get(e.v[0]) || venues.set(e.v[0], []).get(e.v[0])).push({ lon: e.v[1], lat: e.v[2], r: 55, people: 60 * v, why: days > 12 ? 'show' : 'event', name: e.title })
  }
  for (const l of venues.values()) { l.sort((a, b) => b.people - a.people); out.push({ ...l[0], people: Math.min(70, l.reduce((s, x, k) => s + x.people * (k ? .2 : 1), 0)) }) } // one crowd per venue
  return out.sort((a, b) => b.people - a.people)
}
/** The one line that explains the moment, as a translation key. */
export function reason(a, min, places = []) {
  const h = min / 60, ev = places.find(p => p.why === 'event' && p.people > 20)
  if (ev) return ['event', ev.name]; if (places.some(p => p.why === 'market' && p.people > 25)) return ['market']
  if (a.school && a.people.school > .4) return [h < 10 ? 'schoolIn' : 'schoolOut']
  if (a.hol) return ['hol']; if (a.schoolBreak && h > 6 && h < 17) return ['break']
  if (h < 5) return [a.people.drink > .2 ? 'late' : 'asleep']
  if (a.kind === 'w' && h > 6.5 && h < 9.2) return ['toWork']; if (h > 12 && h < 14.3) return ['lunch']
  if (a.wd === 0 && h > 9 && h < 13) return ['monday']
  if (a.kind === 'w' && h > 16.8 && h < 18.4) return ['fromWork']; if (h >= 18 && h < 20) return ['aperitivo']; if (h >= 20) return [a.people.food > .25 ? 'dinner' : 'evening']
  return [a.kind === 's' ? 'saturday' : a.kind === 'h' ? 'sunday' : a.people.shop > .35 ? 'shopping' : 'calm']
}
export const LEVELS = [.12, .45, .75] // share of the busiest hour: quiet, light, busy, very busy
export const level = x => LEVELS.filter(l => x >= l).length
