// Known venues -> [label, lon, lat]. Coordinates come from OpenStreetMap / Overture.
export const VENUES = {
  verdi: ['Teatro Comunale Giuseppe Verdi', 12.66105, 45.95745],
  bertoia: ['Galleria Harry Bertoia', 12.65994, 45.95458],
  fumetto: ['Palazzo del Fumetto', 12.66623, 45.957],
  civico: ["Museo Civico d'Arte", 12.66021, 45.95464],
  mutilato: ['Casa del Mutilato', 12.65995, 45.95905],
  biblioteca: ['Biblioteca Civica', 12.6603, 45.95855],
  scienze: ['Museo Silvia Zenari', 12.66133, 45.95531],
  archeologico: ['Museo Archeologico, Castello di Torre', 12.68254, 45.96832],
  sanfrancesco: ['Ex Convento di San Francesco', 12.6613, 45.9559],
  zanussi: ['Casa Zanussi, Galleria Sagittaria', 12.6583, 45.96616],
  cinemazero: ['Cinemazero', 12.65711, 45.96317],
  concordia: ['Auditorium Concordia', 12.66029, 45.96645],
  sanvalentino: ['Parco San Valentino', 12.66364, 45.96539],
  duomo: ['Duomo di San Marco', 12.6604, 45.95445],
  xxsettembre: ['Piazza XX Settembre', 12.6599, 45.9579],
  municipio: ['Municipio di Pordenone', 12.66005, 45.95445],
  immaginario: ['Immaginario Scientifico', 12.68487, 45.9671],
  mirs: ['MIRS, Pasiano di Pordenone', 12.62677, 45.84995],
  fiera: ['Fiera di Pordenone', 12.65629, 45.94905],
  lupieri: ['Centro sportivo A. Lupieri', 12.67101, 45.94357],
  sacrocuore: ['Parrocchia Sacro Cuore', 12.65568, 45.973],
  ragazzoni: ['Palazzo Ragazzoni, Sacile', 12.50388, 45.95506],
  fanciullo: ['Villaggio del Fanciullo', 12.63839, 45.99081],
  grazie: ['Santuario della Madonna delle Grazie', 12.65919, 45.94851],
  vallenoncello: ['Polisportivo Vallenoncello', 12.63985, 45.92881],
  seminario: ['Seminario Diocesano', 12.677, 45.95652],
  novembre: ['Parco IV Novembre', 12.65756, 45.95428],
}
// Text found on source pages -> venue key. First match wins.
const RULES = [
  [/teatro\s+(comunale\s+)?(giuseppe\s+)?verdi|al verdi\b/i, 'verdi'], [/bertoia/i, 'bertoia'], [/fumetto|paff/i, 'fumetto'],
  [/museo civico d.arte|ricchieri/i, 'civico'], [/mutilato/i, 'mutilato'], [/biblioteca civica/i, 'biblioteca'],
  [/zenari|museo.*(scienze|storia naturale)/i, 'scienze'], [/archeologico|castello di torre/i, 'archeologico'],
  [/convento.*san francesco|san francesco.*(convento|chiostro)/i, 'sanfrancesco'], [/zanussi|sagittaria/i, 'zanussi'],
  [/cinemazero/i, 'cinemazero'], [/concordia/i, 'concordia'], [/san valentino/i, 'sanvalentino'], [/duomo|campanile/i, 'duomo'],
  [/xx settembre/i, 'xxsettembre'], [/immaginario scientifico/i, 'immaginario'], [/\bmirs\b|parco dei molini/i, 'mirs'], [/sacro cuore/i, 'sacrocuore'], [/ragazzoni/i, 'ragazzoni'], [/villaggio del fanciullo/i, 'fanciullo'], [/madonna delle grazie/i, 'grazie'], [/vallenoncello/i, 'vallenoncello'], [/seminario diocesano/i, 'seminario'],
  [/fiera (di )?pordenone|pordenone fiere|quartiere fieristico|viale treviso/i, 'fiera'], [/lupieri/i, 'lupieri'], [/iv novembre/i, 'novembre'], [/municipio/i, 'municipio'],
]
export const matchVenue = t => (RULES.find(([r]) => r.test(t || '')) || [])[1] || ''

// Listed without a venue at the source, but placed by press coverage of the 2027 programme
// (sbircialanotizia.it, 28 December 2026). Remove a line once the source names the venue.
export const PRESS = { qotsa: 'sanvalentino', 'billy-idol': 'sanvalentino', santana: 'sanvalentino', 'music-village': 'novembre', 'docs-fest': 'cinemazero', 'inaugurazione-2027': 'fiera' }
