# Maakt scripts/rs/wegen.json: de genummerde wegen van Servië (A1, M1, 21, 130 ...) als vereenvoudigde lijnen, {nummer: [[lat, lon, lat, lon, ...] x 10.000]}.
# Daarmee legt convert.js een melding van Putevi Srbije op de goede weg. Bron: Overture Maps (open bestanden op Amazon S3), afkomstig uit OpenStreetMap (ODbL).
# Draaien (halve minuut, geen account):   pip install pyarrow shapely && python3 scripts/rs/maak-wegen.py
#
# De kaart van Putevi Srbije heeft geen coördinaten maar plekken op een eigen plaatje. De omrekening (RASTER in convert.js) is op 2-1-2027 berekend door
# 75 meldingen zo goed mogelijk op de weg met hun nummer te leggen: de helft ligt dan binnen 300 meter, 95% binnen 1,7 km.
import collections, json, os, re
from concurrent.futures import ThreadPoolExecutor
import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
from shapely import LineString, from_wkb
from shapely.ops import linemerge

REL = 'overturemaps-us-west-2/release/2026-12-16.0/theme=transportation/type=segment/'
DEST = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'wegen.json')
W, S, E, N = 18.8, 42.2, 23.05, 46.25
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'))


def groups(f):
    md = pq.ParquetFile(s3.open_input_file(f.path)).metadata
    ix = {md.schema.column(i).path: i for i in range(md.num_columns)}
    st = lambda r, c: md.row_group(r).column(ix[c]).statistics
    return [(f.path, r) for r in range(md.num_row_groups) if st(r, 'bbox.xmin').min <= E and st(r, 'bbox.xmax').max >= W and st(r, 'bbox.ymin').min <= N and st(r, 'bbox.ymax').max >= S]


def read(job):
    t = pq.ParquetFile(s3.open_input_file(job[0])).read_row_group(job[1], columns=['class', 'routes', 'geometry', 'bbox'], use_threads=False)
    t = t.filter(pc.is_in(t['class'], pa.array(['motorway', 'trunk', 'primary', 'secondary', 'tertiary'])))
    return [x for x in t.to_pylist() if x['bbox']['xmax'] >= W and x['bbox']['xmin'] <= E and x['bbox']['ymax'] >= S and x['bbox']['ymin'] <= N]


files = [f for f in s3.get_file_info(fs.FileSelector(REL)) if f.size]
with ThreadPoolExecutor(16) as ex: jobs = [j for l in ex.map(groups, files) for j in l]
with ThreadPoolExecutor(8) as ex: segs = [x for l in ex.map(read, jobs) for x in l]
roads = collections.defaultdict(list)
for x in segs:
    for q in {(re.sub(r'\s', '', q.get('ref') or '').replace('А', 'A'), (q.get('network') or '')[:2]) for q in x['routes'] or []}:
        if q[1] == 'RS' and re.fullmatch(r'[AM]\d{1,2}|[1-4]\d|[1-4]\d\d', q[0]): roads[q[0]].append(from_wkb(x['geometry']))
out = {}
for r in sorted(roads, key=lambda r: (len(r), r)):
    m = linemerge(roads[r])
    out[r] = [[round(v * 1e4) for x, y in LineString(l).simplify(0.0008).coords for v in (y, x)] for l in (m.geoms if hasattr(m, 'geoms') else [m])]
with open(DEST, 'w') as f: json.dump(out, f, separators=(',', ':'))
print(len(out), 'wegen,', sum(len(l) // 2 for r in out.values() for l in r), 'punten,', os.path.getsize(DEST) // 1000, 'kB')
