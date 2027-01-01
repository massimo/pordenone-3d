"""Detailed 3D centre of Pordenone: walls, pitched roofs, trees, landmarks and ground shadows -> public/data/city.bin (gzip).
Usage: build_city.py <overture geojsonl dir> <work dir> <out dir>. Run it before build_tiles.py, which reads <work dir>/city.json."""
import sys, json, math, gzip, hashlib, io, re, random, urllib.request, collections
import numpy as np
from PIL import Image
from shapely.geometry import shape, Point, Polygon, MultiPolygon, box, mapping
from shapely.geometry.polygon import orient
from shapely.affinity import translate
from shapely.ops import unary_union
from shapely import constrained_delaunay_triangles as cdt, STRtree, prepare
sys.path.insert(0, __file__.rsplit("/", 1)[0])
import roofs, landmarks
SRC, WORK, OUT = sys.argv[1:4]
LON, LAT = 12.6601, 45.9564; BOX = (12.6446, 45.9456, 12.6756, 45.9672); EXAG = 1.25
M = 111320; K = M*math.cos(math.radians(LAT)); loc = lambda x, y: ((x-LON)*K, (y-LAT)*M); geo = lambda x, y: (round(LON+x/K, 7), round(LAT+y/M, 7))
def rd(t):
    with open(f"{SRC}/{t}.geojsonl") as f:
        for l in f: yield json.loads(l)
def flat(g):  # lon/lat geometry -> metres
    from shapely.ops import transform
    return transform(lambda x, y: ((np.asarray(x)-LON)*K, (np.asarray(y)-LAT)*M), g)
# Ground height from the same terrain tile the map uses
Z = 12; tiles = {}
def dem(lon, lat):
    fx = (lon+180)/360*2**Z*256; fy = (1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*2**Z*256
    def px(i, j):
        k = (i//256, j//256)
        if k not in tiles: tiles[k] = np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(f"https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{Z}/{k[0]}/{k[1]}.png").read())).convert("RGB")).astype(float)
        r, g, b = tiles[k][j % 256, i % 256]; return r*256+g+b/256-32768
    i, j = int(fx), int(fy); u, v = fx-i, fy-j
    return (px(i, j)*(1-u)*(1-v)+px(i+1, j)*u*(1-v)+px(i, j+1)*(1-u)*v+px(i+1, j+1)*u*v)*EXAG
rnd = lambda s, n=0: int(hashlib.md5(f"{s}{n}".encode()).hexdigest()[:8], 16)/2**32
OLD = [(232,205,150),(226,190,140),(238,218,178),(221,178,138),(214,160,128),(240,228,200),(206,170,120),(229,196,170),(198,148,118),(235,212,160)]
NEW = [(240,236,226),(232,226,212),(236,222,196),(226,214,196),(244,240,232),(222,206,184),(230,220,206),(214,206,196),(236,214,188)]
WORKC = [(214,218,220),(200,206,210),(226,226,222),(190,198,204)]
TILES = [(192,130,104),(180,116,92),(200,144,118),(168,110,88),(206,154,128),(184,126,106)]
FLATC = [(188,186,180),(172,172,170),(200,196,188),(160,162,164)]
area0 = box(*[c for p in (loc(*BOX[:2]), loc(*BOX[2:])) for c in p]); prepare(area0)
OVERRIDE = {"Campanile di San Marco": None, "Duomo Concattedrale di San Marco": None, 'Teatro Comunale "Giuseppe Verdi"': None}
HEIGHT = {"Chiesa di San Giorgio": 15, "Ex Convento di San Francesco": 11}
TYPE_H = {"hut":3,"shed":3,"garage":3,"garages":3,"roof":4,"industrial":8,"warehouse":8,"house":7,"detached":7,"apartments":13,"church":13,"chapel":7,"school":9}
bld, ringlen, wall, rverts, ridx, ids, prints = [], [], [], [], [], [], []
count = collections.Counter(); U = 20  # 5 cm steps
for r in rd("building"):
    p = r["properties"]; g = shape(r["geometry"])
    if p.get("is_underground") or not(BOX[0] < g.bounds[0] and g.bounds[2] < BOX[2] and BOX[1] < g.bounds[1] and g.bounds[3] < BOX[3]): continue
    g = flat(g)
    if g.area < 12: continue
    n = (p.get("names") or {}).get("primary") or ""; ids.append(p["id"]); q0 = g.centroid
    if n in OVERRIDE: continue
    if n == "" and abs(q0.x+154) < 1.5 and abs(q0.y-445.7) < 1.5: continue  # San Giorgio's round tower, modelled by hand
    if n == "Municipio di Pordenone": g = g.difference(box(-14, -222.2, 8, -200)).buffer(0)
    if n == "Ex Convento di San Francesco": g = g.difference(Polygon(landmarks.FRANCESCO).buffer(.05)).difference(box(103, -75.5, 110, -66.5)).buffer(-.2).buffer(.2, join_style="mitre")  # its church is modelled by hand
    h = HEIGHT.get(n) or p.get("height") or (p["num_floors"]*3.1 if p.get("num_floors") else None) or TYPE_H.get(p.get("class")) or (3 if g.area < 40 else 6.5 if g.area < 400 else 8)
    for part in (g.geoms if g.geom_type == "MultiPolygon" else [g]):
        if part.area < 10: continue
        part = orient(part.simplify(.15)); s = p["id"]; cx, cy = part.centroid.coords[0]; old = math.hypot(cx-20, cy+60) < 430
        work = p.get("subtype") in ("industrial", "commercial", "agricultural") or p.get("class") in ("roof", "parking", "retail", "warehouse"); hut = part.area < 45 or p.get("class") in ("hut", "shed", "garage", "garages")
        civic = p.get("subtype") in ("civic", "education", "religious", "entertainment", "medical")
        pitched = (old and h < 19) or (not work and h < 13) or (not work and h < 18 and rnd(s, 1) < .55)
        if part.area > 2600: pitched = False
        rings = [roofs.clean(list(c.coords)) for c in (part.exterior, *part.interiors)]; rings = [c for c in rings if len(c) > 2 and abs(roofs.area(c)) > 3]
        if not rings: continue
        tris, kind, gab, eave = [], 0, 0, h
        if pitched:
            o = .15 if hut else .4; e = orient(part.buffer(o, join_style="mitre", mitre_limit=2.5)); R = [roofs.clean(list(c.coords)) for c in (e.exterior, *e.interiors)] if e.geom_type == "Polygon" else []
            R = [c for c in R if len(c) > 2 and abs(roofs.area(c)) > 3]; sol = None
            if R and len(R[0]) == 4 and len(R) == 1 and rnd(s, 2) < (.55 if old else .5):  # a gable over simple oblong houses
                a, b, c, d = R[0]
                if math.dist(a, b) > math.dist(b, c): a, b, c, d = b, c, d, a
                w, l = (math.dist(a, b)+math.dist(c, d))/2, (math.dist(b, c)+math.dist(d, a))/2
                if l > 1.12*w and abs(math.dist(a, b)-math.dist(c, d)) < .2*w:
                    m, k = ((a[0]+b[0])/2, (a[1]+b[1])/2), ((c[0]+d[0])/2, (c[1]+d[1])/2); i = w/2
                    sol = ([[(*b, 0), (*c, 0), (*k, i)], [(*b, 0), (*k, i), (*m, i)], [(*d, 0), (*a, 0), (*m, i)], [(*d, 0), (*m, i), (*k, i)], [(*a, 0), (*b, 0), (*m, i)], [(*c, 0), (*d, 0), (*k, i)]], i); gab = 1
            sol = sol or (roofs.roof(R) if R else None)
            if sol:
                slope = min(.44, .36*h/max(sol[1], .1)); eave = max(2.2, h-slope*sol[1]); tris = [[(x, y, eave+(z-o)*slope) for x, y, z in t] for t in sol[0]]; kind = 1; count["gable" if gab else "hip"] += 1
            else: count["unsolved"] += 1
        if not tris:
            count["flat"] += 1; lip = 0 if hut else .55; tris = [[(x, y, h-lip) for x, y in list(t.exterior.coords)[:3]] for c in [Polygon(rings[0], rings[1:]).buffer(0)] for t in cdt(c).geoms]
        ground = min(dem(*geo(cx, cy)), *(dem(*geo(x, y)) for x, y in rings[0][::max(1, len(rings[0])//4)]))
        vs, ix = {}, []
        for k, t in enumerate(tris):
            for v in t:
                key = (round(v[0]*U), round(v[1]*U), round(v[2]*50), k >= len(tris)-2 and gab); ix.append(vs.setdefault(key, len(vs)))
        wc = WORKC if work else OLD if old else NEW; col = wc[int(rnd(s, 3)*len(wc))]; rc = (TILES if kind else FLATC)[int(rnd(s, 4)*6) % len(TILES if kind else FLATC)]
        if civic and not work: col = (236, 196, 160)
        if n == "Ex Convento di San Francesco": col = (200, 134, 106)  # exposed brick
        sh = .94+.1*rnd(s, 5); col = [min(255, round(c*sh)) for c in col]
        bld.append([len(rings), len(vs), len(ix)//3, round(ground*50), round(eave*50), col[0] << 8 | col[1], col[2] << 8 | rc[0], rc[1] << 8 | rc[2], (1 if gab else 0) | (2 if kind else 0) | (4 if hut else 0) | (8 if work else 0), int(rnd(s, 6)*65535)])
        for c in rings: ringlen.append(len(c)); wall += [round(v*U) for q in c for v in q]
        rverts += [v for key in vs for v in key[:3]]; ridx += ix; prints.append((part, h))
# --- landmarks ------------------------------------------------------------------------------------------------
lm, lmshape = [], []
for f, (x, y), poly, hh in ((landmarks.campanile, (30.5, -205.2), Polygon([(24.9, -203.7), (28.9, -210.7), (36.1, -206.8), (32.1, -199.7)]), 76), (landmarks.duomo, (62, -230), None, 19), (landmarks.loggia, (-4, -215), Polygon([(3.8, -209.9), (-11.4, -209.5), (-12.2, -222.5), (7, -221.5)]), 13.5), (landmarks.san_giorgio, (-154, 445.7), Point(-154, 445.7).buffer(4), 50),
    (landmarks.teatro_verdi, (66, 119), Polygon(landmarks.VERDI), 12), (landmarks.san_francesco, (92, -73), Polygon(landmarks.FRANCESCO), 12)):
    m = landmarks.Mesh(); f(m); gz = dem(*geo(x, y))-.3
    lm += [[round(v[0]*40), round(v[1]*40), round((v[2]+gz)*40), v[3] << 8 | v[4], v[5] << 8 | v[6]] for v in m.v]; count["landmark triangles"] += len(m.v)//3
    if poly: prints.append((poly, hh))
prints += [(Polygon([(39, -218), (39, -235), (88, -242), (88, -226)]), 18), (Polygon([(-6.9, -207), (-6.9, -210), (-1.7, -210), (-1.7, -207)]), 23), (Polygon([(77, 103.7), (90, 96.6), (100, 114.8), (87, 121.8)]), 28)]
# --- trees ----------------------------------------------------------------------------------------------------
solid = [p for p, _ in prints]; block = list(solid)
for r in rd("segment"):
    g = shape(r["geometry"])
    if g.bounds[0] < BOX[2] and g.bounds[2] > BOX[0] and g.bounds[1] < BOX[3] and g.bounds[3] > BOX[1]:
        c = r["properties"].get("class"); block.append(flat(g).buffer(1.6 if c in ("footway", "path", "cycleway", "steps") else 4.5))
for r in rd("water"):
    g = shape(r["geometry"])
    if g.intersects(box(*BOX)): g = flat(g.intersection(box(*BOX))); block.append(g if "Polygon" in g.geom_type else g.buffer(2))
fields = []; woods = []; random.seed(7)
for t in ("land", "land_use"):
    for r in rd(t):
        g = shape(r["geometry"]); c = r["properties"].get("class")
        if not g.intersects(box(*BOX)): continue
        if t == "land_use" and c in ("pitch", "track", "stadium", "playground", "plaza", "pedestrian") and "Polygon" in g.geom_type: fields.append(flat(g))
        elif "Polygon" in g.geom_type and c in ("forest", "wood"): woods.append((flat(g.intersection(box(*BOX))), 130))
        elif "Polygon" in g.geom_type and c in ("park", "garden", "cemetery"): woods.append((flat(g.intersection(box(*BOX))), 420))
        elif c == "tree": woods.append((flat(g), 0))
        elif c == "tree_row": woods.append((flat(g), -1))
block = [b for b in block+fields if not b.is_empty]; tree = STRtree(block); grid = {}; trees = []
def plant(x, y, sure=False):
    q = Point(x, y); i, j = int(x//6), int(y//6)
    if not area0.contains(q) or any((x-a)**2+(y-b)**2 < 22 for u in (i-1, i, i+1) for v in (j-1, j, j+1) for a, b in grid.get((u, v), [])): return
    hit = [block[k] for k in tree.query(q.buffer(1.5))]
    if any(b.contains(q) for b in hit) and not sure or any(b.distance(q) < 1.6 for b in hit if b in solid): return
    grid.setdefault((i, j), []).append((x, y)); s = rnd(round(x), round(y)); h = 6.5+6.5*s; k = 0 if s < .82 else 1 if s < .93 else 2  # broadleaf, conifer, poplar
    trees.append([round(x*U), round(y*U), round((dem(*geo(x, y)))*50), round(h*(1.35 if k == 2 else 1)*20), k, int(rnd(round(y), round(x))*65535)])
for g, d in sorted(woods, key=lambda w: w[1]):
    if g.is_empty: continue
    if d == 0: plant(g.x, g.y, True)
    elif d == -1:
        for l in (g.geoms if "Multi" in g.geom_type else [g]):
            for i in range(int(l.length/8)+1): q = l.interpolate(i*8); plant(q.x, q.y, True)
    else:
        x0, y0, x1, y1 = g.bounds; prepare(g); n = int(g.area/d)
        for _ in range(int((x1-x0)*(y1-y0)/d)):
            x, y = random.uniform(x0, x1), random.uniform(y0, y1)
            if g.contains(Point(x, y)): plant(x, y)
# --- shadows, for a sun in the south-west at 42 degrees from the zenith (the map's light) -----------------------
az = math.radians(215); L = math.tan(math.radians(42)); dx, dy = -math.sin(az)*L, -math.cos(az)*L; sh = []
for p, h in prints:
    q = p.simplify(.3); c = list(q.exterior.coords); mv = lambda a: (a[0]+dx*h, a[1]+dy*h)
    sh += [q, translate(q, dx*h, dy*h)]+[w for a, b in zip(c, c[1:]) for w in [Polygon([a, b, mv(b), mv(a)])] if w.is_valid and w.area > .05]
for t in trees: x, y, h = t[0]/U, t[1]/U, t[3]/20; sh.append(Point(x+dx*h*.6, y+dy*h*.6).buffer(h*.27, quad_segs=2))
S = unary_union([s.buffer(0) for s in sh]).simplify(.25)
feats = [[[list(geo(*q)) for q in c.coords] for c in (g.exterior, *g.interiors)] for g in S.geoms if g.area > 2]
json.dump({"ids": ids, "box": BOX, "shadow": feats}, open(f"{WORK}/city.json", "w"))
head = {"lon": LON, "lat": LAT, "buildings": len(bld), "rings": len(ringlen), "wall": len(wall), "rverts": len(rverts), "ridx": len(ridx), "trees": len(trees), "marks": len(lm)}
hb = json.dumps(head).encode(); hb += b" "*((-len(hb)) % 4)
def col(a, n, t): return np.array(a, dtype=t).reshape(-1, n).T.tobytes()  # column by column: packs smaller
raw = len(hb).to_bytes(4, "little")+hb+col(bld, 10, "<u2")+np.array(ringlen, "<u2").tobytes()+col(wall, 2, "<i2")+col(rverts, 3, "<i2")+np.array(ridx, "<u2").tobytes()+col(trees, 6, "<i2" if 0 else "<i4")+col(lm, 5, "<i4")
open(f"{OUT}/city.bin", "wb").write(gzip.compress(raw, 9, mtime=0))
print(count, head, "raw", len(raw), "gz", len(gzip.compress(raw, 9)), "shadow polys", len(feats), sum(len(r) for f in feats for r in f))
