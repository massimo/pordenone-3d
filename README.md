# Pordenone 3D

Mobile-first 3D map of Pordenone and 19 nearby comuni: events, live buses, stops, places and your own points.

    npm install
    npm run dev      # http://localhost:5173
    npm test
    npm run build

## Where things come from

| What | Source | Refresh |
|---|---|---|
| Buildings, roads, land, places | Overture Maps, includes OpenStreetMap | by hand, see below |
| Mountains | AWS Terrain Tiles, loaded by the browser | none needed |
| Stops, timetable, routes | TPL FVG GTFS from BusOne | weekly, GitHub Action |
| Live buses and delays | BusOne GTFS-realtime through `api/vehicles.js` | every 10 seconds |
| Events | Pordenone City Experience, `scripts/update-events.mjs` | daily, GitHub Action |

BusOne data is free for personal and nonprofit use with attribution. Other organisations need written consent, and commercial use needs an agreement. Set `BUSONE_CLIENT` and `BUSONE_USE` in the hosting settings to identify the app.

## Plot things by latitude and longitude

- In the app: the red + button, a long press on the map, or a CSV or GeoJSON import.
- By link: `/?p=45.9564,12.6601,Name`
- From code: `mappa.add({ lat: 45.9564, lon: 12.6601, name: 'Name', color: 1 })`

These points are stored in the visitor's browser only.

## Saved events and calendar

Saved events live in the visitor's browser. `api/ics.js` serves a calendar file with the chosen reminder (`/api/ics?id=miro&day=2027-02-06&r=eve`). Events whose dates are still approximate have no calendar file.

## Address search

`public/data/addresses.json` holds streets, house numbers and localities from OpenStreetMap for the 20 comuni, within the area the map covers (© OpenStreetMap contributors, [ODbL](https://opendatacommons.org/licenses/odbl/)). The search runs in the browser (`src/address.js`). The GitHub Action refreshes the file on the first day of each month with `scripts/update-addresses.mjs`, through the Overpass API.

## Pharmacies on duty

`scripts/update-pharmacies.mjs` runs daily. It downloads the [duty rota and extra openings](https://www.farmaciecomunalifvg.it/) PDFs, reads them with `data-pipeline/read_pharmacies.py` (needs `pdfplumber`) and writes `public/data/pharmacies.json`. If the layout changes, it keeps the old file and the job fails. The rota covers one year, so a new PDF is needed every January.

## Opening hours

`scripts/update-hours.mjs` copies opening hours from OpenStreetMap every Tuesday (`.github/workflows/hours.yml`) into `public/data/hours.json`. `lib/hours.js` reads them, works out open or closed, and matches them to our places by name and distance. Shops and services that only OpenStreetMap has are added to the map. Google's hours must not be stored, so each place links to Google Maps instead.

## Wikipedia

`data-pipeline/wiki-places.json` says which article belongs to which place, checked by hand. `scripts/update-wikipedia.mjs` runs weekly and writes summaries (CC BY-SA 4.0) and photos (each with its own licence and author) to `public/data/wiki.json`.

## Detailed centre

`public/data/city.bin` holds central Pordenone as a 3D mesh: pitched roofs, wall colours, trees and six landmarks (Duomo, its bell tower, the town hall loggia, San Giorgio, Teatro Verdi, the former San Francesco convent). `src/city.js` draws it with day, dusk or night light.

- Outlines and most heights are open map data. Roof shapes and colours are estimates, because the data hardly has any.
- Landmarks (`data-pipeline/landmarks.py`) use real outlines and published descriptions. Only the Duomo bell tower's height (79.47 m) is a documented figure; most other measures, such as San Giorgio's 52 m, are estimates.
- If the map is slow while moving, the app first drops the detailed trees, then the whole layer, for that session. Add `?hq` to the address to switch this off.

Rebuild it before the tiles, which need its shadows: `python3 data-pipeline/build_city.py <overture dir> <work dir> public/data`.

## Simulated cars and people

Off by default, behind the car button. `lib/traffic.js` estimates how busy the centre is for a date and hour; `src/traffic.js` moves the figures; `src/simui.js` is the control panel.

- **Estimates, not counts.** The hourly curves are assumptions. Real inputs: road types, shops, bars and schools (`public/data/traffic.json`), the 2026-27 school calendar, the Wednesday and Saturday market, listed events and bus timetables. Event listings have no hours, so evening events are assumed to start around 20:30.
- The number of figures shows relative activity. They only live near the view, and are drawn larger than life so they can be seen.
- On a slow phone the app draws fewer figures, less often. `?hq` switches that off.
- `BREAKS` in `lib/traffic.js` needs the new school calendar every year.

Rebuild the streets: `python3 data-pipeline/build_traffic.py <overture dir> public/data`.

## Rebuild the map

    pip install pyarrow shapely tippecanoe
    mkdir -p /tmp/ov && python3 data-pipeline/fetch_overture.py /tmp/ov
    python3 data-pipeline/build_tiles.py /tmp/ov /tmp/work public/data

To use measured building heights, put `data-pipeline/measured_heights.json` (`{"overture id": metres above ground}`) in place before `build_tiles.py`.
