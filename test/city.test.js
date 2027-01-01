import test from 'node:test'
import assert from 'node:assert/strict'
import { gunzipSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import { unpack, LIGHTS } from '../src/city.js'

test('the detailed city file decodes to a sound mesh', () => {
  const raw = gunzipSync(readFileSync(new URL('../public/data/city.bin', import.meta.url)))
  const d = unpack(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength))
  assert.equal(d.idx.length % 3, 0); assert.ok(d.idx.length / 3 > 100000)
  let max = 0; for (const i of d.idx) if (i > max) max = i
  const n = Object.values(d).filter(ArrayBuffer.isView).map(a => a.length)
  assert.ok(n.some(l => l >= (max + 1) * 3), 'every index has a vertex')
  assert.ok(d.ground > 10 && d.ground < 60)
  assert.deepEqual(Object.keys(LIGHTS), ['day', 'dusk', 'night'])
})
