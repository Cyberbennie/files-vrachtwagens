# Maakt site/parkings-ee.json: parkings in Estland waar vrachtwagens volgens OpenStreetMap mogen staan (hgv = yes of designated),
# met de hoofdweg (1 of 2 cijfers) waar ze aan liggen, en scripts/ee/plaatsen.json: steden en dorpen, voor de namen bij de meldingen.
# Bron: Overture Maps (open bestanden op Amazon S3), afkomstig uit OpenStreetMap (ODbL), plus de parkings uit EXTRA.
# Alleen nodig om de lijst te verversen. Draaien (1 à 2 minuten, geen account):
#   pip install pyarrow shapely && python3 scripts/ee/maak-parkings.py
# Nieuwe release: pas REL aan (lijst: https://docs.overturemaps.org/release/latest/).
import collections, json, math, os, re
from concurrent.futures import ThreadPoolExecutor
import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
from shapely import Point, Polygon, STRtree, from_wkb, prepare, union_all

REL = 'overturemaps-us-west-2/release/2026-12-16.0/'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W, S, E, N = 21.7, 57.5, 28.3, 59.8
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'))
# omtrek (lon, lat)
land = union_all([Polygon([(x, y) for y, x in p[0]]).buffer(0) for p in json.load(open(os.path.join(ROOT, 'site', 'landen', 'EE.json')))])
near_land = land.buffer(0.03); prepare(land); prepare(near_land)


def rows(theme, columns, key, values):
    """Rijen binnen het vak W-E, S-N met key in values; blokken die er helemaal buiten vallen worden niet opgehaald."""
    def groups(f):
        md = pq.ParquetFile(s3.open_input_file(f.path)).metadata
        ix = {md.schema.column(i).path: i for i in range(md.num_columns)}
        st = lambda r, c: md.row_group(r).column(ix[c]).statistics
        return [(f.path, r) for r in range(md.num_row_groups) if st(r, 'bbox.xmin').min <= E and st(r, 'bbox.xmax').max >= W and st(r, 'bbox.ymin').min <= N and st(r, 'bbox.ymax').max >= S]
    def read(job):
        t = pq.ParquetFile(s3.open_input_file(job[0])).read_row_group(job[1], columns=columns + ['bbox'], use_threads=False)
        out = []
        for x in t.filter(pc.is_in(t[key], pa.array(values))).to_pylist():
            b = x['bbox']; x['p'] = ((b['ymin'] + b['ymax']) / 2, (b['xmin'] + b['xmax']) / 2)
            if W <= x['p'][1] <= E and S <= x['p'][0] <= N: out.append(x)
        return out
    files = [f for f in s3.get_file_info(fs.FileSelector(REL + theme)) if f.size]
    with ThreadPoolExecutor(16) as ex: jobs = [j for l in ex.map(groups, files) for j in l]
    with ThreadPoolExecutor(8) as ex: return [x for l in ex.map(read, jobs) for x in l]


dist = lambda a, b: math.hypot((a[1] - b[1]) * math.cos(math.radians(a[0])) * 111320, (a[0] - b[0]) * 110540)
number = lambda s: int(s) if str(s or '').isdigit() else None
name = lambda x: (x['names'] or {}).get('primary') or ''
# 'Haljala alevik' heet op de borden gewoon Haljala
short = lambda n: re.sub(r' (?:alevik|alev|küla|linn)$', '', n)


def ref(q):
    """Wegnummer zoals op de borden: '1' of '92'. E-nummers, lokale wegen (5 of 7 cijfers) en buitenlandse nummers vallen af."""
    r, net = re.sub(r'\s+', '', q.get('ref') or ''), str(q.get('network') or '').lower()
    if not net.startswith('ee'): return None
    return r if re.fullmatch(r'[1-9]\d?', r) else None


# Staan op de lijst met vrachtwagenparkings van Transpordiamet (Tark Tee), maar in OpenStreetMap niet als parking voor vrachtwagens.
# De wachtplaatsen Koidula en Luhamaa van die lijst staan er bewust niet bij: ze horen bij de grens met Rusland, en die is dicht.
EXTRA = [[59.43302, 24.91946, 'Veneküla', '11', 104, 0], [57.87598, 24.3842, 'Ikla', '4', 50, 0]]

# ---------- wegen ----------
lines = collections.defaultdict(list)
for x in rows('theme=transportation/type=segment/', ['class', 'subclass', 'routes', 'geometry'], 'class', ['motorway', 'trunk', 'primary', 'secondary']):
    if x['subclass'] == 'link': continue
    refs = {ref(q) for q in x['routes'] or []} - {None}
    if not refs: continue
    g = from_wkb(x['geometry'])
    if near_land.contains(g.interpolate(0.5, normalized=True)):
        for r in refs: lines[r].append(g)
tree_g, tree_r = [], []
for r, l in sorted(lines.items()):
    for g in l: tree_g.append(g); tree_r.append(r)

# ---------- plaatsen ----------
places = [(x['p'], short(name(x)), x['class']) for x in rows('theme=divisions/type=division/', ['country', 'subtype', 'class', 'names'], 'country', ['EE']) if x['subtype'] == 'locality' and name(x)]
towns = [p for p in places if p[2] in ('city', 'town', 'village')]

# ---------- vrachtwagenparkings ----------
tree = STRtree(tree_g)
def road_at(p):
    """Hoofdweg binnen ongeveer 300 m, laagste nummer eerst"""
    c = [int(tree_r[i]) for i in tree.query(Point(p[1], p[0]).buffer(0.004)) if tree_g[i].distance(Point(p[1], p[0])) < 0.0035]
    return str(min(c)) if c else ''
found = []
for x in rows('theme=base/type=infrastructure/', ['class', 'names', 'source_tags'], 'class', ['parking']):
    t = dict(x['source_tags'] or [])
    if t.get('hgv') not in ('yes', 'designated') or t.get('access') in ('private', 'no', 'customers', 'permit') or not land.contains(Point(x['p'][1], x['p'][0])): continue
    # "capacity" telt ook auto's; alleen gebruiken als de parking echt voor vrachtwagens is
    cap = number(t.get('capacity:hgv')) or (number(t.get('capacity')) if t['hgv'] == 'designated' else None)
    found.append({'p': x['p'], 'n': name(x), 'cap': cap, 'g': t.get('supervised') == 'yes'})
out = []                        # vakken van dezelfde parking (binnen 200 m) samenvoegen
for f in sorted(found, key=lambda f: (not f['n'], -(f['cap'] or 0), f['p'])):
    near = next((o for o in out if dist(o['p'], f['p']) < 200), None)
    if near is None: out.append(f)
    else:
        near['g'] = near['g'] or f['g']
        if f['cap']: near['cap'] = (near['cap'] or 0) + f['cap']
res = []
for o in sorted(out, key=lambda o: (-o['p'][0], o['p'][1])):
    town = min(towns, key=lambda q: dist(q[0], o['p']))[1]
    n = o['n'] if town.lower() in o['n'].lower() else f"{o['n']} ({town})" if o['n'] else town
    res.append([round(o['p'][0], 5), round(o['p'][1], 5), n, road_at(o['p']), o['cap'], 1 if o['g'] else 0])
res = sorted(res + [e for e in EXTRA if not any(dist(e, r) < 500 for r in res)], key=lambda r: -r[0])
json.dump({'src': 'OpenStreetMap (ODbL) via Overture Maps ' + REL.split('/')[2], 'p': res}, open(os.path.join(ROOT, 'site', 'parkings-ee.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump([[n, round(p[0], 4), round(p[1], 4), c[0]] for p, n, c in sorted(towns, key=lambda t: (t[1], t[0]))], open(os.path.join(ROOT, 'scripts', 'ee', 'plaatsen.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(lines), 'wegen,', len(towns), 'plaatsen,', len(found), 'vakken,', len(res), 'parkings,', sum(1 for r in res if r[4]), 'met aantal plaatsen,', sum(1 for r in res if r[3]), 'met weg')
