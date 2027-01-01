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

## Rebuild the map

    pip install pyarrow shapely tippecanoe
    mkdir -p /tmp/ov && python3 data-pipeline/fetch_overture.py /tmp/ov
    python3 data-pipeline/build_tiles.py /tmp/ov /tmp/work public/data

To use measured building heights, put `data-pipeline/measured_heights.json` (`{"overture id": metres above ground}`) in place before `build_tiles.py`.
