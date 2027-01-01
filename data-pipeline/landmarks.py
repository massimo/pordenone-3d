"""Hand-built landmarks in metres, relative to the map centre (x east, y north, z up from the ground).
Plans come from OpenStreetMap. Shapes follow the city's published descriptions; sizes that no source gives are estimates."""
import math
from shapely.geometry import Polygon
from shapely import constrained_delaunay_triangles as cdt
BRICK, BRICK2, STONE, TILE, DARK, WHITE, PLASTER, COPPER, GOLD, GREY = (194,122,94), (168,98,74), (232,223,206), (190,126,100), (44,42,46), (244,240,230), (232,214,182), (122,160,142), (212,170,84), (150,150,150)
SOLID, ROOF, FLAT, GLASS = 0, 2, 3, 4  # materials, shared with src/city.js
class Mesh:
    def __init__(s): s.v = []; s.hide = []
    def tri(s, a, b, c, col, m=SOLID): s.v += [(*a, *col, m), (*b, *col, m), (*c, *col, m)]
    def quad(s, a, b, c, d, col, m=SOLID): s.tri(a, b, c, col, m); s.tri(a, c, d, col, m)
    def cap(s, pts, z, col, m=SOLID):
        for t in cdt(Polygon(pts)).geoms: s.tri(*[(x, y, z) for x, y in list(t.exterior.coords)[:3]], col, m)
    def prism(s, pts, z0, z1, col, top=None, top_pts=None, m=SOLID, tm=None):
        q = top_pts or pts; n = len(pts)
        for i in range(n): j = (i+1) % n; s.quad((*pts[i], z0), (*pts[j], z0), (*q[j], z1), (*q[i], z1), col, m)
        s.cap(q, z1, top or col, m if tm is None else tm)
    def cone(s, pts, z0, apex, z1, col, m=SOLID):
        for i in range(len(pts)): s.tri((*pts[i], z0), (*pts[(i+1) % len(pts)], z0), (*apex, z1), col, m)
    def arch(s, a, b, u, w, z0, zs, kind="round", col=DARK, off=.07, m=GLASS, frame=None):
        """An opening on the wall from a to b (outside on the right): centre at u metres from a, w wide, springing at zs."""
        l = math.dist(a, b); dx, dy = (b[0]-a[0])/l, (b[1]-a[1])/l; nx, ny = dy, -dx
        if frame: s.arch(a, b, u, w+.5, z0, zs, kind, frame, off*.5, SOLID)
        P = [(-w/2, z0), (w/2, z0)]
        if kind == "flat": P += [(w/2, zs), (-w/2, zs)]
        elif kind == "round": P += [(w/2*math.cos(t*math.pi/8), zs+w/2*math.sin(t*math.pi/8)) for t in range(9)]
        else:  # pointed: two arcs, each centred on the opposite springing point
            P += [(-w/2+w*math.cos(t*math.pi/15), zs+w*math.sin(t*math.pi/15)) for t in range(6)]+[(w/2-w*math.cos(t*math.pi/15), zs+w*math.sin(t*math.pi/15)) for t in range(4, -1, -1)]
        at = lambda p: (a[0]+dx*(u+p[0])+nx*off, a[1]+dy*(u+p[0])+ny*off, p[1]); c = (0, (z0+zs)/2)
        for i in range(len(P)): s.tri(at(c), at(P[i]), at(P[(i+1) % len(P)]), col, m)
    def disc(s, a, b, u, z, r, col, off=.1, m=SOLID, n=20):
        l = math.dist(a, b); dx, dy = (b[0]-a[0])/l, (b[1]-a[1])/l; nx, ny = dy, -dx
        at = lambda p, q: (a[0]+dx*(u+p)+nx*off, a[1]+dy*(u+p)+ny*off, z+q)
        for i in range(n): t, v = 2*math.pi*i/n, 2*math.pi*(i+1)/n; s.tri(at(0, 0), at(r*math.cos(t), r*math.sin(t)), at(r*math.cos(v), r*math.sin(v)), col, m)
    def gable(s, a, b, c, d, z, rise, col, wall, over=.5):
        """Pitched roof over the quad a b c d, ridge from the middle of a-b to the middle of c-d. Ends a-b and c-d are walls."""
        mid = lambda p, q: ((p[0]+q[0])/2, (p[1]+q[1])/2); m, n = mid(a, b), mid(c, d)
        s.tri((*a, z), (*b, z), (*m, z+rise), wall); s.tri((*c, z), (*d, z), (*n, z+rise), wall)
        g = lambda p, q, k: (q[0]+(p[0]-q[0])*k, q[1]+(p[1]-q[1])*k); w = math.dist(a, b)/2; k = 1+over/w; dz = rise*over/w; top = z+rise+.12
        s.quad((*g(b, m, k), z-dz+.12), (*g(c, n, k), z-dz+.12), (*n, top), (*m, top), col, ROOF); s.quad((*g(d, n, k), z-dz+.12), (*g(a, m, k), z-dz+.12), (*m, top), (*n, top), col, ROOF)
def scale(pts, k, c=None):
    c = c or (sum(p[0] for p in pts)/len(pts), sum(p[1] for p in pts)/len(pts)); return [(c[0]+(x-c[0])*k, c[1]+(y-c[1])*k) for x, y in pts]
def circle(c, r, n, ph=0): return [(c[0]+r*math.cos(ph+2*math.pi*i/n), c[1]+r*math.sin(ph+2*math.pi*i/n)) for i in range(n)]
def side(pts, i): return pts[i], pts[(i+1) % len(pts)]

def campanile(m):
    """San Marco bell tower: brick, 1291-1347, belfry with three-light windows, octagonal drum and spire, 79.47 m in all."""
    base = [(24.9, -203.7), (28.9, -210.7), (36.1, -206.8), (32.1, -199.7)]; c = (30.5, -205.2); W = math.dist(base[0], base[1]); ph = math.atan2(-210.7+203.7, 28.9-24.9)
    m.prism(scale(base, 1.06), 0, 2.2, BRICK2); m.prism(scale(base, .965), 0, 46, BRICK)
    for i in range(4):  # corner and centre pilasters joined by blind arches
        a, b = side(base, i)
        for z0, z1 in ((2.2, 23), (24.2, 44.6)):
            for u, w in ((.55, 1.1), (W/2, .8), (W-.55, 1.1)):
                l = math.dist(a, b); d = ((b[0]-a[0])/l, (b[1]-a[1])/l); p = lambda t: (a[0]+d[0]*t, a[1]+d[1]*t); q = scale([p(u-w/2), p(u+w/2)], .93, c)
                m.prism([p(max(0, u-w/2)), p(min(l, u+w/2)), q[1], q[0]], z0, z1, BRICK)
            for u in (W*.29, W*.71): m.arch(*side(scale(base, .965), i), u, W*.3, z1-2.2, z1-1.9, "round", BRICK2, .05, SOLID)
        for z in (9, 16, 30, 37): m.arch(*side(scale(base, .965), i), W*.71, .5, z, z+1.5, "round")
    for z, h, k, col in ((23, 1.2, 1.03, BRICK2), (44.6, .8, 1.04, BRICK2), (45.4, .7, 1.1, STONE)): m.prism(scale(base, k), z, z+h, col)
    bell = scale(base, .99); m.prism(bell, 46.1, 56.2, BRICK)
    for i in range(4):
        a, b = side(bell, i); L = math.dist(a, b)
        for k in (-1, 0, 1): m.arch(a, b, L/2+k*1.75, 1.35, 47.6, 52.4, "round", frame=STONE)
    for z, h, k, col in ((55.4, .8, 1.05, BRICK2), (56.2, .7, 1.12, STONE)): m.prism(scale(base, k), z, z+h, col)
    for p in scale(base, .92): m.cone(circle(p, .75, 4, ph+math.pi/4), 56.9, p, 60.4, STONE)
    o = circle(c, 3.55, 8, ph+math.pi/8); m.prism(o, 56.9, 62.2, BRICK)
    for i in range(8): m.arch(*side(o, i), math.dist(*side(o, i))/2, .9, 58, 60.2, "round", frame=STONE)
    m.prism(scale(o, 1.1), 62.2, 62.8, STONE); m.cone(scale(o, 1.02), 62.8, c, 77.2, BRICK2)
    m.prism(circle(c, .45, 8), 76.2, 77.1, GOLD); m.prism(circle(c, .08, 4), 77, 79.47, GOLD); d = circle(c, .7, 2, ph); m.prism([d[0], (d[0][0]+.05, d[0][1]+.12), d[1], (d[1][0]-.05, d[1][1]-.12)], 78.3, 78.5, GOLD)

def duomo(m):
    """San Marco: nave with a brick front, side chapels, transept, lantern tower over the crossing and a polygonal apse."""
    f = [(41.1, -216.4), (38.6, -236.0)]; ax = (.985, -.17) ; ax = (ax[0]/math.hypot(*ax), ax[1]/math.hypot(*ax))
    def P(u, v): n = (-ax[1], ax[0]); return 39.8+ax[0]*u+n[0]*v, -226.1+ax[1]*u+n[1]*v  # u along the nave from the front, v to the north
    nave = [P(0, 7.6), P(0, -7.6), P(33, -7.6), P(33, 7.6)]; m.prism(nave, 0, 18.4, BRICK); m.gable(*nave, 18.4, 3.9, TILE, BRICK)
    for s in (1, -1):  # lower chapels beside the nave
        q = [P(.4, 7.5*s), P(.4, 10.6*s), P(24, 10.6*s), P(24, 7.5*s)]; q = q if s < 0 else q[::-1]; m.prism(q, 0, 8.6, BRICK)
        m.quad((*P(.2, 11*s), 8.6), (*P(24.2, 11*s), 8.6), (*P(24.2, 7.5*s), 11.2), (*P(.2, 7.5*s), 11.2), TILE, ROOF); m.tri((*P(.4, 10.6*s), 8.6), (*P(.4, 7.5*s), 8.6), (*P(.4, 7.5*s), 11.2), BRICK)
        a, b = (P(0, -7.6), P(33, -7.6)) if s < 0 else (P(33, 7.6), P(0, 7.6))
        for k in range(5): m.arch(a, b, (4+k*4.6) if s < 0 else 33-(4+k*4.6), 1.3, 12.3, 15.2, "round", frame=BRICK2)
    tr = [P(25, 13.2), P(25, -13.2), P(37.5, -13.2), P(37.5, 13.2)]; t2 = [tr[1], tr[2], tr[3], tr[0]]; m.prism(tr, 0, 15, BRICK); m.gable(*t2, 15, 3.4, TILE, BRICK)
    for a, b in (side(tr, 1), side(tr, 3)): m.arch(a, b, 6.25, 1.5, 7, 11, "pointed", frame=STONE)
    c = P(31.2, 0); o = circle(c, 5.9, 8, math.atan2(ax[1], ax[0])+math.pi/8); m.prism(o, 15, 24.6, BRICK); m.prism(scale(o, 1.06), 24.6, 25.2, STONE); m.cone(scale(o, 1.09), 25.2, c, 29.2, TILE, ROOF)
    for i in range(8): m.arch(*side(o, i), math.dist(*side(o, i))/2, 1.1, 20.4, 22.8, "round", frame=STONE)
    ap = [P(37, -5.6), P(43.5, -5.6), P(48, -2.6), P(48, 2.6), P(43.5, 5.6), P(37, 5.6)]; m.prism(ap, 0, 15.4, BRICK); m.cone(scale(ap, 1.06), 15.4, P(42, 0), 18.6, TILE, ROOF)
    for i in (1, 2, 3): m.arch(*side(ap, i), math.dist(*side(ap, i))/2, 1, 6, 11, "pointed", frame=STONE)
    a, b = P(0, 7.6), P(0, -7.6)  # front: marble doorway, round window, pilasters
    m.arch(a, b, 7.6, 2.6, 0, 4.6, "round", frame=STONE); m.disc(a, b, 7.6, 13.2, 2, STONE, .08); m.disc(a, b, 7.6, 13.2, 1.6, DARK, .12, GLASS)
    n = (-ax[0], -ax[1])
    for u in (.5, 4, 11.2, 14.7):
        t = (b[0]-a[0], b[1]-a[1]); l = math.hypot(*t); t = (t[0]/l, t[1]/l); q = lambda k, o: (a[0]+t[0]*k+n[0]*o, a[1]+t[1]*k+n[1]*o); m.prism([q(u-.5, .35), q(u+.5, .35), q(u+.5, 0), q(u-.5, 0)], 0, 18.2, BRICK2, STONE)

def loggia(m):
    """Town hall: the 13th-century brick loggia, open below with pointed arches, and the 1542 clock tower in front."""
    q = [(3.8, -209.9), (-11.4, -209.5), (-12.2, -222.5), (7.0, -221.5)]; H = 13.2
    m.prism(q, 0, H, BRICK, BRICK2)
    for i, n in ((0, 3), (1, 2), (3, 2)):
        a, b = side(q, i); L = math.dist(a, b)
        for k in range(n):
            u = L*(k+.5)/n; m.arch(a, b, u, L/n*.68, 0, 3.1, "pointed", frame=STONE)
            for d in (-.95, 0, .95): m.arch(a, b, u+d, .72, 7.6, 9.6, "pointed", frame=STONE if d == 0 else None)
        m.prism([*side(scale(q, 1.02), i), *side(scale(q, .99), i)[::-1]], 6.2, 6.6, STONE)
    m.prism(scale(q, 1.03), H-.9, H-.3, BRICK2)
    for i in range(4):  # battlement-like crown and corner pinnacles
        a, b = side(scale(q, .985), i); n = int(math.dist(a, b)/1.5)
        for k in range(n): p = (a[0]+(b[0]-a[0])*(k+.5)/n, a[1]+(b[1]-a[1])*(k+.5)/n); m.prism(circle(p, .42, 4, .8), H, H+.95, BRICK)
        p = scale(q, .96)[i]; m.prism(circle(p, .62, 8), H-.3, H+2.6, STONE); m.cone(circle(p, .78, 8), H+2.6, p, H+5.2, STONE)
    T = [(-1.6, -207.0), (-7.0, -207.0), (-7.0, -210.2), (-1.6, -210.2)]; z = 0
    for z1, k in ((6.4, 1), (11.6, .97), (18.2, .93), (22.6, .62)):
        p = scale(T, k); m.prism(p, z, z1, BRICK if z1 < 20 else STONE); m.prism(scale(T, k*1.06), z1-.45, z1, STONE); z = z1
    a, b = side(T, 0); u = 2.7; m.arch(a, b, u, 2.7, 0, 3.3, "round", frame=STONE)
    a2, b2 = side(scale(T, .97), 0); L = math.dist(a2, b2); m.arch(a2, b2, L/2, 1.5, 7, 9.3, "round", frame=STONE)
    m.prism([(-2.3, -206.9), (-2.3, -205.9), (-6.3, -205.9), (-6.3, -206.9)], 6.4, 7.4, STONE)
    a3, b3 = side(scale(T, .93), 0); L = math.dist(a3, b3); m.disc(a3, b3, L/2, 14.9, 1.95, STONE, .1); m.disc(a3, b3, L/2, 14.9, 1.65, (58, 84, 120), .14); m.disc(a3, b3, L/2, 14.9, .5, GOLD, .18)
    c = (-4.3, -208.6)
    for i in (0, 2): m.arch(*side(scale(T, .62), i), math.dist(*side(scale(T, .62), i))/2, 1.3, 18.9, 20.9, "round")
    m.cone(scale(T, .7), 22.6, c, 24.6, COPPER)
    for x in (-6.3, -2.3): m.prism(circle((x, -207.7), .32, 8), 18.2, 20, GREY); m.prism(circle((x, -207.7), .2, 8), 20, 20.45, GREY)  # the two "mori"

def san_giorgio(m):
    """Bell tower shaped as a Doric column (Bassi, 1852-1914), with belfry, four figures holding a globe, and Saint George. Height estimated."""
    c = (-154.05, 445.7); IS = (233, 226, 211)
    m.prism(circle(c, 5.25, 8, math.pi/8), 0, 5, IS); m.prism(circle(c, 4.9, 24), 5, 5.9, IS, top_pts=circle(c, 4.3, 24))
    for i in range(6):  # slight swelling of the shaft
        r = lambda t: 4.15-1.0*t**1.7; m.prism(circle(c, r(i/6), 24), 5.9+i*5, 5.9+(i+1)*5, IS, top_pts=circle(c, r((i+1)/6), 24))
    for i in range(4):
        p = circle(c, 4, 24)
        for k in (0, 1, 2): m.arch(*side(circle(c, 3.9-k*.28, 24), i*6), .5, .45, 11+k*8, 12.4+k*8, "flat")
    m.prism(circle(c, 3.35, 24), 35.9, 36.6, IS); m.prism(circle(c, 3.2, 24), 36.6, 37.9, IS, top_pts=circle(c, 4.5, 24)); m.prism(circle(c, 6.1, 4, math.pi/4), 37.9, 38.9, IS)
    b = circle(c, 2.9, 8, math.pi/8); m.prism(b, 38.9, 44.4, IS)
    for i in range(8): m.arch(*side(b, i), math.dist(*side(b, i))/2, 1.15, 39.6, 42.3, "round")
    m.prism(scale(b, 1.15), 44.4, 45, IS)
    for p in circle(c, 1.5, 4, math.pi/4): m.prism(circle(p, .36, 6), 45, 46.8, COPPER, top_pts=circle((c[0]+(p[0]-c[0])*.8, c[1]+(p[1]-c[1])*.8), .22, 6))
    for i in range(6): t0, t1 = -math.pi/2+math.pi*i/6, -math.pi/2+math.pi*(i+1)/6; m.prism(circle(c, 1.35*math.cos(t0)+.01, 12), 47.9+1.35*math.sin(t0), 47.9+1.35*math.sin(t1), COPPER, top_pts=circle(c, 1.35*math.cos(t1)+.01, 12))
    m.prism(circle(c, .5, 8), 49.2, 50.8, COPPER, top_pts=circle(c, .34, 8)); m.prism(circle(c, .24, 8), 50.8, 51.4, COPPER); m.prism(circle((c[0]-.55, c[1]-.3), .05, 4), 49.4, 52, COPPER)
    # Church front: neoclassical gable with pilasters
    a, b = (-169.9, 462.2), (-163.0, 452.6); L = math.dist(a, b); d = ((b[0]-a[0])/L, (b[1]-a[1])/L); n = (d[1], -d[0]); q = lambda u, o: (a[0]+d[0]*u+n[0]*o, a[1]+d[1]*u+n[1]*o)
    F = [q(-.3, .35), q(L+.3, .35), q(L+.3, -1), q(-.3, -1)]; m.prism(F, 0, 12.4, PLASTER); m.prism(scale(F, 1.04), 12.4, 13.3, WHITE)
    for z, k, col in ((13.3, 0, WHITE),):
        A, B, C, D = F; M = ((A[0]+B[0])/2, (A[1]+B[1])/2); N = ((C[0]+D[0])/2, (C[1]+D[1])/2); m.tri((*A, z), (*B, z), (*M, z+3), col); m.tri((*C, z), (*D, z), (*N, z+3), col); m.quad((*B, z), (*C, z), (*N, z+3), (*M, z+3), TILE, ROOF); m.quad((*D, z), (*A, z), (*M, z+3), (*N, z+3), TILE, ROOF)
    for u in (.5, L*.3, L*.7, L-.5): m.prism([q(u-.45, .35), q(u-.45, .7), q(u+.45, .7), q(u+.45, .35)][::-1], 0, 12.4, WHITE)
    m.arch(q(0, .35), q(L, .35), L/2, 2, 0, 3.6, "flat", frame=WHITE); m.arch(q(0, .35), q(L, .35), L/2, 2, 7, 8.6, "round", frame=WHITE)
