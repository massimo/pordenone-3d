import { lang } from './i18n.js'
export const $ = s => document.querySelector(s)
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
export const safeUrl = u => /^https?:\/\//i.test(u || '') ? u : ''
export const norm = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const dist = (a, b, c, d) => Math.hypot((a - c) * 77400, (b - d) * 111320)
const F = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
/** Current date and minutes after midnight in Pordenone, whatever the visitor's time zone. */
export function rome(d = new Date()) {
  const p = Object.fromEntries(F.formatToParts(d).map(x => [x.type, x.value]))
  return { date: `${p.year}-${p.month}-${p.day}`, min: +p.hour * 60 + +p.minute + p.second / 60 }
}
export const addDays = (s, n) => new Date(Date.parse(s + 'T00:00Z') + n * 864e5).toISOString().slice(0, 10)
export const dayDiff = (a, b) => Math.round((Date.parse(a + 'T00:00Z') - Date.parse(b + 'T00:00Z')) / 864e5)
export const fmtDay = (s, o = { day: 'numeric', month: 'short' }) => new Intl.DateTimeFormat(lang === 'it' ? 'it-IT' : 'en-GB', { ...o, timeZone: 'UTC' }).format(new Date(s + 'T00:00Z'))
export const hhmm = m => { m = Math.floor(m) % 1440; return `${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` }
