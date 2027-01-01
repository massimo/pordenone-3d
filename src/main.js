import './ui.css'
import 'maplibre-gl/dist/maplibre-gl.css'
import * as ml from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { Protocol } from 'pmtiles'
import { makeStyle } from './mapstyle.js'
import { icon, CATS, EV, images, badge, USER_COLORS } from './icons.js'
import { t, lang, setLang } from './i18n.js'
import { $, esc, safeUrl, norm, dist, rome, addDays, dayDiff, fmtDay, hhmm } from './util.js'
import { Transit } from './transit.js'
import { VENUES } from '../lib/venues.js'
import { parsePoints, validCoord } from './points.js'

ml.setWorkerUrl(workerUrl)
ml.addProtocol('pmtiles', new Protocol().tile)
const wide = () => innerWidth >= 760
const store = (k, d) => { try { return JSON.parse(localStorage[k]) } catch { return d } }
const S = { dark: store('dark', matchMedia('(prefers-color-scheme:dark)').matches), on: new Set(store('on', ['events', 'bus', 'culture'])), tab: 'events', range: 'month', kind: '', view: null, follow: null, line: null, mine: store('mine', []) }
const applyTheme = () => { document.documentElement.dataset.theme = S.dark ? 'dark' : 'light' }
applyTheme(); setLang(lang)
const HOME = { center: [12.6606, 45.9556], zoom: 15.6, pitch: 60, bearing: -22 }
const CENTRE = HOME.center

const map = new ml.Map({ container: 'map', style: makeStyle(S.dark), ...HOME, hash: 'm', minZoom: 9.5, maxZoom: 19, maxPitch: 75, maxBounds: [[12.2, 45.68], [13.17, 46.32]], attributionControl: false, canvasContextAttributes: { antialias: devicePixelRatio < 2 }, pixelRatio: Math.min(devicePixelRatio, 2), localIdeographFontFamily: false })
const geo = new ml.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }); map.addControl(geo, 'top-left'); geo._container && (geo._container.style.display = 'none')
geo.on('error', () => toast(t('noLoc')))
map.addControl(new ml.AttributionControl({ compact: true }), wide() ? 'bottom-right' : 'bottom-left')
setTimeout(() => $('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 9000)
map.touchZoomRotate.enableRotation()

// ---------------------------------------------------------------- data
let P = [], comuni = [], towns = [], events = [], tr = null
const json = u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.json() })
const ready = {
  pois: json('/data/pois.json').then(d => { comuni = d.comuni; P = d.pois.map(([n, k, lon, lat, c, sub, addr, tel, web], i) => ({ i, n, k, lon, lat, town: comuni[c], sub, addr, tel, web })) }),
  towns: json('/data/comuni.json').then(d => { towns = d }),
  events: json('/data/events.json').then(d => { events = d.events.map(e => ({ ...e, v: VENUES[e.venue] || (e.venueName ? [e.venueName, e.lon, e.lat] : null) })); S.eventsAt = d.updated }),
  bus: Promise.all(['stops', 'timetable', 'shapes'].map(f => json(`/data/${f}.json`))).then(a => { tr = new Transit(...a) }),
}
const fc = features => ({ type: 'FeatureCollection', features })
const pt = (lon, lat, properties) => ({ type: 'Feature', properties, geometry: { type: 'Point', coordinates: [lon, lat] } })
const setSrc = (id, d) => map.getSource(id)?.setData(d)

// ---------------------------------------------------------------- overlays
async function overlays() {
  for (const [id, im] of await images) if (!map.hasImage(id)) map.addImage(id, im, { pixelRatio: 2 })
  const c = S.dark ? { ink: '#e4f0ec', halo: '#10211f' } : { ink: '#26413d', halo: '#ffffff' }
  const src = id => map.getSource(id) || map.addSource(id, { type: 'geojson', data: fc([]) })
  ;['line', 'stops', 'pois', 'events', 'mine', 'busbox', 'bus', 'sel'].forEach(src)
  const add = l => map.getLayer(l.id) || map.addLayer(l)
  const txt = { 'text-font': ['FigBold'], 'text-size': 12.5, 'text-max-width': 9, 'text-optional': true, 'text-anchor': 'top' }
  const tp = { 'text-color': c.ink, 'text-halo-color': c.halo, 'text-halo-width': 1.6 }
  if (!map.getLayer('line')) map.addLayer({ id: 'line', type: 'line', source: 'line', layout: { 'line-join': 'round', 'line-cap': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['interpolate', ['linear'], ['zoom'], 10, 3, 17, 8], 'line-opacity': .85 } }, 'tree')
  add({ id: 'busbox', type: 'fill-extrusion', source: 'busbox', paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 1 } })
  add({ id: 'stops', type: 'symbol', source: 'stops', minzoom: 13.8, layout: { 'icon-image': 'stop', 'icon-size': ['interpolate', ['linear'], ['zoom'], 13.8, .5, 16.5, .95], 'icon-allow-overlap': ['step', ['zoom'], false, 15.5, true], 'text-field': ['step', ['zoom'], '', 16.4, ['get', 'n']], ...txt, 'text-size': 11.5, 'text-offset': [0, 1.1] }, paint: tp })
  add({ id: 'pois', type: 'symbol', source: 'pois', minzoom: 11.5, layout: { 'icon-image': ['concat', 'c-', ['get', 'k']], 'icon-size': ['interpolate', ['linear'], ['zoom'], 12, .62, 16, 1], 'icon-padding': 3, 'symbol-sort-key': ['get', 's'], 'text-field': ['step', ['zoom'], '', 14.6, ['get', 'n']], ...txt, 'text-offset': [0, 1.3] }, paint: tp })
  add({ id: 'mine', type: 'symbol', source: 'mine', layout: { 'icon-image': ['concat', 'u-', ['get', 'c']], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'text-field': ['get', 'n'], ...txt, 'text-offset': [0, .2] }, paint: tp })
  add({ id: 'events', type: 'symbol', source: 'events', layout: { 'icon-image': ['concat', 'e-', ['get', 'k']], 'icon-anchor': 'bottom', 'icon-allow-overlap': ['step', ['zoom'], false, 14, true], 'icon-size': ['interpolate', ['linear'], ['zoom'], 11, .7, 16, 1], 'symbol-sort-key': ['-', 0, ['get', 'x']], 'text-field': ['step', ['zoom'], '', 13.5, ['get', 'n']], ...txt, 'text-offset': [0, .2] }, paint: tp })
  add({ id: 'bus', type: 'symbol', source: 'bus', layout: { 'icon-image': ['get', 'im'], 'icon-anchor': 'bottom', 'icon-offset': [0, -12], 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, .62, 15, 1], 'symbol-sort-key': ['get', 'l'] }, paint: { 'icon-opacity': ['case', ['==', ['get', 'l'], 1], 1, .88] } })
  add({ id: 'sel', type: 'circle', source: 'sel', paint: { 'circle-radius': 24, 'circle-color': '#0000', 'circle-stroke-width': 3, 'circle-stroke-color': '#e0452f' } })
  paintAll()
}
const paintAll = () => { drawPois(); drawEvents(); drawStops(); drawMine(); drawLine(); drawBuses() }
const vis = (l, v) => map.getLayer(l) && map.setLayoutProperty(l, 'visibility', v ? 'visible' : 'none')
function drawPois() { setSrc('pois', fc(P.filter(p => S.on.has(p.k)).map(p => pt(p.lon, p.lat, { i: p.i, n: p.n, k: p.k, s: p.k === 'culture' ? 0 : p.k === 'parking' ? 2 : 1 })))) }
function drawStops() {
  if (!tr) return; vis('stops', S.on.has('bus'))
  setSrc('stops', fc(tr.stops.filter(s => s.inside && s.routes.length && (!S.line || s.routes.some(r => tr.routes[r].no === S.line))).map(s => pt(s.lon, s.lat, { i: s.i, n: s.name }))))
}
function drawMine() { vis('mine', S.on.has('mine') || S.mine.length); setSrc('mine', fc(S.mine.map((m, i) => pt(m.lon, m.lat, { i, n: m.name, c: m.color || 0 })))) }
function drawLine() {
  const f = i => { const { c } = tr.shape(i); return { type: 'Feature', properties: { c: S.lineColor }, geometry: { type: 'LineString', coordinates: c } } }
  setSrc('line', fc(!tr ? [] : S.lineShapes?.length ? S.lineShapes.filter(i => tr.shape(i).c.length > 1).map(f) : []))
}

// ---------------------------------------------------------------- events
const spans = () => { const d = rome().date, w = new Date(d + 'T00:00Z').getUTCDay(); return { today: [d, d], weekend: w === 0 ? [d, d] : [addDays(d, 6 - w), addDays(d, 7 - w)], month: [d, addDays(d, 30)], all: [d, '2099'] }[S.range] }
const hits = (e, [a, b]) => e.dates ? e.dates.some(d => d >= a && d <= b) : e.end >= a && e.start <= b
const listEvents = () => events.filter(e => hits(e, spans()) && (!S.kind || e.cat === S.kind)).sort((a, b) => a.start < b.start ? -1 : 1)
function drawEvents() {
  vis('events', S.on.has('events')); const g = {}
  for (const e of listEvents()) if (e.v?.[1]) (g[e.v[0]] ||= []).push(e)
  setSrc('events', fc(Object.entries(g).map(([v, l]) => pt(l[0].v[1], l[0].v[2], { v, k: l[0].cat, x: l.length, n: l.length > 1 ? `${v} (${l.length})` : l[0].title }))))
}
const nextDate = e => (e.dates || []).find(d => d >= rome().date) || e.start
function when(e) {
  if (e.approx) return `${fmtDay(e.start, { month: 'long' })}${e.end.slice(0, 7) !== e.start.slice(0, 7) ? ' – ' + fmtDay(e.end, { month: 'long', year: 'numeric' }) : ' ' + e.start.slice(0, 4)}, ${t('approx')}`
  if (e.dates) return e.dates.map(d => fmtDay(d)).join(', ')
  if (e.start === e.end) return fmtDay(e.start, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
  return `${fmtDay(e.start)} – ${fmtDay(e.end, { day: 'numeric', month: 'short', year: 'numeric' })}`
}
const evRow = e => `<button class="row" data-ev="${esc(e.id)}"><span class="${e.start < rome().date && !e.dates ? 'dot' : 'date'}" style="--c:${CATS.events[1]}">${e.start < rome().date && !e.dates ? icon(EV[e.cat]) : `${e.approx ? '~' : +nextDate(e).slice(8)}<small>${esc(fmtDay(nextDate(e), { month: 'short' }))}</small>`}</span><span><b>${esc(e.title)}</b><small>${esc(e.v?.[0] || t('noVenue'))}${e.start !== e.end && !e.dates ? ` · ${t('until')} ${esc(fmtDay(e.end))}` : ''}${e.approx ? ' · ' + t('approx') : ''}</small></span></button>`
function eventsTab() {
  const d = rome().date, l = listEvents(), run = l.filter(e => e.start < d && !e.dates), up = l.filter(e => e.start >= d || e.dates).sort((a, b) => nextDate(a) < nextDate(b) ? -1 : 1)
  return `<div class="seg">${['today', 'weekend', 'month', 'all'].map(r => `<button data-range="${r}" aria-pressed="${S.range === r}">${t(r)}</button>`).join('')}</div>
  <div class="seg">${['', ...Object.keys(EV)].filter(k => !k || events.some(e => e.cat === k)).map(k => `<button data-kind="${k}" aria-pressed="${S.kind === k}">${t(k || 'all')}</button>`).join('')}</div>
  ${up.length ? `<h2>${t('coming')}</h2>${up.slice(0, 120).map(evRow).join('')}` : ''}${run.length ? `<h2>${t('running')}</h2>${run.map(evRow).join('')}` : ''}${l.length ? '' : `<p class="soft">${t('noEvents')}</p>`}
  <p class="soft small">${t('source')}: <a href="https://pordenonecityexperience.com/it/events" target="_blank" rel="noopener">Pordenone City Experience</a>, ${esc(fmtDay(S.eventsAt || d, { day: 'numeric', month: 'long' }))}</p>`
}

// ---------------------------------------------------------------- buses
const B = { list: [], at: 0, state: 'wait' }
async function poll() {
  if (!tr || document.hidden) return
  try {
    const d = await json('/api/vehicles'); const now = Date.now() / 1e3
    const seen = new Set(), fresh = d.vehicles.filter(v => !v.at || now - v.at < 300)
    const live = fresh.map(v => {
      const trip = tr.tripById.get(v.trip); seen.add(v.trip)
      const route = trip?.route || tr.routes.find(r => r.id === v.route) || { no: '•', color: '#1f63d1', ink: '#ffffff', name: '' }
      const old = B.list.find(b => b.id === v.id), from = old ? place(old) : v
      return { id: v.id, live: true, trip, route, next: tr.stopById.get(v.stop), speed: v.speed, delay: v.delay, lon: v.lon, lat: v.lat, bearing: v.bearing ?? old?.bearing ?? 0, from: { lon: from.lon, lat: from.lat }, t0: performance.now() }
    })
    B.seen = seen; B.live = live; B.state = live.length ? 'live' : 'none'
  } catch { B.live = []; B.seen = new Set(); B.state = 'off' }
  merge(); if (!S.view && S.tab === 'bus' || S.view?.bus || S.view?.stop != null) render(true)
}
function merge() { B.list = [...(B.live || []), ...tr.scheduled().filter(b => !B.seen?.has(b.trip.id))] }
const place = b => { if (!b.from) return b; const u = Math.min(1, (performance.now() - b.t0) / 9000); return { lon: b.from.lon + (b.lon - b.from.lon) * u, lat: b.from.lat + (b.lat - b.from.lat) * u } }
/** A little 3D bus: body, window band and roof, enlarged when zoomed out so it stays visible. */
function box(b, z, out) {
  const k = Math.min(9, Math.max(1.5, 2 ** (16.9 - z))), a = b.bearing * Math.PI / 180, sx = Math.sin(a), cx = Math.cos(a), { lon, lat } = b.p
  const rect = (l, w) => { const r = [[l, w], [l, -w], [-l, -w], [-l, w]].map(([x, y]) => [lon + (x * sx + y * cx) * k / 77400, lat + (x * cx - y * sx) * k / 111320]); return [[...r, r[0]]] }
  const col = b.live ? b.route.color : '#b9c6c6', f = (l, w, lo, hi, c) => out.push({ type: 'Feature', properties: { c, b: lo * k, h: hi * k, id: b.id }, geometry: { type: 'Polygon', coordinates: rect(l, w) } })
  f(6, 1.35, .3, 1.5, col); f(5.9, 1.28, 1.5, 2.6, '#23343c'); f(6, 1.35, 2.6, 3.2, col)
}
let busTick = 0
function drawBuses() {
  if (!tr || !map.getSource('bus')) return
  const show = S.on.has('bus') || S.follow; vis('bus', show); vis('busbox', show); if (!show) return
  const z = map.getZoom(), boxes = [], pts = []
  for (const b of B.list) {
    if (S.line && b.route.no !== S.line && b.id !== S.follow) continue
    b.p = place(b); const [im, data] = badge(b.route.no, b.route.color, b.live)
    if (!map.hasImage(im)) map.addImage(im, data, { pixelRatio: 2 })
    pts.push(pt(b.p.lon, b.p.lat, { id: b.id, im, l: b.live ? 1 : 0 })); if (z > 12.5) box(b, z, boxes)
  }
  setSrc('bus', fc(pts)); setSrc('busbox', fc(boxes))
  if (S.follow) { const b = B.list.find(x => x.id === S.follow); b?.p ? map.easeTo({ center: [b.p.lon, b.p.lat], duration: 900, easing: x => x, padding: pad() }) : (S.follow = null) }
}
const lineBtn = (r, tag = 'span') => `<${tag} class="ln" style="--c:${r.color};--k:${r.ink}" ${tag === 'button' ? `data-line="${esc(r.no)}" aria-pressed="${S.line === r.no}"` : ''}>${esc(r.no)}</${tag}>`
const inTxt = m => m < 1 ? t('now') : m < 60 ? `${Math.round(m)} min` : ''
const delayTxt = s => s == null ? '' : Math.abs(s) < 60 ? t('onTime') : `${Math.round(Math.abs(s) / 60)} min ${t(s > 0 ? 'late' : 'early')}`
const dayTxt = n => n === 0 ? t('todayAt') : n === 1 ? t('tomorrow') : fmtDay(addDays(rome().date, n), { weekday: 'long', day: 'numeric', month: 'long' })
/** Shown when nothing is running: says whether there is service today, and when the next bus leaves. */
function serviceNote(no) {
  const now = rome(), d = tr.nextDeparture(now, no), off = !tr.runsOn(now.date)
  return `<div class="note"><b>${t(off ? 'noToday' : no ? 'noDep1' : 'noService')}</b></div>` + (d ? `<h2>${t('nextDep')}</h2><button class="row" data-stop="${d.stop.i}">${lineBtn(d.trip.route)}<span><b>${esc(d.trip.head === d.stop.name ? d.trip.route.name : d.trip.head)}</b><small>${t('from')} ${esc(d.stop.name)}</small></span><span class="when">${hhmm(d.at)}<small class="soft">${esc(dayTxt(d.ahead))}</small></span></button>` : '')
}
function busTab() {
  if (!tr) return '<p>…</p>'
  const c = map.getCenter(), n = B.list.filter(b => b.live).length, sc = B.list.length - n, over = rome().date > tr.to
  const near = tr.stops.filter(s => s.inside && s.routes.length).map(s => [dist(s.lon, s.lat, c.lng, c.lat), s]).sort((a, b) => a[0] - b[0]).slice(0, 5)
  const lines = [...new Map(tr.routes.map(r => [r.no, r])).values()].sort((a, b) => (/^P/.test(a.no) - /^P/.test(b.no)) || a.no.localeCompare(b.no, 'it', { numeric: true }))
  return `<p>${n ? `<span class="tag live">${n} ${t('liveN')}</span> ` : ''}${sc ? `<span class="tag">${sc} ${t('schedN')}</span>` : ''}</p>${B.state !== 'wait' && !B.list.length && !over ? serviceNote() : B.state === 'off' ? `<p class="note">${t('liveOff')}</p>` : B.state === 'none' ? `<p class="note">${t('liveNone')}</p>` : ''}${over ? `<p class="note">${t('expired')}</p>` : ''}
  <h2>${t('nearStops')}</h2>${near.map(([d, s]) => stopRow(s, `${Math.round(d / 10) * 10} m`)).join('')}<h2>${t('lines')}</h2><div class="lines">${lines.map(r => lineBtn(r, 'button')).join('')}</div>`
}
const stopRow = (s, x = '') => `<button class="row" data-stop="${s.i}"><span class="dot" style="--c:${CATS.bus[1]}">${icon('bus')}</span><span><b>${esc(s.name)}</b><small>${[...new Set(s.routes.map(r => tr.routes[r].no))].slice(0, 9).map(esc).join(', ')}</small></span><span class="soft small">${x}</span></button>`
const headX = (title, sub) => `<div class="head"><div><h1>${title}</h1>${sub ? `<p class="soft">${sub}</p>` : ''}</div><button class="x" data-close aria-label="${t('back')}">${icon('x')}</button></div>`
const dirBtn = (lon, lat) => `<a class="btn p" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}">${icon('route')}${t('route')}</a>`

// ---------------------------------------------------------------- panel
const V = {
  stop(i) {
    const s = tr.stops[i], l = tr.departures(i)
    return headX(esc(s.name), '') + (tr.runsOn(rome().date) || rome().date > tr.to ? '' : `<div class="note"><b>${t('noToday')}</b></div>`) + `<h2>${t('next')}</h2>` + (l.map(d => {
      const b = B.live?.find(b => b.trip === d.trip)
      return `<button class="row" data-trip="${d.trip.i}">${lineBtn(d.trip.route)}<span><b>${esc(d.trip.head)}</b>${b ? `<small><span class="tag live">${t('live')}</span> ${delayTxt(b.delay)}</small>` : ''}</span><span class="when">${hhmm(d.at)}<small class="soft">${d.ahead > 0 ? esc(dayTxt(d.ahead)) : inTxt(d.in)}</small></span></button>`
    }).join('') || `<p class="soft">${t('noDep')}</p>`) + `<div class="acts">${dirBtn(s.lon, s.lat)}</div>`
  },
  bus(id) {
    const b = B.list.find(x => x.id === id); if (!b) return headX(t('bus'), t('noDep'))
    const k = b.trip ? b.trip.st.indexOf(b.next?.i) : -1
    return `<div class="head">${lineBtn(b.route)}<div><h1>${esc(b.trip?.head || b.route.name)}</h1></div><button class="x" data-close aria-label="${t('back')}">${icon('x')}</button></div>
    <p><span class="tag ${b.live ? 'live' : ''}">${t(b.live ? 'live' : 'sched')}</span> ${b.live ? `<span class="tag">${[delayTxt(b.delay), b.speed != null ? Math.round(b.speed * 3.6) + ' km/h' : ''].filter(Boolean).join(' · ') || esc(b.route.name)}</span>` : ''}</p>
    <div class="acts"><button class="btn p" data-follow="${esc(b.id)}">${icon('crosshair')}${t(S.follow === b.id ? 'following' : 'follow')}</button></div>
    ${b.next ? `<h2>${t('nextStop')}</h2>` : ''}${k >= 0 ? b.trip.st.slice(k, k + 10).map((s, j) => `<button class="row" data-stop="${s}"><span class="when">${hhmm(b.trip.tm[k + j] + (b.live && b.delay ? b.delay / 60 : 0))}</span><span><b>${esc(tr.stops[s].name)}</b></span></button>`).join('') : b.next ? stopRow(b.next) : ''}`
  },
  line(no) {
    const rs = tr.routes.filter(r => r.no === no), n = B.list.filter(b => b.route.no === no)
    return `<div class="head">${lineBtn(rs[0])}<div><h1>${esc(rs[0].name)}</h1></div><button class="x" data-close aria-label="${t('back')}">${icon('x')}</button></div>` + (n.map(b => `<button class="row" data-bus="${esc(b.id)}"><span class="dot" style="--c:${rs[0].color}">${icon('bus')}</span><span><b>${esc(b.trip?.head || '')}</b><small>${esc(b.next?.name || '')}</small></span><span class="tag ${b.live ? 'live' : ''}">${t(b.live ? 'live' : 'sched')}</span></button>`).join('') || serviceNote(no))
  },
  ev(id) {
    const e = events.find(x => x.id === id), o = events.filter(x => x !== e && x.venue && x.venue === e.venue && x.end >= rome().date).slice(0, 8)
    return headX(esc(e.title), esc(when(e))) + `<p><span class="tag">${icon(EV[e.cat])}${t(e.cat)}</span> <span class="tag">${icon('map-pin')}${esc(e.v?.[0] || t('noVenue'))}</span></p>${e.desc ? `<p>${esc(e.desc)}</p>` : ''}<div class="acts">${e.v?.[1] ? dirBtn(e.v[1], e.v[2]) : ''}${safeUrl(e.url) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(e.url)}">${icon('external-link')}${t('openPage')}</a>` : ''}</div>${o.length ? `<h2>${t('alsoHere')}</h2>${o.map(evRow).join('')}` : ''}`
  },
  venue(v) { const l = listEvents().filter(e => e.v?.[0] === v); return headX(esc(v), '') + `<div class="acts">${dirBtn(l[0]?.v[1], l[0]?.v[2])}</div>` + l.map(evRow).join('') },
  poi(i) {
    const p = P[i]
    return headX(esc(p.n), esc([p.addr, p.town].filter(Boolean).join(', '))) + `<p><span class="tag" >${icon(CATS[p.k][0])}${t(p.k)}</span></p><div class="acts">${dirBtn(p.lon, p.lat)}${p.tel ? `<a class="btn" href="tel:${esc(p.tel)}">${icon('phone')}${t('call')}</a>` : ''}${safeUrl(p.web) ? `<a class="btn" target="_blank" rel="noopener" href="${esc(p.web)}">${icon('external-link')}${t('site')}</a>` : ''}</div>`
  },
  my(i) { const m = S.mine[i]; return headX(esc(m.name), `${m.lat.toFixed(5)}, ${m.lon.toFixed(5)}`) + `<div class="acts">${dirBtn(m.lon, m.lat)}<button class="btn" data-share="${i}">${icon('share-2')}${t('share')}</button><button class="btn" data-del="${i}">${icon('trash-2')}${t('del')}</button></div>` },
}
function mineTab() {
  const f = S.form || {}
  return `<p class="soft">${t('mineHint')}</p><form class="f" id="add"><label>${t('lat')}<input id="a-lat" inputmode="decimal" placeholder="45.9564" value="${esc(f.lat ?? '')}" required></label><label>${t('lon')}<input id="a-lon" inputmode="decimal" placeholder="12.6601" value="${esc(f.lon ?? '')}" required></label>
  <label class="w">${t('name')}<input id="a-name" maxlength="80" value="${esc(f.name ?? '')}"></label><div class="cols w">${USER_COLORS.map((c, i) => `<label><input type="radio" name="col" value="${i}" ${i ? '' : 'checked'} aria-label="${i + 1}"><i style="--c:${c}"></i></label>`).join('')}</div>
  <button class="btn p w" style="justify-content:center">${icon('plus')}${t('save')}</button></form><div class="acts"><button class="btn" data-centre>${icon('crosshair')}${t('useCentre')}</button><label class="btn">${icon('upload')}${t('importF')}<input id="file" type="file" accept=".csv,.json,.geojson,.txt" hidden></label></div>
  ${S.mine.map((m, i) => `<button class="row" data-my="${i}"><span class="dot" style="--c:${USER_COLORS[m.color || 0]}">${icon('map-pin')}</span><span><b>${esc(m.name)}</b><small>${m.lat.toFixed(5)}, ${m.lon.toFixed(5)}</small></span></button>`).join('')}`
}
function render(keep) {
  const b = $('#body'), y = b.scrollTop; $('#tabs').hidden = !!S.view
  if (keep && b.contains(document.activeElement) && document.activeElement.matches('input')) return
  if (S.view) { const [k, v] = Object.entries(S.view)[0]; b.innerHTML = V[k](v) }
  else b.innerHTML = { events: eventsTab, bus: busTab, mine: mineTab }[S.tab]()
  b.scrollTop = keep ? y : 0
  $('#tabs').innerHTML = [['events'], ['bus'], ['mine']].map(([k]) => `<button role="tab" data-tab="${k}" aria-selected="${S.tab === k}">${t(k)}</button>`).join('')
}
const pad = () => wide() ? { left: 400, top: 60, bottom: 0, right: 0 } : { top: 110, bottom: Math.min(sheetH(), innerHeight * .55), left: 0, right: 0 }
const fly = (lon, lat, zoom = 16.6) => map.flyTo({ center: [lon, lat], zoom: Math.max(map.getZoom(), zoom), padding: pad(), duration: 1400 })
function open(view, at, zoom) {
  S.view = view; S.follow = null
  const k = Object.keys(view)[0], v = view[k]
  if (k === 'line') { S.line = v; S.lineShapes = tr.routeShapes(v); S.lineColor = tr.routes.find(r => r.no === v).color } else if (k === 'bus') { const b = B.list.find(x => x.id === v); S.line = null; S.lineShapes = b?.trip ? [b.trip.sh] : []; S.lineColor = b?.route.color } else { S.line = null; S.lineShapes = null }
  if (k === 'line' || k === 'bus' || k === 'stop') toggle('bus', true)
  drawLine(); drawStops(); drawBuses(); setSrc('sel', fc(at && k !== 'bus' ? [pt(...at, {})] : []))
  sheet(sheetS === 'full' ? 'half' : sheetS === 'peek' ? 'half' : sheetS); render()
  if (at) fly(...at, zoom)
}
function close() { S.view = S.line = S.lineShapes = S.follow = null; drawLine(); drawStops(); drawBuses(); setSrc('sel', fc([])); render() }
const openEv = id => { const e = events.find(x => x.id === id); toggle('events', true); open({ ev: id }, e.v?.[1] ? [e.v[1], e.v[2]] : null) }
const openStop = i => open({ stop: i }, [tr.stops[i].lon, tr.stops[i].lat])
const openBus = id => { const b = B.list.find(x => x.id === id); open({ bus: id }, b && [b.p?.lon ?? b.lon, b.p?.lat ?? b.lat], 16) }
const openPoi = i => { toggle(P[i].k, true); open({ poi: i }, [P[i].lon, P[i].lat]) }
const openMy = i => open({ my: i }, [S.mine[i].lon, S.mine[i].lat])

$('#sheet').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset
  if (d.tab) { S.tab = d.tab; S.form = null; render(); if (sheetS === 'peek') sheet('half') }
  else if (d.range) { S.range = d.range; render(); drawEvents() } else if ('kind' in d) { S.kind = d.kind; render(); drawEvents() }
  else if (d.ev) openEv(d.ev); else if (d.stop) openStop(+d.stop); else if (d.bus) openBus(d.bus)
  else if (d.line) { open({ line: d.line }); const c = S.lineShapes.flatMap(i => tr.shape(i).c); if (c.length) map.fitBounds(c.reduce((q, p) => q.extend(p), new ml.LngLatBounds(c[0], c[0])), { padding: wide() ? { left: 430, top: 80, right: 80, bottom: 40 } : { top: 130, bottom: sheetH() + 20, left: 30, right: 60 }, pitch: 30, maxZoom: 15 }) }
  else if (d.trip) { const x = B.list.find(q => q.trip?.i === +d.trip); if (x) openBus(x.id); else { const x = tr.trips[+d.trip]; $(`#body`); open({ line: x.route.no }) } }
  else if (d.follow) { S.follow = S.follow === d.follow ? null : d.follow; render(true); drawBuses() }
  else if (d.my) openMy(+d.my); else if ('close' in d) close()
  else if ('centre' in d) { const c = map.getCenter(); S.form = { lat: c.lat.toFixed(5), lon: c.lng.toFixed(5), name: $('#a-name').value }; render(true) }
  else if (d.del) { S.mine.splice(+d.del, 1); saveMine(); close() }
  else if (d.share) { const m = S.mine[+d.share], u = `${location.origin}/?p=${m.lat},${m.lon},${encodeURIComponent(m.name)}`; navigator.share ? navigator.share({ title: m.name, url: u }).catch(() => {}) : navigator.clipboard.writeText(u).then(() => toast(t('copied'))) }
})
// ---------------------------------------------------------------- my places
const saveMine = () => { localStorage.mine = JSON.stringify(S.mine); drawMine() }
function addPoint(p, quiet) {
  const lat = +p.lat, lon = +(p.lon ?? p.lng); if (!validCoord(lat, lon)) { if (!quiet) toast(t('badCoord')); return -1 }
  S.mine.push({ lat, lon, name: String(p.name || t('unnamed')).slice(0, 80), color: +p.color || 0 }); saveMine(); return S.mine.length - 1
}
$('#sheet').addEventListener('submit', e => { e.preventDefault(); const n = v => v.trim().replace(',', '.'); const i = addPoint({ lat: n($('#a-lat').value), lon: n($('#a-lon').value), name: $('#a-name').value.trim(), color: $('#add').col.value }); if (i >= 0) { S.form = null; openMy(i); toast(t('added')) } })
$('#sheet').addEventListener('paste', e => { if (!/^a-l/.test(e.target.id)) return; const m = e.clipboardData.getData('text').match(/(-?\d+\.\d+)[,;\s]+(-?\d+\.\d+)/); if (m) { e.preventDefault(); $('#a-lat').value = m[1]; $('#a-lon').value = m[2] } })
$('#sheet').addEventListener('change', async e => { if (e.target.id !== 'file') return; let l = []; try { l = parsePoints(await e.target.files[0].text()) } catch {} const i = l.map(p => addPoint(p, true)).filter(i => i >= 0); toast(i.length ? `${i.length} ${t('imported')}` : t('importBad')); render(); if (i.length) fly(S.mine[i[0]].lon, S.mine[i[0]].lat, 14) })
/** Plot things from code: mappa.add({lat, lon, name, color}) */
window.mappa = { map, add: p => addPoint(p), get points() { return structuredClone(S.mine) }, clear() { S.mine = []; saveMine() } }
function newAt(lng) { S.view = null; S.tab = 'mine'; S.form = { lat: lng.lat.toFixed(5), lon: lng.lng.toFixed(5) }; setSrc('sel', fc([pt(lng.lng, lng.lat, {})])); render(); sheet('half') }

// ---------------------------------------------------------------- sheet
let sheetS = 'peek'
const full = () => $('#sheet').offsetHeight, shown = { peek: () => 172, half: () => Math.round(innerHeight * .5), full: () => full() }
const sheetH = () => shown[sheetS]()
function sheet(s) { sheetS = s; $('#sheet').dataset.s = s; $('#sheet').style.setProperty('--y', `${full() - sheetH()}px`); document.documentElement.style.setProperty('--peek', `${wide() ? 0 : Math.min(sheetH(), innerHeight * .5)}px`); $('#fabs').style.opacity = s === 'full' && !wide() ? 0 : 1; $('#fabs').style.pointerEvents = s === 'full' && !wide() ? 'none' : '' }
let drag = null, dragged = -1e3
$('#sheet').addEventListener('click', e => { if (performance.now() - dragged < 250) e.stopImmediatePropagation() }, true)
for (const el of [$('#grab'), $('#tabs')]) {
  el.addEventListener('pointerdown', e => { if (!wide()) drag = { y: e.clientY, h: sheetH(), m: 0, id: e.pointerId, el } })
  el.addEventListener('pointermove', e => { if (!drag) return; const d = e.clientY - drag.y; if (Math.abs(d) > 6 && !drag.m) { drag.m = 1; el.setPointerCapture(drag.id); $('#sheet').classList.add('drag') } if (drag.m) { drag.now = Math.max(90, Math.min(full(), drag.h - d)); $('#sheet').style.setProperty('--y', `${full() - drag.now}px`) } })
  const end = () => { if (!drag) return; $('#sheet').classList.remove('drag'); if (drag.m) { const up = drag.now > drag.h; const o = ['peek', 'half', 'full'], i = o.indexOf(sheetS); sheet(Math.abs(drag.now - drag.h) < 40 ? sheetS : o.reduce((a, s) => Math.abs(shown[s]() - drag.now) < Math.abs(shown[a]() - drag.now) ? s : a, o[Math.max(0, Math.min(2, i + (up ? 1 : -1)))])); dragged = performance.now() } drag = null }
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end)
}
$('#grab').addEventListener('click', () => sheet(sheetS === 'peek' ? 'half' : 'peek'))
addEventListener('resize', () => sheet(sheetS))

// ---------------------------------------------------------------- top bar
function chrome() {
  $('#q').placeholder = t('search'); $('#q').setAttribute('aria-label', t('search')); $('[data-i=search]').innerHTML = icon('search'); $('#lang').textContent = lang === 'it' ? 'EN' : 'IT'; $('#lang').setAttribute('aria-label', lang === 'it' ? 'English' : 'Italiano')
  $('#chips').innerHTML = Object.entries(CATS).filter(([k]) => k !== 'mine').map(([k, [n, c]]) => `<button class="chip" style="--c:${c}" data-chip="${k}" aria-pressed="${S.on.has(k)}">${icon(n)}${t(k)}</button>`).join('')
  for (const [id, n, l] of [['f-theme', S.dark ? 'sun' : 'moon', 'theme'], ['f-tilt', 'box', 'tilt'], ['f-loc', 'locate-fixed', 'locate'], ['f-add', 'plus', 'add']]) { $('#' + id).innerHTML = icon(n); $('#' + id).setAttribute('aria-label', t(l)); $('#' + id).title = t(l) }
}
function toggle(k, on = !S.on.has(k)) { on ? S.on.add(k) : S.on.delete(k); localStorage.on = JSON.stringify([...S.on]); $(`[data-chip=${k}]`)?.setAttribute('aria-pressed', on); drawPois(); drawEvents(); drawStops(); drawBuses() }
$('#chips').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.chip; toggle(k); if (S.on.has(k) && (k === 'events' || k === 'bus')) { S.tab = k; close() } })
$('#lang').onclick = () => { setLang(lang === 'it' ? 'en' : 'it'); chrome(); render() }
$('#f-add').onclick = () => newAt(map.getCenter())
$('#f-loc').onclick = () => geo.trigger()
$('#f-tilt').onclick = () => map.easeTo(map.getPitch() > 20 ? { pitch: 0, bearing: 0, duration: 800 } : { pitch: 60, bearing: -22, duration: 800 })
$('#f-theme').onclick = () => { S.dark = !S.dark; localStorage.dark = S.dark; applyTheme(); chrome(); map.setStyle(makeStyle(S.dark), { diff: false }); map.once('style.load', overlays) }
const toast = m => { const e = $('#toast'); e.textContent = m; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 2600) }

let found = []
function search() {
  const q = norm($('#q').value.trim()), r = $('#results'); found = []
  if (!q) found = towns.map(x => ({ n: x.n, s: t('comuni'), i: 'map-pin', c: '#0f7a80', go: () => fly(...x.c, 14.6) }))
  else {
    const rank = n => { const x = norm(n); return x.startsWith(q) ? 0 : x.includes(' ' + q) ? 1 : x.includes(q) ? 2 : 9 }, a = []
    const push = (n, o) => { const k = rank(n); if (k < 9) a.push({ k: k + (o.w || 0), n, ...o }) }
    const m = q.match(/^(-?\d+\.\d+)[,;\s]+(-?\d+\.\d+)$/); if (m && validCoord(+m[1], +m[2])) a.push({ k: -9, n: `${m[1]}, ${m[2]}`, s: t('add'), i: 'plus', c: '#0f7a80', go: () => { const g = new ml.LngLat(+m[2], +m[1]); fly(g.lng, g.lat); newAt(g) } })
    towns.forEach(x => push(x.n, { w: -.5, s: t('comuni'), i: 'map-pin', c: '#0f7a80', go: () => fly(...x.c, 14.6) }))
    if (tr) [...new Set(tr.routes.map(r => r.no))].forEach(no => norm(no) === q && a.push({ k: -1, n: `${t('lines')} ${no}`, s: tr.routes.find(r => r.no === no).name, i: 'bus', c: CATS.bus[1], go: () => open({ line: no }) }))
    events.filter(e => e.end >= rome().date).forEach(e => push(e.title, { s: when(e), i: EV[e.cat], c: CATS.events[1], go: () => openEv(e.id) }))
    P.forEach(p => push(p.n, { w: .2, s: [t(p.k), p.town].join(' · '), i: CATS[p.k][0], c: CATS[p.k][1], go: () => openPoi(p.i) }))
    tr?.stops.filter(s => s.inside && s.routes.length).forEach(s => push(s.name, { w: .3, s: t('bus'), i: 'bus', c: CATS.bus[1], go: () => openStop(s.i) }))
    found = a.sort((x, y) => x.k - y.k).slice(0, 25)
  }
  r.hidden = false; r.innerHTML = found.map((f, i) => `<button class="row" data-f="${i}"><span class="dot" style="--c:${f.c}">${icon(f.i)}</span><span><b>${esc(f.n)}</b><small>${esc(f.s)}</small></span></button>`).join('') || `<p class="soft" style="padding:4px 12px">${t('nothing')}</p>`
}
$('#q').addEventListener('input', search); $('#q').addEventListener('focus', search)
$('#search').addEventListener('submit', e => { e.preventDefault(); $('#results [data-f]')?.click() })
$('#results').addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (!b) return; $('#results').hidden = true; $('#q').value = ''; $('#q').blur(); found[+b.dataset.f].go() })
addEventListener('pointerdown', e => { if (!e.target.closest('#top')) { $('#results').hidden = true; $('#q').blur() } })
addEventListener('keydown', e => { if (e.key === 'Escape') { if (!$('#results').hidden) { $('#results').hidden = true; $('#q').blur() } else if (S.view) close() } })

// ---------------------------------------------------------------- map interaction
const HIT = ['bus', 'busbox', 'events', 'mine', 'pois', 'stops']
const pick = p => { const l = HIT.filter(x => map.getLayer(x)); const f = map.queryRenderedFeatures([[p.x - 8, p.y - 8], [p.x + 8, p.y + 8]], { layers: l }); return l.map(x => f.find(y => y.layer.id === x)).find(Boolean) }
map.on('click', e => {
  const f = pick(e.point); if (!f) { if (S.view) close(); return } const p = f.properties
  if (f.layer.id === 'events') { const l = listEvents().filter(x => x.v?.[0] === p.v); l.length === 1 ? openEv(l[0].id) : open({ venue: p.v }, f.geometry.coordinates) }
  else ({ bus: () => openBus(p.id), busbox: () => openBus(p.id), mine: () => openMy(p.i), pois: () => openPoi(p.i), stops: () => openStop(p.i) })[f.layer.id]()
})
map.on('contextmenu', e => newAt(e.lngLat))
let hold; const cancel = () => clearTimeout(hold)
map.on('touchstart', e => { cancel(); if (e.points.length === 1) hold = setTimeout(() => { navigator.vibrate?.(15); newAt(e.lngLat) }, 600) }); ['touchmove', 'touchend', 'touchcancel', 'movestart'].forEach(x => map.on(x, cancel))
map.on('mousemove', e => { if (matchMedia('(hover:hover)').matches && !map.isMoving()) map.getCanvas().style.cursor = pick(e.point) ? 'pointer' : '' })
map.on('dragstart', () => { if (S.follow) { S.follow = null; render(true) } })
map.on('moveend', () => { if (S.tab === 'bus' && !S.view && !S.follow) render(true) })
map.on('zoom', () => { const n = performance.now(); if (n - busTick > 120) { busTick = n; drawBuses() } })
map.on('error', e => console.warn('map', e.error?.message))

// ---------------------------------------------------------------- start
chrome(); render(); sheet('peek')
map.once('style.load', overlays)
ready.pois.then(drawPois); ready.events.then(() => { drawEvents(); render(true) }); ready.towns.catch(() => {})
ready.bus.then(() => { drawStops(); merge(); drawBuses(); poll(); setInterval(poll, 10000); setInterval(() => { if (document.hidden) return; if (busTick++ % 3 === 0) merge(); drawBuses() }, 1000) })
document.addEventListener('visibilitychange', poll)
const done = () => { $('#splash')?.classList.add('off'); setTimeout(() => $('#splash')?.remove(), 600) }
map.once('idle', done); setTimeout(done, 5000)
const sp = new URLSearchParams(location.search).get('p')
if (sp) { const [a, b, ...n] = sp.split(','); map.once('load', () => { if (!validCoord(+a, +b)) return; let i = S.mine.findIndex(m => m.lat === +a && m.lon === +b); if (i < 0) i = addPoint({ lat: a, lon: b, name: n.join(',') }); openMy(i); history.replaceState(null, '', location.pathname) }) }
