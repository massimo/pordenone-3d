import f5 from '@fontsource/figtree/files/figtree-latin-500-normal.woff2?url'
import f7 from '@fontsource/figtree/files/figtree-latin-700-normal.woff2?url'
const DAY = { bg: '#e6ece1', urban: '#e9e9e4', farm: '#e3ebd6', vine: '#d8e4c0', grass: '#d3e5bf', park: '#bfdda6', garden: '#cfe3ba', wood: '#aecf9b', scrub: '#c3d9ac', wetland: '#c5dccf', gravel: '#e4e1d7', pitch: '#a9d49b', play: '#d9e3b4', plaza: '#f2ede4', industry: '#e1e0e4', civic: '#ece4da', cemetery: '#cbdcc0', military: '#dedcd0',
  water: '#7cc3d3', waterE: '#5fb0c3', pool: '#8fdcea', road: '#ffffff', big: '#fff3d6', case: '#cdd3cb', path: '#c9b79d', rail: '#a7adab', home: '#f7f5f0', civicB: '#f0b49c', work: '#dfe3e6', tree: '#86b873', ink: '#26413d', halo: '#ffffffd9', soft: '#5e7672', waterInk: '#1f6f85', border: '#0f5c63', sky: '#9ccfe3', hor: '#eef4ee', shade: '#47635a', light: '#ffffff' }
const NIGHT = { bg: '#14262a', urban: '#182b30', farm: '#152a2a', vine: '#172e2a', grass: '#17312b', park: '#1a3b30', garden: '#18342d', wood: '#133029', scrub: '#16322a', wetland: '#15323a', gravel: '#1e2f33', pitch: '#1c4234', play: '#20392f', plaza: '#24383c', industry: '#1b2d34', civic: '#22343a', cemetery: '#19332d', military: '#1c2c30',
  water: '#0c4a5e', waterE: '#0f5d74', pool: '#1a7f95', road: '#36505a', big: '#5a6a68', case: '#0f1e22', path: '#4a5a58', rail: '#4d626a', home: '#3a5058', civicB: '#c98a5e', work: '#33464f', tree: '#24523f', ink: '#e4f0ec', halo: '#10211fd9', soft: '#9bb5b0', waterInk: '#7cc7da', border: '#7cc7c4', sky: '#0b1b2b', hor: '#1d3a44', shade: '#04100f', light: '#bcd6e8' }
const DUSK = { bg: '#4a4c60', urban: '#505066', farm: '#52554f', vine: '#4f5750', grass: '#4c5b53', park: '#496352', garden: '#4d5f53', wood: '#3f564b', scrub: '#485a50', wetland: '#485c66', gravel: '#5e5a66', pitch: '#527059', play: '#5c6856', plaza: '#6b6170', industry: '#4f5068', civic: '#5d5466', cemetery: '#4c5d55', military: '#55545f',
  water: '#6b7fae', waterE: '#8a90bb', pool: '#7fb0cc', road: '#857d92', big: '#b0917f', case: '#3d3e50', path: '#857782', rail: '#767489', home: '#8f8392', civicB: '#a98a88', work: '#8d8799', tree: '#4f6b5a', ink: '#fff1e6', halo: '#2e2b3cd9', soft: '#dccdd2', waterInk: '#cfd9ff', border: '#e7b79c', sky: '#4c5b93', hor: '#f0a078', shade: '#26263a', light: '#f2c9b4' }
const PAL = { day: DAY, dusk: DUSK, night: NIGHT }
const z = (...a) => ['interpolate', ['exponential', 1.6], ['zoom'], ...a]
const k = (...v) => ['match', ['get', 'k'], v, true, false]

export function makeStyle(mode) {
  const c = PAL[mode], dark = mode !== 'day', src = 'base'
  const line = (id, layer, filter, color, width, o = {}) => ({ id, type: 'line', source: src, 'source-layer': layer, filter, minzoom: o.min || 0, layout: { 'line-cap': o.cap || 'round', 'line-join': 'round' }, paint: { 'line-color': color, 'line-width': width, ...(o.dash && { 'line-dasharray': o.dash }), ...(o.op && { 'line-opacity': o.op }) } })
  const roads = [['service', 14, z(14, .6, 18, 9)], ['street', 12, z(12, .5, 15, 3.5, 18, 17)], ['tertiary', 10, z(10, .6, 14, 4, 18, 21)], ['secondary', 9, z(9, .7, 14, 5, 18, 24)], ['primary', 8, z(8, .8, 14, 6, 18, 27)], ['trunk', 8, z(8, 1, 14, 6.5, 18, 28)], ['motorway', 7, z(7, 1.2, 14, 8, 18, 34)]]
  const grow = w => ['interpolate', ['exponential', 1.6], ['zoom'], ...w.slice(3).map((v, i) => i % 2 ? v * 1.12 + 1.4 : v)]
  const label = (id, layer, o) => ({ id, type: 'symbol', source: src, 'source-layer': layer, minzoom: o.min || 0, ...(o.max && { maxzoom: o.max }), ...(o.filter && { filter: o.filter }), layout: { 'text-field': o.text || ['get', 'n'], 'text-font': [o.bold ? 'FigBold' : 'FigMed'], 'text-size': o.size, ...(o.line && { 'symbol-placement': 'line', 'symbol-spacing': 320 }), 'text-max-width': 8, 'text-padding': 6, ...o.layout }, paint: { 'text-color': o.color || c.soft, 'text-halo-color': c.halo, 'text-halo-width': 1.6 } })
  const lk = Object.keys(DAY).filter(x => ['urban', 'farm', 'vine', 'grass', 'park', 'garden', 'wood', 'scrub', 'wetland', 'gravel', 'pitch', 'play', 'plaza', 'industry', 'civic', 'cemetery', 'military'].includes(x))
  const order = ['urban', 'industry', 'military', 'farm', 'vine', 'grass', 'scrub', 'wood', 'wetland', 'gravel', 'civic', 'park', 'garden', 'cemetery', 'plaza', 'pitch', 'play']
  return {
    version: 8, 'font-faces': { FigMed: f5, FigBold: f7 },
    sources: {
      base: { type: 'vector', url: `pmtiles://${location.origin}/data/basemap.pmtiles`, attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank">© OpenStreetMap</a>, <a href="https://overturemaps.org" target="_blank">Overture</a>, <a href="https://proxy.busone.app" target="_blank">BusOne</a> / TPL FVG, <a href="https://registry.opendata.aws/terrain-tiles/" target="_blank">Terrain Tiles</a>' },
      dem: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, encoding: 'terrarium', maxzoom: 12 },
      dem2: { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], tileSize: 256, encoding: 'terrarium', maxzoom: 12 },
    },
    terrain: { source: 'dem', exaggeration: 1.25 },
    sky: { 'sky-color': c.sky, 'horizon-color': c.hor, 'fog-color': c.hor, 'sky-horizon-blend': .7, 'horizon-fog-blend': .6, 'fog-ground-blend': .75 },
    light: { anchor: 'map', position: [1.3, 215, 42], color: c.light, intensity: dark ? .28 : .34 },
    layers: [
      { id: 'bg', type: 'background', paint: { 'background-color': c.bg } },
      { id: 'land', type: 'fill', source: src, 'source-layer': 'land', layout: { 'fill-sort-key': ['index-of', ['get', 'k'], ['literal', order]] }, paint: { 'fill-color': ['match', ['get', 'k'], ...lk.flatMap(x => [x, c[x]]), c.bg], 'fill-antialias': false } },
      { id: 'hill', type: 'hillshade', source: 'dem2', maxzoom: 15, paint: { 'hillshade-exaggeration': .38, 'hillshade-shadow-color': c.shade, 'hillshade-highlight-color': dark ? '#3c5a5e' : '#ffffff', 'hillshade-accent-color': c.shade } },
      line('waterline', 'waterline', k('river', 'canal', 'stream', 'ditch', 'drain'), c.water, ['interpolate', ['exponential', 1.6], ['zoom'], 9, ['match', ['get', 'k'], 'river', 1.2, .3], 17, ['match', ['get', 'k'], 'river', 14, 'canal', 7, 3]]),
      { id: 'water', type: 'fill', source: src, 'source-layer': 'water', paint: { 'fill-color': ['match', ['get', 'k'], 'pool', c.pool, c.water], 'fill-outline-color': c.waterE } },
      { id: 'comuni', type: 'line', source: src, 'source-layer': 'comune', filter: ['has', 'near'], maxzoom: 14.5, paint: { 'line-color': c.border, 'line-opacity': .42, 'line-width': 1.2, 'line-dasharray': [3, 2] } },
      line('path', 'road', k('path', 'track', 'cycle'), ['match', ['get', 'k'], 'cycle', dark ? '#3f7d78' : '#7fb8a4', c.path], z(13, .6, 18, 3), { min: 13.5, dash: [2, 1.4], cap: 'butt' }),
      line('walk', 'road', k('walk'), c.plaza, z(13, 1, 18, 14), { min: 13 }),
      ...roads.map(([n, m, w]) => line(n + '-c', 'road', ['all', k(n), ['!', ['has', 't']]], c.case, grow(w), { min: Math.max(m, 11) })),
      ...roads.map(([n, m, w]) => line(n, 'road', ['all', k(n), ['!', ['has', 't']]], ['motorway', 'trunk', 'primary'].includes(n) ? c.big : c.road, w, { min: m })),
      line('rail', 'rail', true, c.rail, z(9, .8, 17, 4)),
      line('rail2', 'rail', true, c.road, z(12, .4, 17, 2.4), { min: 12, dash: [4, 4], cap: 'butt' }),
      { id: 'shadow', type: 'fill', source: src, 'source-layer': 'shadow', minzoom: 13, paint: { 'fill-color': mode === 'day' ? '#1f3350' : '#15152b', 'fill-opacity': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.3, mode === 'day' ? .2 : mode === 'dusk' ? .24 : .12], 'fill-antialias': false } },
      { id: 'tree', type: 'fill-extrusion', source: src, 'source-layer': 'tree', minzoom: 15, filter: ['!', ['has', 'c']], paint: { 'fill-extrusion-color': c.tree, 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': .92 } },
      // Layers ending in -c are the simple version of the detailed centre, shown until (or unless) the detailed one is there.
      { id: 'tree-c', type: 'fill-extrusion', source: src, 'source-layer': 'tree', minzoom: 15, filter: ['has', 'c'], paint: { 'fill-extrusion-color': c.tree, 'fill-extrusion-base': ['get', 'b'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': .92 } },
      ...['building', 'building-c'].map(id => ({ id, type: 'fill-extrusion', source: src, 'source-layer': 'building', minzoom: 13, filter: id === 'building' ? ['!', ['has', 'c']] : ['has', 'c'], paint: {
        'fill-extrusion-color': ['match', ['get', 'k'], 'civic', c.civicB, 'work', c.work, c.home],
        'fill-extrusion-height': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.2, ['get', 'h']], 'fill-extrusion-base': ['interpolate', ['linear'], ['zoom'], 13, 0, 14.2, ['coalesce', ['get', 'b'], 0]], 'fill-extrusion-opacity': .96, 'fill-extrusion-vertical-gradient': true } })),
      label('l-road', 'road', { min: 14, line: true, size: z(14, 10, 18, 14), filter: ['has', 'n'], layout: { 'text-max-angle': 32 } }),
      label('l-river', 'waterline', { min: 12, line: true, size: 12, color: c.waterInk, filter: ['all', ['has', 'n'], k('river', 'stream', 'canal')] }),
      label('l-water', 'water', { min: 13, size: 12, color: c.waterInk, filter: ['has', 'n'] }),
      label('l-park', 'land', { min: 15, size: 12, color: dark ? '#8fcaa0' : '#3f7a45', filter: ['has', 'n'] }),
      label('l-peak', 'peak', { min: 10, size: 11, text: ['concat', '▲ ', ['get', 'n'], ['case', ['has', 'ele'], ['concat', '\n', ['to-string', ['get', 'ele']], ' m'], '']] }),
      label('l-build', 'building', { min: 16.3, size: 11.5, color: c.ink, filter: ['all', ['has', 'n'], ['==', ['get', 'k'], 'civic']] }),
    ],
  }
}
