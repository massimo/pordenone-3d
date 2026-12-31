// Live buses for the Pordenone area, trimmed from the BusOne GTFS-realtime feed.
const BASE = 'https://proxy.busone.app/TPLFVG/gtfs-rt/'
const BOX = [12.44, 45.83, 12.93, 46.10]
const HEADERS = { 'X-BusOne-Client': process.env.BUSONE_CLIENT || 'city-map-app', 'X-BusOne-Use': process.env.BUSONE_USE || 'personal' }
const short = id => String(id || '').split(':').slice(1).join(':')

export function trimVehicles(feed, updates) {
  const delay = new Map()
  for (const e of updates?.entity || []) {
    const u = e.trip_update; if (!u?.trip?.trip_id) continue
    delay.set(u.trip.trip_id, u.stop_time_update || [])
  }
  const vehicles = []
  for (const e of feed?.entity || []) {
    const v = e.vehicle, p = v?.position
    if (!p || !(p.longitude > BOX[0] && p.longitude < BOX[2] && p.latitude > BOX[1] && p.latitude < BOX[3])) continue
    const seq = v.current_stop_sequence ?? 0
    const st = (delay.get(v.trip?.trip_id) || []).find(s => (s.stop_sequence ?? 0) >= seq && (s.departure ?? s.arrival)?.delay != null)
    vehicles.push({
      id: e.id, trip: short(v.trip?.trip_id), route: short(v.trip?.route_id), lon: p.longitude, lat: p.latitude,
      bearing: p.bearing ?? null, speed: p.speed ?? null, stop: v.stop_id || null, status: v.current_status || null,
      at: Number(v.timestamp || feed.header?.timestamp || 0), delay: st ? (st.departure ?? st.arrival).delay : null,
    })
  }
  return { at: Number(feed?.header?.timestamp || 0), vehicles }
}
const get = async f => {
  const r = await fetch(BASE + f, { headers: HEADERS, signal: AbortSignal.timeout(8000) })
  if (!r.ok) throw Error(`${f}: ${r.status}`)
  return r.json()
}
export default async function handler(req, res) {
  try {
    const [v, u] = await Promise.all([get('vehicle-positions.json'), get('trip-updates.json').catch(() => null)])
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=8, stale-while-revalidate=20')
    res.status(200).json(trimVehicles(v, u))
  } catch (e) {
    res.setHeader('Cache-Control', 'no-store')
    res.status(502).json({ error: 'live feed unavailable' })
  }
}
