const D = {
  search: ['Cerca luoghi, fermate, eventi', 'Search places, stops, events'], events: ['Eventi', 'Events'], bus: ['Autobus', 'Buses'], mine: ['I miei luoghi', 'My places'],
  culture: ['Cultura', 'Culture'], food: ['Mangiare', 'Food'], drink: ['Caffè e bar', 'Cafés and bars'], stay: ['Dormire', 'Stay'], parking: ['Parcheggi', 'Parking'], health: ['Salute', 'Health'],
  nature: ['Natura', 'Nature'], sport: ['Sport', 'Sport'], shop: ['Negozi', 'Shops'], service: ['Servizi', 'Services'], transport: ['Stazioni', 'Stations'],
  today: ['Oggi', 'Today'], weekend: ['Weekend', 'Weekend'], month: ['30 giorni', '30 days'], all: ['Tutti', 'All'],
  running: ['In corso', 'On now'], coming: ['In arrivo', 'Coming up'], until: ['fino al', 'until'], approx: ['periodo indicativo', 'approximate dates'], noVenue: ['Luogo da confermare', 'Venue to be confirmed'],
  noEvents: ['Nessun evento in queste date.', 'No events on these dates.'], openPage: ['Pagina dell’evento', 'Event page'], alsoHere: ['Altri eventi qui', 'Also at this venue'],
  live: ['In diretta', 'Live'], sched: ['Da orario', 'From timetable'], liveOff: ['Posizioni in diretta non disponibili: mostro quelle previste dall’orario.', 'Live positions are unavailable, so buses are shown where the timetable expects them.'],
  liveNone: ['Nessun autobus in diretta in zona ora: mostro quelli previsti dall’orario.', 'No live buses in the area right now, so buses are shown where the timetable expects them.'],
  noDep1: ['Nessun autobus di questa linea in viaggio ora.', 'No buses on this line right now.'],
  noToday: ['Oggi nessun servizio', 'No service today'], nextDep: ['Prossima partenza', 'Next departure'], from: ['da', 'from'], todayAt: ['oggi', 'today'],
  noService: ['Nessun autobus in servizio in zona in questo momento.', 'No buses are running in the area right now.'],
  liveN: ['autobus in diretta', 'live buses'], schedN: ['previsti da orario', 'from the timetable'], nearStops: ['Fermate vicine al centro mappa', 'Stops near the map centre'], lines: ['Linee', 'Lines'], next: ['Prossime partenze', 'Next departures'],
  noDep: ['Nessuna partenza prevista.', 'No departures scheduled.'], nextStop: ['Prossima fermata', 'Next stop'], follow: ['Segui', 'Follow'], following: ['Stai seguendo', 'Following'], tomorrow: ['domani', 'tomorrow'],
  now: ['ora', 'now'], late: ['in ritardo', 'late'], early: ['in anticipo', 'early'], onTime: ['in orario', 'on time'], expired: ['L’orario caricato è scaduto: serve un file aggiornato.', 'The loaded timetable has expired: a new file is needed.'],
  add: ['Aggiungi un punto', 'Add a point'], lat: ['Latitudine', 'Latitude'], lon: ['Longitudine', 'Longitude'], name: ['Nome', 'Name'], save: ['Aggiungi alla mappa', 'Add to map'], useCentre: ['Usa il centro della mappa', 'Use the map centre'],
  importF: ['Importa CSV o GeoJSON', 'Import CSV or GeoJSON'], mineHint: ['Inserisci le coordinate, oppure tieni premuto sulla mappa. I punti restano salvati su questo dispositivo.', 'Enter coordinates, or press and hold on the map. Points are saved on this device.'],
  badCoord: ['Coordinate non valide', 'Those coordinates are not valid'], added: ['Punto aggiunto', 'Point added'], imported: ['punti importati', 'points imported'], importBad: ['Non ho trovato coordinate nel file', 'No coordinates found in that file'],
  share: ['Condividi', 'Share'], copied: ['Link copiato', 'Link copied'], del: ['Elimina', 'Delete'], site: ['Sito', 'Website'], call: ['Chiama', 'Call'], route: ['Indicazioni', 'Directions'], unnamed: ['Punto', 'Point'],
  tilt: ['Vista 3D o dall’alto', '3D or top view'], locate: ['La mia posizione', 'My location'], theme: ['Giorno o notte', 'Day or night'], noLoc: ['Posizione non disponibile', 'Location unavailable'], nothing: ['Nessun risultato', 'No results'], comuni: ['Comuni', 'Towns'], back: ['Indietro', 'Back'], source: ['Fonte', 'Source'],
  art: ['Mostre', 'Exhibitions'], stage: ['Teatro', 'Theatre'], music: ['Musica', 'Music'], family: ['Famiglie', 'Family'], books: ['Incontri e libri', 'Talks and books'], fair: ['Fiere', 'Fairs'], tradition: ['Tradizioni', 'Traditions'], film: ['Cinema', 'Film'],
}
export let lang = globalThis.localStorage?.lang || (navigator.language?.startsWith('it') ? 'it' : 'en')
export const setLang = l => { lang = localStorage.lang = l; document.documentElement.lang = l }
export const t = k => (D[k] || [k, k])[lang === 'it' ? 0 : 1]
