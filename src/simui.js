// The simulated traffic's controls: clock, day picker, play button, and how hard it may work the phone.
import { Sim, trafficLayer } from './traffic.js'
import { activity, carCount, gatherings, reason, level, dayInfo } from '../lib/traffic.js'
import { $, esc, rome, addDays, dayDiff, fmtDay, hhmm, dist } from './util.js'
import { icon } from './icons.js'
import { t } from './i18n.js'
const PACE = [[30, 1], [24, .65], [15, .4]] // frames a second and share of figures, from full to light
const DAYS = 14, HOUR = 3.2 // days to pick from, and seconds an hour takes when playing

export function simulation({ map, mode, hq, transit, events, go, changed }) {
  const T = { on: false, play: false, live: true, date: '', min: 0, info: false, level: +(sessionStorage.traffic ?? 0) }, el = $('#sim')
  const state = { get mode() { return mode() }, running: false, lamp: 0 }; let sim, wait, looked = 0, set = -1e3, act, near = [], timer, at = 0, gaps = [], lastR = 0
  const dark = () => { // headlights from a little before sunset to a little after sunrise
    const n = dayDiff(T.date, T.date.slice(0, 4) + '-01-01') + 1, d = -.4093 * Math.cos(2 * Math.PI * (n + 10) / 365), h = Math.acos(-Math.tan(.8021) * Math.tan(d)) * 720 / Math.PI / 2 * 2, summer = n > 86 && n < 303 ? 60 : 0, noon = 729 + summer
    const q = Math.max(noon - h + 20 - T.min, T.min - (noon + h - 20)); return Math.max(0, Math.min(1, q / 20 + .5))
  }
  function stops() { // people waiting at the stops, from the timetable
    const tr = transit(); if (!tr) return []; const day = dayDiff(T.date, tr.from), out = []
    for (const s of tr.stops) { if (!s.inside || dist(s.lon, s.lat, 12.6601, 45.9564) > 1700) continue; let n = 0; for (const [m, x] of tr.dep[s.i]) if (m > T.min - 3 && m < T.min + 9 && x.days.has(day)) n++; if (n) out.push({ lon: s.lon, lat: s.lat, r: 16, people: Math.min(3, n * .7), why: 'bus' }) }
    return out
  }
  function moment(force) {
    if (!force && Math.abs(T.min - set) < (T.play ? 6 : 1)) return; set = T.min
    act = activity(T.date, T.min); near = gatherings(T.date, T.min, events()); state.lamp = dark(); if (sim) { sim.turn = T.play ? .3 : 1; look(); sim.set(act, [...near, ...stops()]) }
    text()
  }
  let seen = ''
  function look() { // where the figures have to be: around the view's centre, a little ahead of it
    const z = map.getZoom(), c = map.getCenter(), r = Math.round(Math.max(380, Math.min(1400, 420 * 2 ** (16.6 - z)))), b = map.getBearing() * Math.PI / 180, f = map.getPitch() / 60 * r * .35
    const v = { x: (c.lng - sim.at[0]) * sim.k + Math.sin(b) * f, y: (c.lat - sim.at[1]) * 111320 + Math.cos(b) * f, r }, key = [v.x / 90, v.y / 90, r / 120].map(Math.round).join(); if (key === seen) return; seen = key; sim.focus(v)
  }
  const ok = () => map.getZoom() >= 14.3 && dist(map.getCenter().lng, map.getCenter().lat, 12.6601, 45.9564) < 2400
  function pump() {
    clearTimeout(timer); if (!T.on) return; const n = performance.now(), dt = Math.min(.3, (n - at) / 1000); at = n
    if (!document.hidden) {
      if (T.play) { T.min += dt * 60 / HOUR; if (T.min >= 1440) { T.min -= 1440; T.date = dayDiff(addDays(T.date, 1), rome().date) < DAYS ? addDays(T.date, 1) : rome().date; set = -1e3; days() } moment() } else if (T.live) { const r = rome(); if (r.date !== T.date) { T.date = r.date; days() } T.min = r.min; moment() }
      const run = !!sim && ok(); if (run !== state.running) { state.running = run; lastR = 0; text(); map.triggerRepaint() } if (run) { if (n - looked > 250) { looked = n; look() } if (!map.isMoving()) map.triggerRepaint() }
    }
    timer = setTimeout(pump, 1000 / PACE[T.level][0])
  }
  function lighter() { if (hq || T.level >= PACE.length - 1) return false; T.level++; sessionStorage.traffic = T.level; sim.share = PACE[T.level][1]; gaps = []; return true }
  map.on('render', () => {
    if (!state.running || hq || map.isMoving()) { lastR = 0; return } const n = performance.now(); if (lastR && n - lastR < 1000) gaps.push(n - lastR); lastR = n
    if (gaps.length >= 50) { const m = gaps.sort((a, b) => a - b)[25]; gaps = []; if (m > 1.7 * 1000 / PACE[T.level][0]) lighter() }
  })
  function add() { if (T.on && sim && map.getLayer('l-road') && !map.getLayer('traffic')) map.addLayer(trafficLayer(sim, state), 'l-road') }
  const load = () => wait ||= fetch('/data/traffic.json').then(r => { if (!r.ok) throw Error(r.status); return r.json() }).then(d => { sim = new Sim(d); sim.share = PACE[T.level][1]; moment(true); look(); sim.fill(); add() }).catch(e => { wait = null; console.warn('traffic', e.message); off(); go('simErr') })

  // ---- controls
  const word = x => t(['lvl0', 'lvl1', 'lvl2', 'lvl3'][level(x)])
  function text() {
    if (!T.on || !act) return
    const [k, name] = reason(act, T.min, near), people = Object.values(act.people), n = sim ? sim.total[1] : 0
    $('#sim-when').textContent = `${fmtDay(T.date, { weekday: 'short', day: 'numeric', month: 'short' })}, ${hhmm(T.min)}`
    $('#sim-say').innerHTML = !ok() ? `<button data-sim="near">${t('simNear')}</button>` : `<b>${esc(name || t('why_' + k))}</b><span>${t('cars')}: ${word(carCount(act) / 235)}</span><span>${t('people')}: ${word(n / 470)}</span>`
    const r = $('#sim-t'); if (document.activeElement !== r || T.play || T.live) r.value = Math.round(T.min); r.style.setProperty('--at', `${T.min / 14.4}%`); r.setAttribute('aria-valuetext', hhmm(T.min))
    $('[data-sim=now]').setAttribute('aria-pressed', T.live)
  }
  function days() {
    const d0 = rome().date; $('#sim-days').innerHTML = Array.from({ length: DAYS }, (_, i) => { const d = addDays(d0, i), q = dayInfo(d); return `<button data-simday="${d}" aria-pressed="${d === T.date}" class="${q.kind === 'h' ? 'hol' : ''}"><small>${esc(i ? fmtDay(d, { weekday: 'short' }).replace('.', '') : t('today'))}</small>${+d.slice(8)}</button>` }).join('')
  }
  function draw() {
    el.hidden = !T.on; document.documentElement.classList.toggle('simon', T.on); $('#f-sim').setAttribute('aria-pressed', T.on); if (!T.on) return
    el.innerHTML = `<div class="sh"><span class="tag">${icon('car')}${t('simulated')}</span><b id="sim-when"></b><button data-sim="info" aria-expanded="${T.info}" aria-label="${t('simHow')}" title="${t('simHow')}">${icon('info')}</button><button data-sim="off" aria-label="${t('simOff')}" title="${t('simOff')}">${icon('x')}</button></div>
    <p class="si small" ${T.info ? '' : 'hidden'}>${t('simInfo')}</p>
    <div class="sr"><button data-sim="play" class="pl" aria-label="${t(T.play ? 'pause' : 'play')}" title="${t(T.play ? 'pause' : 'play')}">${icon(T.play ? 'pause' : 'play')}</button><div><input type="range" id="sim-t" min="0" max="1435" step="5" aria-label="${t('simTime')}"><div class="tk" aria-hidden="true"><i>0</i><i>6</i><i>12</i><i>18</i><i>24</i></div></div><button data-sim="now" class="nw">${t('simNow')}</button></div>
    <div id="sim-days" role="group" aria-label="${t('simDay')}"></div><div id="sim-say"></div>`
    days(); text()
    const q = $('#sim-days [aria-pressed=true]'); if (q) $('#sim-days').scrollLeft = q.offsetLeft - $('#sim-days').offsetLeft - 120
  }
  function start() { T.on = true; T.live = true; T.play = false; const r = rome(); T.date = r.date; T.min = r.min; if (!ok() || map.getZoom() < 16.2) go('centre'); draw(); moment(true); load(); add(); at = performance.now(); pump(); changed() }
  function off() { T.on = T.play = state.running = false; clearTimeout(timer); if (map.getLayer('traffic')) map.removeLayer('traffic'); draw(); changed() }
  const jump = () => { moment(true); text(); changed() }
  el.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const k = b.dataset.sim
    if (b.dataset.simday) { T.date = b.dataset.simday; if (T.live && T.date !== rome().date) T.live = false; days(); return jump() }
    if (k === 'off') off(); else if (k === 'near') go('centre'); else if (k === 'info') { T.info = !T.info; draw() }
    else if (k === 'play') { T.play = !T.play; T.live = false; draw(); jump() } else if (k === 'now') { T.live = true; T.play = false; const r = rome(); T.date = r.date; T.min = r.min; draw(); jump() }
  })
  el.addEventListener('input', e => { if (e.target.id !== 'sim-t') return; if (T.play) { T.play = false; const b = $('[data-sim=play]'); b.innerHTML = icon('play'); b.setAttribute('aria-label', t('play')) } T.live = false; T.min = +e.target.value; jump() })
  new ResizeObserver(() => document.documentElement.style.setProperty('--sim', T.on ? `${el.offsetHeight + 10}px` : '0px')).observe(el)
  map.on('moveend', text)
  return { toggle: () => T.on ? off() : start(), draw, add, lighter: () => state.running && lighter(), /** True when the clock shows another time than now, so live buses would not belong. */ get away() { const r = rome(); return T.on && (T.play || T.date !== r.date || Math.abs(T.min - r.min) > 10) }, get now() { return { ...T, n: sim?.agents.map(a => a.length), want: sim?.want, running: state.running } } }
}
