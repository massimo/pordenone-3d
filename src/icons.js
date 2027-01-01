const R = import.meta.glob('/node_modules/lucide-static/icons/{search,bus,calendar-days,landmark,utensils,coffee,bed-double,circle-parking,heart-pulse,trees,dumbbell,shopping-bag,info,map-pin,plus,locate-fixed,layers,sun,moon,x,chevron-left,box,train-front,music,drama,palette,book-open,baby,store,flag,clapperboard,trophy,trash-2,share-2,external-link,route,phone,upload,crosshair,bookmark,bookmark-check,calendar-plus,calendar-range,chevron-right,bell,pill,sunset,car,play,pause,info}.svg', { query: '?raw', import: 'default', eager: true })
export const icon = n => { const s = R[`/node_modules/lucide-static/icons/${n}.svg`]; return s.slice(s.indexOf('<svg')).replace(/\s(width|height)="24"/g, '').replace('<svg', '<svg aria-hidden="true"') }
// category -> [icon, colour]
export const CATS = {
  events: ['calendar-days', '#e0452f'], bus: ['bus', '#1f63d1'], culture: ['landmark', '#8a4fbf'], food: ['utensils', '#d9642a'], drink: ['coffee', '#8a5a3c'], parking: ['circle-parking', '#2b7de0'], stay: ['bed-double', '#2f8f9d'],
  health: ['heart-pulse', '#cf3657'], nature: ['trees', '#3c8b4b'], sport: ['dumbbell', '#5a7d1e'], shop: ['shopping-bag', '#b5437f'], transport: ['train-front', '#4a5a6a'], service: ['info', '#56707a'], mine: ['map-pin', '#0f7a80'],
}
export const EV = { art: 'palette', culture: 'landmark', stage: 'drama', music: 'music', family: 'baby', books: 'book-open', fair: 'store', tradition: 'flag', film: 'clapperboard', sport: 'trophy' }
const svgImg = (s, w, h) => new Promise((ok, no) => { const i = new Image(w, h); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/svg+xml,' + encodeURIComponent(s) })
const inner = n => icon(n).replace(/^<svg[^>]*>/, '').replace('</svg>', '')
const raster = async (svg, w, h) => { const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const x = c.getContext('2d'); x.drawImage(await svgImg(svg, w * 2, h * 2), 0, 0, w * 2, h * 2); return x.getImageData(0, 0, w * 2, h * 2) }
const disc = (n, col, r = 13) => `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 32 32"><circle cx="16" cy="16.8" r="${r + 1.4}" fill="#0003"/><circle cx="16" cy="16" r="${r + 1}" fill="#fff"/><circle cx="16" cy="16" r="${r - .6}" fill="${col}"/><g transform="translate(8.8 8.8) scale(.6)" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${inner(n)}</g></svg>`
const pin = (n, col) => `<svg xmlns="http://www.w3.org/2000/svg" width="88" height="108" viewBox="0 0 44 54"><ellipse cx="22" cy="51" rx="7" ry="2.4" fill="#0004"/><path d="M22 51C16 41 4 34 4 20a18 18 0 0 1 36 0c0 14-12 21-18 31z" fill="${col}" stroke="#fff" stroke-width="2.6"/><g transform="translate(11.8 9.8) scale(.85)" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round">${inner(n)}</g></svg>`
export const USER_COLORS = ['#0f7a80', '#e0452f', '#1f63d1', '#3c8b4b', '#8a4fbf', '#c78a12']
const jobs = [
  ...Object.entries(CATS).map(([k, [n, c]]) => ['c-' + k, disc(n, c), 32, 32]), ...Object.entries(EV).map(([k, n]) => ['e-' + k, pin(n, CATS.events[1]), 44, 54]),
  ['f-1', pin('pill', '#1f8a4c'), 44, 54], ['f-0', pin('pill', '#5f8f74'), 44, 54],
  ...USER_COLORS.map((c, i) => ['u-' + i, pin('map-pin', c), 44, 54]),
  ['stop', `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24"><rect x="2" y="2" width="20" height="20" rx="6" fill="#fff"/><rect x="3.6" y="3.6" width="16.8" height="16.8" rx="4.6" fill="#1f63d1"/><g transform="translate(6 6) scale(.5)" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${inner('bus')}</g></svg>`, 24, 24],
]
export const images = Promise.all(jobs.map(async ([id, s, w, h]) => [id, await raster(s, w, h)]))
/** Route number badge shown above a bus. */
const badgeCache = {}
export function badge(no, color, live) {
  const id = `b-${no}-${color}-${live ? 1 : 0}`; if (badgeCache[id]) return [id, badgeCache[id]]
  const c = document.createElement('canvas'), x = c.getContext('2d'), f = '700 26px "Figtree Variable",system-ui,sans-serif'; x.font = f
  const w = Math.ceil(x.measureText(no).width) + 34, W = Math.max(w, 52); c.width = W + 8; c.height = 62; x.font = f
  x.lineWidth = 4; x.fillStyle = live ? color : '#fff'; x.strokeStyle = live ? '#fff' : color
  if (!live) x.setLineDash([7, 5])
  x.beginPath(); x.roundRect(4, 4, W, 42, 14); x.fill(); x.stroke(); x.setLineDash([]); x.beginPath(); x.moveTo(W / 2 - 4, 45); x.lineTo(W / 2 + 4, 57); x.lineTo(W / 2 + 12, 45); x.fillStyle = live ? '#fff' : color; x.fill()
  x.fillStyle = live ? '#fff' : '#26413d'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(no, W / 2 + 4, 26)
  return [id, badgeCache[id] = x.getImageData(0, 0, c.width, c.height)]
}
