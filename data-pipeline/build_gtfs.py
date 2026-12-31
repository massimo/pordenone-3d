"""TPL FVG GTFS folder -> small JSON files for the map (stops + timetable + route shapes)."""
import csv, json, sys, collections, datetime
from shapely.geometry import LineString
D, OUT = sys.argv[1].rstrip("/")+"/", sys.argv[2]
W,S,E,N = 12.44,45.83,12.93,46.10
rd = lambda f: csv.DictReader(open(D+f,encoding="utf-8-sig"))
allst={r["stop_id"]:r for r in rd("stops.txt")}
inside={k for k,r in allst.items() if W<float(r["stop_lon"])<E and S<float(r["stop_lat"])<N}
routes={r["route_id"]:r for r in rd("routes.txt")}; trips={r["trip_id"]:r for r in rd("trips.txt")}
sec=lambda t:(lambda h,m,s:h*60+m+(s>=30))(*map(int,t.split(":")))
rows=collections.defaultdict(list)
for r in rd("stop_times.txt"):
    rows[r["trip_id"]].append((int(r["stop_sequence"]),r["stop_id"],r["departure_time"] or r["arrival_time"],r["pickup_type"]))
keep={t for t,l in rows.items() if any(x[1] in inside for x in l)}
dates=collections.defaultdict(set)
for r in rd("calendar_dates.txt"):
    if r["exception_type"]=="1": dates[r["service_id"]].add(r["date"])
class Ix(dict):
    def __call__(s,k):
        if k not in s: s[k]=len(s)
        return s[k]
R,H,V,P,ST=Ix(),Ix(),Ix(),Ix(),Ix()
for s in sorted(inside): ST(s)
UP={"Cc":"CC"}
def nice(n):
    out=[]
    for w in n.title().replace("'S","'s").split():
        out.append(w.lower() if out and w.lower() in("di","del","della","dei","al","alla","in","a","da","e","dir.","fr","delle","sul") else w)
    return " ".join(out)
T=[]
for t in sorted(keep):
    x=trips[t]; l=sorted(rows[t])
    if any(not y[2] for y in l): l=[y for y in l if y[2]]
    tm=[sec(y[2]) for y in l]
    T.append([t.split(":",1)[1],R(x["route_id"]),H(x["trip_headsign"]),V(x["service_id"]),P(x["shape_id"]),[ST(y[1]) for y in l],[tm[0]]+[b-a for a,b in zip(tm,tm[1:])]])
stops=[[s,nice(allst[s]["stop_name"]),round(float(allst[s]["stop_lon"]),5),round(float(allst[s]["stop_lat"]),5),1 if s in inside else 0] for s in ST]
feed=next(rd("feed_info.txt")); d0=min(min(dates[v]) for v in V); 
base=datetime.date(int(d0[:4]),int(d0[4:6]),int(d0[6:]))
days=lambda v:sorted((datetime.date(int(d[:4]),int(d[4:6]),int(d[6:]))-base).days for d in dates[v])
by=collections.defaultdict(set)
for t in T:
    for s in t[5]: by[s].add(t[1])
rt=[[r.split(":",1)[1],routes[r]["route_short_name"],nice(routes[r]["route_long_name"]),"#"+(routes[r]["route_color"] or "00AA13"),"#"+(routes[r]["route_text_color"] or "FFFFFF")] for r in R]
json.dump({"stops":[s+[sorted(by[i])] for i,s in enumerate(stops)],"routes":rt},open(OUT+"/stops.json","w"),ensure_ascii=False,separators=(",",":"))
json.dump({"from":base.isoformat(),"to":feed["feed_end_date"],"version":feed["feed_version"],"headsigns":[nice(h) for h in H],"services":[days(v) for v in V],"trips":T},open(OUT+"/timetable.json","w"),ensure_ascii=False,separators=(",",":"))
pts=collections.defaultdict(list)
for r in rd("shapes.txt"):
    if r["shape_id"] in P: pts[r["shape_id"]].append((int(r["shape_pt_sequence"]),float(r["shape_pt_lon"]),float(r["shape_pt_lat"])))
def enc(c):
    o=[];px=py=0
    for x,y in c:
        x=round(x*1e5);y=round(y*1e5);o+=[x-px,y-py];px,py=x,y
    return o
sh=[enc(LineString([(a,b) for _,a,b in sorted(pts[s])]).simplify(.00004).coords) if len(pts[s])>1 else [] for s in P]
json.dump(sh,open(OUT+"/shapes.json","w"),separators=(",",":"))
print(len(T),"trips",len(stops),"stops",len(rt),"routes",len(sh),"shapes",sum(map(len,sh))//2,"pts")
