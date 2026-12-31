export const validCoord = (lat, lon) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0)
/** Read points from GeoJSON, or from CSV with lat/lon columns (comma, semicolon or tab). */
export function parsePoints(text) {
  text = text.replace(/^\uFEFF/, '').trim()
  if (text[0] === '{' || text[0] === '[') {
    const j = JSON.parse(text)
    if (Array.isArray(j)) return j.map(p => ({ lat: +(p.lat ?? p.latitude), lon: +(p.lon ?? p.lng ?? p.longitude), name: p.name || p.nome }))
    return (j.features || [j]).filter(f => f.geometry?.type === 'Point').map(f => ({ lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1], name: f.properties?.name || f.properties?.nome || f.properties?.title }))
  }
  const rows = text.split(/\r?\n/), sep = [';', '\t', ','].find(s => rows[0].includes(s)) || ','
  const cells = l => (l.match(new RegExp(`("([^"]|"")*"|[^${sep}]*)(${sep}|$)`, 'g')) || []).map(c => c.replace(new RegExp(`${sep}$`), '').trim().replace(/^"|"$/g, '').replace(/""/g, '"'))
  const h = cells(rows[0]).map(x => x.toLowerCase()), col = r => h.findIndex(x => r.test(x)), num = s => +String(s ?? 'x').replace(',', '.')
  let a = col(/^(lat|latitud\w*|y)$/), o = col(/^(lon|lng|long|longitud\w*|x)$/), n = col(/^(name|nome|title|titolo|label)$/), body = rows.slice(1)
  if (a < 0 || o < 0) { a = 0; o = 1; n = 2; body = rows } // no header: lat, lon, name
  return body.map(cells).map(c => ({ lat: num(c[a] || 'x'), lon: num(c[o] || 'x'), name: c[n] })).filter(p => validCoord(p.lat, p.lon))
}
