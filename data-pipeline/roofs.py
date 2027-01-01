"""Hipped and gabled roofs over any footprint, by shrinking the outline (a straight skeleton built event by event)."""
import math
EPS = 1e-6
def area(p): return sum(a[0]*b[1]-b[0]*a[1] for a, b in zip(p, p[1:]+p[:1]))/2
def clean(ring, tol=.05):
    """Drops repeated and nearly straight points. ring: open list of (x, y)."""
    p = [tuple(q) for q in ring]
    if p and math.dist(p[0], p[-1]) < 1e-9: p = p[:-1]
    go = True
    while go and len(p) > 3:
        go = False
        for i in range(len(p)):
            a, b, c = p[i-1], p[i], p[(i+1) % len(p)]; l = math.dist(a, c)
            if math.dist(a, b) < .12 or (l > EPS and abs((c[0]-a[0])*(a[1]-b[1])-(a[0]-b[0])*(c[1]-a[1]))/l < tol): del p[i]; go = True; break
    return p
class E:  # one wall line, moving inwards at speed 1
    __slots__ = ("x", "y", "dx", "dy", "nx", "ny")
    def __init__(s, a, b):
        l = math.dist(a, b); s.x, s.y = a; s.dx, s.dy = (b[0]-a[0])/l, (b[1]-a[1])/l; s.nx, s.ny = -s.dy, s.dx
def corner(e, f):
    """Where lines e and f meet, as (x, y, vx, vy): position at time 0 and velocity. None when parallel."""
    d = e.dx*f.dy-e.dy*f.dx
    if abs(d) < 1e-4: return None
    c1, c2 = e.nx*e.x+e.ny*e.y, f.nx*f.x+f.ny*f.y
    at = lambda a, b: ((a*f.ny-b*e.ny)/d, (e.nx*b-f.nx*a)/d)
    (x, y), (u, v) = at(c1, c2), at(1, 1); return x, y, u, v
def pos(c, t): return c[0]+c[2]*t, c[1]+c[3]*t
def roof(rings):
    """rings: counter-clockwise outline, then clockwise holes. Returns (triangles [(x, y, inset) x3], greatest inset) or None if it can't be solved."""
    total = sum(area(r) for r in rings); loops = [[E(a, b) for a, b in zip(r, r[1:]+r[:1])] for r in rings]
    out, t, since = [], 0., {}
    def live(l): return [corner(l[i-1], l[i]) for i in range(len(l))]
    def flush(l, t1, keep=()):  # the strip each wall has swept since its neighbours last changed
        n = len(l); cs = live(l)
        for i, e in enumerate(l):
            k = (id(l[i-1]), id(e), id(l[(i+1) % n]))
            if k in keep: continue
            t0 = since.pop(k, t1); a, b = cs[i], cs[(i+1) % n]
            if t1-t0 < 1e-7 or a is None or b is None: continue
            p, q, r, s = pos(a, t0), pos(b, t0), pos(b, t1), pos(a, t1)
            for tri in ([(*p, t0), (*q, t0), (*r, t1)], [(*p, t0), (*r, t1), (*s, t1)]):
                if abs(area([v[:2] for v in tri])) > 1e-5: out.append(tri)
    def keys(ls): return {(id(l[i-1]), id(l[i]), id(l[(i+1) % len(l)])) for l in ls for i in range(len(l))}
    def start(ls, t0):
        for k in keys(ls): since.setdefault(k, t0)
    start(loops, 0.)
    for _ in range(600):
        if not loops: break
        best = None
        for li, l in enumerate(loops):
            n = len(l); cs = live(l)
            if any(c is None for c in cs): return None
            for i, e in enumerate(l):
                a, b = cs[i], cs[(i+1) % n]  # edge collapses when its two corners meet
                v = (b[2]-a[2])*e.dx+(b[3]-a[3])*e.dy; L = (b[0]-a[0])*e.dx+(b[1]-a[1])*e.dy
                if v < -1e-9 and (te := -L/v) >= t-1e-7 and (best is None or te < best[0]): best = (te, "edge", li, i)
                p = l[i-1]
                if p.dx*e.dy-p.dy*e.dx < -1e-3:  # inward corner: may run into another wall
                    for lj, m in enumerate(loops):
                        cm = cs if lj == li else live(m)
                        for j, g in enumerate(m):
                            if g is e or g is p or cm[j] is None or cm[(j+1) % len(m)] is None: continue
                            s = a[2]*g.nx+a[3]*g.ny-1; d0 = (a[0]-g.x)*g.nx+(a[1]-g.y)*g.ny
                            if s > -1e-9: continue
                            ts = -d0/s
                            if ts < t-1e-7 or (best and ts >= best[0]): continue
                            x, y = pos(a, ts); g0, g1 = pos(cm[j], ts), pos(cm[(j+1) % len(m)], ts); u = (x-g0[0])*g.dx+(y-g0[1])*g.dy
                            if -1e-4 <= u <= (g1[0]-g0[0])*g.dx+(g1[1]-g0[1])*g.dy+1e-4: best = (ts, "split", li, i, lj, j)
        if best is None: return None
        t1 = max(best[0], t); new = [l for k, l in enumerate(loops) if k != best[2] and (best[1] == "edge" or k != best[4])]
        l = loops[best[2]]; i = best[3]; old = [l]
        if best[1] == "edge": made = [l[:i]+l[i+1:]]
        else:
            m, j = loops[best[4]], best[5]
            if best[4] == best[2]:
                r = l[i:]+l[:i]; j = (j-i) % len(l); made = [r[:j+1], r[j:]]  # e..g and g..p
            else: old.append(m); made = [l[i:]+l[:i]+m[j:]+m[:j+1]]
        done = []
        while made:
            q = made.pop()
            bad = next((k for k in range(len(q)) if corner(q[k-1], q[k]) is None), None) if len(q) > 2 else None
            if len(q) < 3: continue
            if bad is not None:
                if q[bad-1].dx*q[bad].dx+q[bad-1].dy*q[bad].dy > 0 : made.append(q[:bad]+q[bad+1:])  # same direction: one wall continues
                elif area([pos(c, t1) for c in live(q) if c]) > .05: return None
                continue
            if len(q) == 3 and area([pos(c, t1) for c in live(q)]) < 1e-4: continue
            done.append(q)
        keep = keys(done) & keys(old)
        for q in old: flush(q, t1, keep)
        loops = new+done; start(done, t1); t = t1
    else: return None
    got = sum(area([v[:2] for v in tri]) for tri in out)
    if abs(got-total) > .012*total+.05 or any(area([v[:2] for v in tri]) < -.02 for tri in out): return None
    return out, t
if __name__ == "__main__":
    for r in ([[(0,0),(10,0),(10,6),(0,6)]], [[(0,0),(10,0),(10,4),(4,4),(4,10),(0,10)]], [[(0,0),(20,0),(20,20),(0,20)], [(6,6),(6,14),(14,14),(14,6)]], [[(0,0),(12,0),(12,8),(8,8),(8,4),(4,4),(4,8),(0,8)]]):
        x = roof(r); print(x and (len(x[0]), round(x[1], 3)))
