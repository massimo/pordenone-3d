// Calendar entries for events. Dates are all-day, because the sources list days, not hours.
export const REMINDERS = { none: null, day: 'PT9H', eve: '-PT15H', week: '-P6DT15H' } // 9:00 that day, 9:00 the day before, 9:00 a week before
const esc = s => String(s || '').replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
const plus = (d, n) => new Date(Date.parse(d + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10)
const compact = d => d.replaceAll('-', '')
const fold = l => { // 75 bytes per line, never splitting a character
  const out = []; let cur = '', n = 0
  for (const ch of l) { const b = new TextEncoder().encode(ch).length; if (n + b > 74) { out.push(cur); cur = ' '; n = 1 } cur += ch; n += b }
  return [...out, cur].join('\r\n')
}
const onDay = (e, d) => e.dates ? e.dates.includes(d) : d >= e.start && d <= e.end
/** [[first day, last day], ...] for the whole event, or for one chosen day. Null when the day is not one of the event's. */
export const spansFor = (e, day) => day ? (/^\d{4}-\d\d-\d\d$/.test(day) && onDay(e, day) ? [[day, day]] : null) : e.dates ? e.dates.map(d => [d, d]) : [[e.start, e.end]]
export function makeIcs(e, { day = '', reminder = 'eve', place = '', geo = null, now = new Date() } = {}) {
  const spans = spansFor(e, day); if (!spans || !(reminder in REMINDERS)) return null
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, ''), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pordenone 3D//Eventi//IT', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH']
  for (const [a, b] of spans) {
    L.push('BEGIN:VEVENT', `UID:${e.id}-${a}@pordenone-3d`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${compact(a)}`, `DTEND;VALUE=DATE:${compact(plus(b, 1))}`, `SUMMARY:${esc(e.title)}`, 'TRANSP:TRANSPARENT')
    if (place) L.push(`LOCATION:${esc(place)}`)
    if (geo) L.push(`GEO:${geo[1]};${geo[0]}`)
    L.push(`DESCRIPTION:${esc([e.desc, e.url].filter(Boolean).join('\n\n'))}`)
    if (/^https:\/\//.test(e.url)) L.push(`URL:${e.url}`)
    if (REMINDERS[reminder]) L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, `TRIGGER:${REMINDERS[reminder]}`, 'END:VALARM')
    L.push('END:VEVENT')
  }
  return [...L, 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n'
}
export function googleUrl(e, { day = '', place = '' } = {}) {
  const s = spansFor(e, day); if (!s) return ''
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: e.title, dates: `${compact(s[0][0])}/${compact(plus(s[0][1], 1))}`, details: [e.desc, e.url].filter(Boolean).join('\n\n'), location: place })
}
