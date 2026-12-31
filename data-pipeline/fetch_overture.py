"""Download Overture Maps layers for the Pordenone area straight from the public S3 bucket."""
import os, sys, json, concurrent.futures as cf
import pyarrow.dataset as ds, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow as pa
from shapely import wkb
from shapely.geometry import mapping
import datetime, decimal
W,S,E,N = 12.44,45.83,12.93,46.10
REL = os.environ.get("OVERTURE_RELEASE","2026-12-16.0")
OUT = sys.argv[1]
T = {"building":"buildings","building_part":"buildings","infrastructure":"base","place":"places","segment":"transportation","water":"base","land_use":"base","land":"base","division_area":"divisions"}
kw = dict(anonymous=True, region="us-west-2")
if os.environ.get("HTTPS_PROXY"): kw["proxy_options"]=os.environ["HTTPS_PROXY"]
if os.environ.get("SSL_CERT_FILE"):
    fs_opts = dict(tls_ca_file_path=os.environ["SSL_CERT_FILE"])
    try: kw["tls_ca_file_path"]=os.environ["SSL_CERT_FILE"]; fs.S3FileSystem(**kw)
    except TypeError:
        kw.pop("tls_ca_file_path"); pa.fs.initialize_s3() if False else None
s3 = fs.S3FileSystem(**kw)
def clean(o):
    if isinstance(o,(datetime.date,datetime.datetime)): return o.isoformat()
    if isinstance(o,decimal.Decimal): return float(o)
    if isinstance(o,bytes): return None
    return str(o)
def run(t):
    d = ds.dataset(f"overturemaps-us-west-2/release/{REL}/theme={T[t]}/type={t}/", filesystem=s3, format="parquet")
    b = lambda k: pc.field("bbox",k)
    f = (b("xmin")<E)&(b("xmax")>W)&(b("ymin")<N)&(b("ymax")>S)
    n=0
    with open(f"{OUT}/{t}.geojsonl","w") as o:
        for batch in d.to_batches(filter=f):
            for r in batch.to_pylist():
                g=wkb.loads(r.pop("geometry")); r.pop("bbox",None)
                o.write(json.dumps({"type":"Feature","properties":r,"geometry":mapping(g)},default=clean)+"\n"); n+=1
    return t,n
with cf.ThreadPoolExecutor(7) as x:
    for r in cf.as_completed([x.submit(run,t) for t in T]):
        try: print(*r.result(),flush=True)
        except Exception as e: print("ERR",str(e)[:400],flush=True)
