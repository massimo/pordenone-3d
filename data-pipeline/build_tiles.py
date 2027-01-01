"""Overture GeoJSONL -> trimmed layers -> one PMTiles basemap + POIs + comuni labels."""
import json, sys, os, subprocess, math, re, collections
from shapely.geometry import shape, mapping, Point
from shapely import prepare
SRC, WORK, OUT = sys.argv[1:4]
os.makedirs(WORK, exist_ok=True); os.makedirs(OUT, exist_ok=True)
W,S,E,N = 12.44,45.83,12.93,46.10
MLAT = 111320; MLON = 111320*math.cos(math.radians(45.96))
def rd(t):
    with open(f"{SRC}/{t}.geojsonl") as f:
        for l in f: yield json.loads(l)
def name(p): return (p.get("names") or {}).get("primary")
files = {}
def put(layer, props, geom, minz=None):
    f = files.get(layer) or files.setdefault(layer, open(f"{WORK}/{layer}.geojsonl","w"))
    o = {"type":"Feature","properties":{k:v for k,v in props.items() if v is not None},"geometry":geom}
    if minz is not None: o["tippecanoe"]={"minzoom":minz}
    f.write(json.dumps(o,separators=(",",":"))+"\n")

# Optional measured heights (for example from regional LiDAR): {overture building id: metres above ground}
HF = os.path.join(os.path.dirname(os.path.abspath(__file__)), "measured_heights.json")
MEASURED = json.load(open(HF)) if os.path.exists(HF) else {}

# The detailed centre from build_city.py, when it has been run: these buildings and trees get c=1, so the app can swap them for the mesh
CF = f"{WORK}/city.json"; CITY = json.load(open(CF)) if os.path.exists(CF) else None
CIDS = set(CITY["ids"]) if CITY else set(); CB = CITY["box"] if CITY else (0,0,0,0)
if CITY:
    for g in CITY["shadow"]: put("shadow",{},{"type":"Polygon","coordinates":g},13)

# --- buildings -------------------------------------------------------------
TYPE_H = {"hut":3,"shed":3,"garage":3,"garages":3,"roof":4,"greenhouse":4,"farm_auxiliary":5,"industrial":8,"warehouse":8,"house":7,"detached":7,"apartments":13,"church":14,"chapel":7,"school":9}
CHURCH = re.compile(r"\b(chiesa|duomo|santuario|parrocchia)", re.I)
for r in rd("building"):
    p = r["properties"]
    if p.get("is_underground"): continue
    g = shape(r["geometry"]); area = g.area*MLAT*MLON
    if area < 12: continue
    h, est, n = MEASURED.get(p["id"]) or p.get("height"), 0, name(p)
    if not h:
        est = 1
        h = (p["num_floors"]*3.1 if p.get("num_floors") else None) or TYPE_H.get(p.get("class")) or (14 if n and CHURCH.search(n) else None) \
            or (3 if area<40 else 6.5 if area<400 else 8)
    kind = "civic" if p.get("subtype") in ("civic","education","religious","entertainment","medical") or (n and re.search(r"chiesa|duomo|campanile|municipio|teatro|museo|palazzo|biblioteca|castello|convento",n,re.I)) \
        else "work" if p.get("subtype") in ("industrial","commercial","agricultural") or (area>1800 and h<13) else "home"
    base = p.get("min_height") or 0
    put("building", {"h":round(h,1),"b":round(base,1) or None,"k":kind,"n":n,"e":est or None,"c":1 if p["id"] in CIDS else None}, r["geometry"], 13 if area>90 or h>9 else 14)

# --- ground ----------------------------------------------------------------
LU = {"park":"park","garden":"garden","dog_park":"park","recreation_ground":"park","playground":"play","pitch":"pitch","track":"pitch","golf":"park","golf_course":"park","stadium":"pitch",
 "farmland":"farm","meadow":"grass","grass":"grass","vineyard":"vine","orchard":"vine","allotments":"garden","cemetery":"cemetery","residential":"urban","industrial":"industry","works":"industry",
 "commercial":"industry","retail":"industry","pedestrian":"plaza","plaza":"plaza","school":"civic","hospital":"civic","university":"civic","military":"military","nature_reserve":None}
for r in rd("land_use"):
    p=r["properties"]; k=LU.get(p.get("class"))
    if k and "Polygon" in r["geometry"]["type"]:
        put("land",{"k":k,"n":name(p) if k in("park","plaza") else None},r["geometry"], {"urban":9,"farm":11,"industry":10,"vine":11}.get(k,12))
trees=[]
for r in rd("land"):
    p=r["properties"]; c=p.get("class"); g=r["geometry"]
    if "Polygon" in g["type"]:
        k={"forest":"wood","wood":"wood","scrub":"scrub","shrubbery":"scrub","heath":"scrub","grassland":"grass","grass":"grass","wetland":"wetland","shingle":"gravel","scree":"gravel","bare_rock":"gravel","beach":"gravel"}.get(c)
        if k: put("land",{"k":k},g,8 if k=="wood" else 10)
    elif c=="tree": trees.append(g["coordinates"])
    elif c=="tree_row" and g["type"]=="LineString":
        l=shape(g); step=8/95000
        for i in range(int(l.length/step)+1): q=l.interpolate(i*step); trees.append([q.x,q.y])
    elif c=="peak" and name(p): put("peak",{"n":name(p),"ele":p.get("elevation")},g,9)
def ring(x,y,r,n=7,ph=0): 
    a=[[round(x+r/MLON*math.cos(ph+i*2*math.pi/n),7),round(y+r/MLAT*math.sin(ph+i*2*math.pi/n),7)] for i in range(n)]; return [a+[a[0]]]
for x,y in trees:
    if not(W<x<E and S<y<N): continue
    s=((x*1e6)%7+(y*1e6)%5)/12; h=6+5*s; c=1 if CB[0]<x<CB[2] and CB[1]<y<CB[3] else None
    put("tree",{"b":1.8,"h":round(h*.62,1),"c":c},{"type":"Polygon","coordinates":ring(x,y,2.1+s)},14)
    put("tree",{"b":round(h*.62,1),"h":round(h,1),"c":c},{"type":"Polygon","coordinates":ring(x,y,1.2+.6*s,7,.4)},14)
for r in rd("water"):
    p=r["properties"]; g=r["geometry"]; c=p.get("class")
    if c=="swimming_pool" and "Polygon" in g["type"]: put("water",{"k":"pool"},g,14)
    elif "Polygon" in g["type"]: put("water",{"k":"water","n":name(p)},g,8)
    elif "Line" in g["type"]: put("waterline",{"k":c,"n":name(p)},g,8 if c=="river" else 11 if c in("stream","canal") else 13)

# --- roads -----------------------------------------------------------------
RC={"motorway":("motorway",7),"trunk":("trunk",8),"primary":("primary",8),"secondary":("secondary",9),"tertiary":("tertiary",10),"residential":("street",12),"unclassified":("street",12),"living_street":("street",12),
 "unknown":("service",13),"service":("service",13),"pedestrian":("walk",13),"footway":("path",14),"path":("path",13),"cycleway":("cycle",13),"track":("track",13),"steps":("path",14)}
for r in rd("segment"):
    p=r["properties"]
    if p.get("subtype")=="rail":
        if p.get("class")=="standard_gauge": put("rail",{},r["geometry"],9)
        continue
    k=RC.get(p.get("class"))
    if not k: continue
    fl=[v for x in (p.get("road_flags") or []) for v in (x.get("values") or [])]
    ref=next((x.get("ref") for x in (p.get("routes") or []) if x.get("ref")),None) if k[0] in("motorway","trunk","primary","secondary") else None
    put("road",{"k":k[0],"n":name(p),"ref":ref,"t":1 if "is_tunnel" in fl else None,"br":1 if "is_bridge" in fl else None},r["geometry"],k[1])

# --- comuni ----------------------------------------------------------------
NEAR=["Pordenone","Porcia","Cordenons","Roveredo in Piano","San Quirino","Fontanafredda","Sacile","Caneva","Polcenigo","Budoia","Aviano","Brugnera","Prata di Pordenone","Pasiano di Pordenone","Azzano Decimo","Fiume Veneto","Zoppola","Casarsa della Delizia","San Vito al Tagliamento","Chions"]
comuni=[]; feats=[]
CENTRE={"Pordenone":[12.6601,45.9564]}
try:
    for r in rd("division_area"):
        p=r["properties"]
        if p["subtype"]!="locality": continue
        g=shape(r["geometry"]); n=name(p); near=n in NEAR
        put("comune",{"n":n,"near":1 if near else None},mapping(g.boundary),8)
        if near:
            comuni.append((n,g)); prepare(g)
            feats.append({"type":"Feature","properties":{"name":n},"geometry":mapping(g.simplify(.0004))})
finally: pass
missing=set(NEAR)-{n for n,_ in comuni}; print("missing comuni",missing)
def comune(x,y):
    q=Point(x,y)
    return next((i for i,(n,g) in enumerate(comuni) if g.contains(q)),-1)

# --- points of interest ----------------------------------------------------
CAT={}
for k,v in {"culture":"museum historic_site art_gallery theatre_venue performing_arts_venue movie_theater library cultural_center monument castle science_attraction music_venue planetarium sculpture_statue religious_landmark",
 "food":"restaurant casual_eatery fast_food_restaurant food_court","drink":"bar cafe coffee_shop winery brewery lounge smoothie_juice_bar distillery",
 "stay":"hotel lodging bed_and_breakfast resort private_lodging campground","health":"hospital pharmacy_and_drug_store emergency_department urgent_care_clinic emergency_or_urgent_care_facility",
 "nature":"park nature_reserve lake river recreational_trail_or_path dog_park playground beach","sport":"sport_or_fitness_facility stadium_arena swimming_pool sport_field sports_complex skating_rink skate_park golf_course",
 "shop":"shopping_mall department_store farmers_market market books_music_and_video_store","transport":"train_station parking_garage",
 "service":"government_office police_station college_university atm courthouse public_plaza"}.items():
    for c in v.split(): CAT[c]=k
BIZ=re.compile(r"\b(s\.?r\.?l\.?|s\.?n\.?c\.?|s\.?p\.?a\.?|s\.?a\.?s\.?|snc|studio|impresa|associazione|ass\.)\b",re.I)
seen={}; pois=[]
for r in sorted(rd("place"),key=lambda r:-r["properties"]["confidence"]):
    p=r["properties"]; k=CAT.get(p.get("basic_category")); n=name(p)
    if not k or not n or p["confidence"]<.75 or p.get("operating_status")=="permanently_closed": continue
    if k in("culture","sport","nature","service") and (BIZ.search(n) or p["confidence"]<.76): continue
    x,y=r["geometry"]["coordinates"]; c=comune(x,y)
    if c<0: continue
    key=re.sub(r"[^a-z0-9]","",n.lower())
    if any(abs(a-x)<.0015 and abs(b-y)<.0012 for a,b in seen.get(key,[])): continue
    seen.setdefault(key,[]).append((x,y))
    a=(p.get("addresses") or [{}])[0]
    if n.isupper(): n=n.title()
    pois.append([n,k,round(x,5),round(y,5),c,p["basic_category"],(a.get("freeform") or "").title() if (a.get("freeform") or "").isupper() else a.get("freeform") or "",(p.get("phones") or [""])[0],(p.get("websites") or [""])[0]])
for r in rd("infrastructure"):
    p=r["properties"]; c=p.get("class")
    if c=="parking":
        g=shape(r["geometry"]); q=g.representative_point(); i=comune(q.x,q.y); n=name(p)
        if i>=0 and (n or g.area*MLAT*MLON>1500): pois.append([n or "Parcheggio","parking",round(q.x,5),round(q.y,5),i,"parking","","",""])
print(len(pois),collections.Counter(p[1] for p in pois))
cs=[]
place={"Aviano":[12.5849,46.0703],"Sacile":[12.5030,45.9540]}
for n,g in comuni:
    c=CENTRE.get(n) or place.get(n)
    if not c:
        # centre = densest cluster of POIs in the comune
        pts=[(p[2],p[3]) for p in pois if comuni[p[4]][0]==n]
        c=max(pts,key=lambda a:sum(abs(a[0]-b[0])<.006 and abs(a[1]-b[1])<.004 for b in pts))
    cs.append({"n":n,"c":c,"bbox":[round(v,4) for v in g.bounds]})
json.dump({"comuni":[c["n"] for c in cs],"pois":pois},open(f"{OUT}/pois.json","w"),ensure_ascii=False,separators=(",",":"))
json.dump(cs,open(f"{OUT}/comuni.json","w"),ensure_ascii=False,separators=(",",":"))
for f in files.values(): f.close()
args=["tippecanoe","-o",f"{OUT}/basemap.pmtiles","--force","-Z8","-z14","--projection=EPSG:4326",f"--clip-bounding-box={W},{S},{E},{N}","--no-tile-size-limit","--no-feature-limit","--simplification=4","--drop-smallest-as-needed" if 0 else "--no-tiny-polygon-reduction-at-maximum-zoom","--read-parallel","--name=Pordenone","--attribution=© OpenStreetMap contributors, Overture Maps Foundation","-q"]
for l in files: args+=["-L",f"{l}:{WORK}/{l}.geojsonl"]
subprocess.run(args,check=True)
