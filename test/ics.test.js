import test from 'node:test'
import assert from 'node:assert/strict'
import { makeIcs, googleUrl } from '../lib/ics.js'
const now = new Date('2027-01-01T10:00:00Z'), e = { id: 'x', title: 'Mirò, arte; più', start: '2027-01-22', end: '2027-05-30', url: 'https://a.it/x', desc: 'à'.repeat(80) }
test('calendar file', () => {
  const s = makeIcs(e, { reminder: 'week', now, place: 'Galleria' })
  assert.match(s, /DTSTART;VALUE=DATE:20270122\r\nDTEND;VALUE=DATE:20270531/); assert.match(s, /SUMMARY:Mirò\\, arte\\; più/); assert.match(s, /TRIGGER:-P6DT15H/); assert.match(s, /DTSTAMP:20270101T100000Z/)
  assert.ok(s.split('\r\n').every(l => Buffer.byteLength(l) <= 75)); assert.ok(!/[^\r]\n/.test(s)); assert.ok(s.replace(/\r\n /g, '').includes('à'.repeat(80)))
  assert.match(makeIcs(e, { day: '2027-02-06', now }), /DTSTART;VALUE=DATE:20270206\r\nDTEND;VALUE=DATE:20270207/); assert.ok(!makeIcs(e, { reminder: 'none', now }).includes('VALARM'))
  assert.equal(makeIcs(e, { day: '2027-06-06' }), null); assert.equal(makeIcs(e, { reminder: 'zz' }), null)
  assert.equal(makeIcs({ ...e, dates: ['2027-03-12', '2027-03-14'] }, { now }).match(/BEGIN:VEVENT/g).length, 2)
  assert.match(googleUrl(e, { day: '2027-02-06' }), /dates=20270206%2F20270207/)
})
