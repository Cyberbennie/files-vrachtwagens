# Maakt site/parkings-ie.json: parkings in Ierland waar vrachtwagens volgens OpenStreetMap mogen staan (hgv = yes, designated of only),
# met de snelweg (M7) of nationale weg (N25) waar ze aan liggen. Bron: Overture Maps (open bestanden op Amazon S3), afkomstig uit
# OpenStreetMap (ODbL). Een officiële open lijst is niet gevonden.
# Alleen nodig om de lijst te verversen. Draaien (1 à 2 minuten, geen account):
#   pip install pyarrow shapely && python3 scripts/ie/maak-parkings.py
# Nieuwe release: pas REL aan (lijst: https://docs.overturemaps.org/release/latest/).
import collections, json, math, os, re
from concurrent.futures import ThreadPoolExecutor
import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
from shapely import Point, Polygon, STRtree, from_wkb, prepare, union_all

REL = 'overturemaps-us-west-2/release/2026-12-16.0/'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W, S, E, N = -10.7, 51.35, -5.95, 55.45
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'))
# omtrek (lon, lat)
land = union_all([Polygon([(x, y) for y, x in p[0]]).buffer(0) for p in json.load(open(os.path.join(ROOT, 'site', 'landen', 'IE.json')))])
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
ALGEMEEN = {'hgv', 'hgv only', 'hgv parking', 'hgv park', 'parking', 'car park', 'truck parking', 'truck park', 'truck stop', 'lorry park', 'lorry parking'}   # geen echte naam: dan alleen de plaats


def ref(q):
    """Wegnummer zoals op de borden: 'M7' (snelweg) of 'N25' (nationale weg); R- en L-wegen, E-nummers en Noord-Ierse wegen vallen af."""
    r = re.sub(r'\s+', '', q.get('ref') or '').upper()
    return r if re.fullmatch(r'[MN]\d{1,2}', r) else None


# ---------- wegen ----------
lines = collections.defaultdict(list)
for x in rows('theme=transportation/type=segment/', ['class', 'subclass', 'routes', 'geometry'], 'class', ['motorway', 'trunk', 'primary']):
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
places = [(x['p'], name(x), x['class']) for x in rows('theme=divisions/type=division/', ['country', 'subtype', 'class', 'names'], 'country', ["IE"]) if x['subtype'] == 'locality' and name(x)]
towns = [p for p in places if p[2] in ('city', 'town', 'village')]

# ---------- vrachtwagenparkings ----------
tree = STRtree(tree_g)
def road_at(p):
    """snelweg (M) of nationale weg (N) binnen ongeveer 300 m, snelwegen eerst"""
    c = [(tree_r[i][0] != 'M', int(tree_r[i][1:]), tree_r[i]) for i in tree.query(Point(p[1], p[0]).buffer(0.004)) if tree_g[i].distance(Point(p[1], p[0])) < 0.0035]
    return min(c)[2] if c else ''
# Officiële verzorgingsplaatsen van wegbeheerder TII die in OpenStreetMap geen vrachtwagenkenmerk hebben. De TII-norm DN-GEO-03028 eist minstens 12 vrachtwagenplaatsen
# (of 10 per kant); het echte aantal is niet gepubliceerd, dus dat blijft leeg. Lijst: https://www.tii.ie/roads-tolling/operations-and-maintenance/motorway-service-areas/
# Lusk (M1) en Athlone (M6) horen er ook bij, maar staan al in OpenStreetMap. Plek: Overture Maps (places).
TII = [((53.93192, -6.41674), 'Castlebellingham Service Area'), ((53.92357, -6.41167), 'Castlebellingham Service Area'), ((53.41329, -6.88214), 'Enfield Service Area'), ((53.41127, -6.8765), 'Enfield Service Area'),
       ((53.08804, -6.75566), 'Kilcullen Service Area'), ((52.75103, -6.20329), 'Gorey Service Area')]
NAAM = {'Lusk': 'Lusk Service Area', 'Castledaly': 'Athlone Service Area'}   # de twee TII-plaatsen uit OpenStreetMap
found = [{'p': p, 'n': n, 'cap': None, 'g': False} for p, n in TII]
for x in rows('theme=base/type=infrastructure/', ['class', 'names', 'source_tags'], 'class', ['parking']):
    t = dict(x['source_tags'] or [])
    if t.get('hgv') not in ('yes', 'designated', 'only') or t.get('access') in ('private', 'no', 'permit') or (t.get('access') == 'customers' and t['hgv'] != 'only') or not land.contains(Point(x['p'][1], x['p'][0])): continue
    # "capacity" telt ook auto's; alleen gebruiken als de parking echt voor vrachtwagens is
    cap = number(t.get('capacity:hgv')) or (number(t.get('capacity')) if t['hgv'] in ('designated', 'only') else None)
    found.append({'p': x['p'], 'n': '' if name(x).lower() in ALGEMEEN else name(x), 'cap': cap, 'g': t.get('supervised') == 'yes'})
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
    n = NAAM.get(town) or o['n'] if town in NAAM or 'Service Area' in o['n'] or town.lower() in o['n'].lower() else f"{o['n']} ({town})" if o['n'] else town
    res.append([round(o['p'][0], 5), round(o['p'][1], 5), n, road_at(o['p']) or ('M1' if n == 'Lusk Service Area' else ''), o['cap'], 1 if o['g'] else 0])
json.dump({'src': 'OpenStreetMap (ODbL) via Overture Maps ' + REL.split('/')[2], 'p': res}, open(os.path.join(ROOT, 'site', 'parkings-ie.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(lines), 'wegen,', len(towns), 'plaatsen,', len(found), 'vakken,', len(res), 'parkings,', sum(1 for r in res if r[4]), 'met aantal plaatsen,', sum(1 for r in res if r[3]), 'met weg')
