"""Streets and gathering places of central Pordenone for the simulated traffic -> public/data/traffic.json.
Usage: build_traffic.py <overture geojsonl dir> <out dir>. Estimates only: no traffic count goes in.
Every street piece gets, per purpose, a weight that falls off with distance from the places that draw people."""
import sys, json, math, io, urllib.request, collections
import numpy as np
from PIL import Image
from shapely.geometry import shape, LineString
from shapely.ops import substring
SRC, OUT = sys.argv[1:3]
LON, LAT = 12.6601, 45.9564; BOX = (12.6446, 45.9456, 12.6756, 45.9672); EXAG = 1.25; M = 111320; K = M*math.cos(math.radians(LAT))
loc = lambda x, y: ((x-LON)*K, (y-LAT)*M); geo = lambda x, y: (LON+x/K, LAT+y/M); inb = lambda x, y: BOX[0] < x < BOX[2] and BOX[1] < y < BOX[3]
def rd(t):
    with open(f"{SRC}/{t}.geojsonl") as f:
        for l in f: yield json.loads(l)
Z = 12; tiles = {}
def dem(lon, lat):  # the same terrain the map shows, as in build_city.py
    fx = (lon+180)/360*2**Z*256; fy = (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**Z*256
    def px(i, j):
        k = (i//256, j//256)
        if k not in tiles: tiles[k] = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{k[0]}/{k[1]}.png").read())).convert("RGB")).astype(float)
        r, g, b = tiles[k][j % 256, i % 256]; return r*256+g+b/256-32768
    i, j = int(fx), int(fy); u, v = fx-i, fy-j
    return (px(i, j)*(1-u)*(1-v)+px(i+1, j)*u*(1-v)+px(i, j+1)*(1-u)*v+px(i+1, j+1)*u*v)*EXAG

# ---- what draws people. Purposes, in the order used by lib/traffic.js
PURPOSE = ["shop", "food", "drink", "work", "school", "culture", "park", "station", "home"]
CATS = {
 "shop": "fashion_and_apparel_store personal_or_beauty_service food_and_beverage_store hardware_home_and_garden_store shopping electronics_store flowers_and_gifts_store books_music_and_video_store specialty_store sporting_goods_store laundry_service personal_care_and_beauty_store pharmacy_and_drug_store second_hand_store arts_crafts_and_hobby_store animal_and_pet_store toys_and_games_store office_supply_store warehouse_club_store farmers_market department_store travel_service",
 "food": "restaurant casual_eatery fast_food_restaurant food_and_drink", "drink": "bar cafe coffee_shop non_alcoholic_beverage_venue winery music_venue",
 "work": "professional_service financial_service real_estate_service bank_or_credit_union attorney_or_law_firm legal_service design_service corporate_or_business_office media_service printing_service b2b_office_and_professional_service technical_service government_office b2b_service dental_clinic health_care hospital diagnostics_imaging_or_lab_service civic_organization primary_care_or_general_clinic labor_union police_station",
 "culture": "library museum theatre_venue movie_theater art_gallery cultural_center historic_site christian_place_of_worship"}
CAT = {c: k for k, v in CATS.items() for c in v.split()}; pull = collections.defaultdict(list)
for r in rd("place"):
    x, y = r["geometry"]["coordinates"]; p = r["properties"]; k = CAT.get(p.get("basic_category"))
    if k and p["confidence"] > .55 and p.get("operating_status") != "permanently_closed" and inb(x, y): pull[k].append((*loc(x, y), 1))
for t in ("building", "land_use", "infrastructure"):
    for r in rd(t):
        p = r["properties"]; c = p.get("class"); g = shape(r["geometry"]); q = g.representative_point()
        if not inb(q.x, q.y): continue
        xy = loc(q.x, q.y)
        if t == "land_use" and c in ("school", "kindergarten"): pull["school"].append((*xy, 1 if c == "school" else .35))
        elif t == "land_use" and c in ("park", "garden", "playground") and g.area*K*M > 1500: pull["park"].append((*xy, min(3, g.area*K*M/8000)))
        elif t == "infrastructure" and c in ("railway_station", "bus_station"): pull["station"].append((*xy, 1.6 if c == "railway_station" else 1))
        elif t == "building" and not p.get("is_underground") and p.get("subtype") in (None, "residential") and g.area*K*M > 60: pull["home"].append((*xy, min(6, g.area*K*M*(p.get("height") or 7)/3000)))
SIGMA = {"school": 70, "park": 90, "station": 110, "home": 40}; field = {}
for k in PURPOSE: a = np.array(pull[k]); field[k] = (a[:, :2], a[:, 2], SIGMA.get(k, 38))
def around(k, x, y): p, w, s = field[k]; d = ((p-(x, y))**2).sum(1); return float((w*np.exp(-d/(2*s*s))).sum())

# ---- the street network, cut at every junction
WALK = {"pedestrian": 1.7, "footway": 1, "sidewalk": 1, "path": .5, "cycleway": .35, "steps": .3, "residential": .75, "living_street": 1, "unclassified": .55, "tertiary": .7, "secondary": .6, "primary": .15, "service": .25}
CAR = {"primary": 7, "secondary": 3.4, "tertiary": 1.7, "unclassified": .5, "residential": .3, "living_street": .12, "service": .05}
SPEED = {"primary": 50, "secondary": 42, "tertiary": 38, "unclassified": 32, "residential": 28, "living_street": 14, "service": 14}
WIDTH = {"primary": 3, "secondary": 2, "tertiary": 1}  # drawn width, shared with src/traffic.js; 0 is a small street, 4 a place only for walking
nodes, nid, edges = [], {}, []; total = collections.Counter()
def node(c, x, y):
    if c not in nid: nid[c] = len(nodes); nodes.append([round(x*10), round(y*10)])
    return nid[c]
for r in rd("segment"):
    p = r["properties"]; cls, sub = p.get("class"), p.get("subclass"); co = r["geometry"]["coordinates"]
    if p.get("subtype") != "road" or not any(inb(*q) for q in co) or cls in ("track", "unknown", "motorway", "trunk") or sub in ("parking_aisle", "driveway"): continue
    foot, car, one = WALK.get(cls, 0), CAR.get(cls, 0), 0
    for a in p.get("access_restrictions") or []:
        w = a.get("when") or {}; mode = w.get("mode") or []; den = a["access_type"] == "denied"
        if a.get("between") and not w.get("heading"): continue
        if den and w.get("heading") and not w.get("vehicle") and (not mode or "motor_vehicle" in mode): one = 1 if w["heading"] == "backward" else -1
        elif den and not w.get("heading") and not w.get("vehicle") and not w.get("during"): car = 0 if not mode or "motor_vehicle" in mode or "vehicle" in mode else car; foot = 0 if not mode or "foot" in mode else foot
        elif not den and ("as_private" in (w.get("recognized") or []) or "as_permitted" in (w.get("recognized") or []) or "at_destination" in (w.get("using") or [])): car *= .1; foot *= .5
        elif not den and mode and not any(m in ("vehicle", "motor_vehicle", "car") for m in mode) and not w.get("heading") and a["access_type"] == "designated": car = 0
    if not foot and not car: continue
    g = LineString([loc(*q) for q in co]); cs = sorted(p["connectors"], key=lambda c: c["at"]); sp = [s["max_speed"]["value"] for s in p.get("speed_limits") or [] if s.get("max_speed")]
    for a, b in zip(cs, cs[1:]):
        if b["at"]-a["at"] < 1e-6: continue
        s = substring(g, a["at"], b["at"], normalized=True)
        if s.length < .5: continue
        q = s.simplify(.35); n = max(1, math.ceil(q.length/28)); pts = sorted({*(q.project(type(q.interpolate(0))(c)) for c in q.coords), *(q.length*i/n for i in range(n+1))})
        pts = [q.interpolate(d) for i, d in enumerate(pts) if i in (0, len(pts)-1) or d-pts[i-1] > .6]; m = s.interpolate(.5, normalized=True)
        if not inb(*geo(m.x, m.y)): continue
        flat = [v for c in pts for v in (round(c.x*10), round(c.y*10), round(dem(*geo(c.x, c.y))*10))]
        kd = WIDTH.get(cls, 0 if car else 4); w = []
        for k in PURPOSE:
            v = around(k, m.x, m.y); w.append(v); total[k] += v*s.length*foot
        # cars: through traffic by road type, plus streets near homes, schools and shops
        edges.append([node(a["connector_id"], *s.coords[0]), node(b["connector_id"], *s.coords[-1]), kd, one, round(min(SPEED.get(cls, 30), max(sp) if sp else 99)), round(car, 3), round(foot, 2), flat, w, s.length])
mx = [np.percentile([e[8][i] for e in edges], 97) for i in range(len(PURPOSE))]
for e in edges: e[8] = [min(99, round(v/m*70)) for v, m in zip(e[8], mx)]; e.pop()
json.dump({"at": [LON, LAT], "purposes": PURPOSE, "nodes": nodes, "edges": edges}, open(f"{OUT}/traffic.json", "w"), separators=(",", ":"))
km = lambda f: round(sum(math.dist(e[7][i:i+2], e[7][i+3:i+5]) for e in edges if f(e) for i in range(0, len(e[7])-3, 3))/1e4, 1)
print(len(nodes), "nodes", len(edges), "pieces", km(lambda e: e[5]), "km for cars", km(lambda e: e[6]), "km on foot", {k: len(v) for k, v in pull.items()})
