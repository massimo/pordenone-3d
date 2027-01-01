// Calendar file for one event: /api/ics?id=miro&day=2027-02-06&r=eve
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { makeIcs } from '../lib/ics.js'
import { VENUES } from '../lib/venues.js'
const load = () => JSON.parse(readFileSync(join(process.cwd(), 'public/data/events.json'), 'utf8')).events
export default function handler(req, res) {
  const q = new URL(req.url, 'http://x').searchParams, e = load().find(x => x.id === q.get('id'))
  const v = e && (VENUES[e.venue] || (e.venueName ? [e.venueName, e.lon, e.lat] : null))
  const ics = e && !e.approx && makeIcs(e, { day: q.get('day') || '', reminder: q.get('r') || 'eve', place: v ? `${v[0]}${/pordenone|,/i.test(v[0]) ? '' : ', Pordenone'}` : 'Pordenone', geo: v?.[1] ? [v[1], v[2]] : null })
  if (!ics) { res.statusCode = 404; return res.end('Not found') }
  res.setHeader('Content-Type', 'text/calendar; charset=utf-8')
  res.setHeader('Content-Disposition', `inline; filename="${e.id.replace(/[^a-z0-9-]/gi, '').slice(0, 60)}.ics"`)
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600')
  res.end(ics)
}
