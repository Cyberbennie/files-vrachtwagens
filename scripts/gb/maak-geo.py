# Maakt uit Overture Maps (open bestanden op Amazon S3), afkomstig uit OpenStreetMap (ODbL):
# - site/parkings-gb.json: parkings in het Verenigd Koninkrijk waar vrachtwagens volgens OpenStreetMap mogen staan (hgv = yes of designated), met de M- of A-weg
# - scripts/gb/geo.json: de genummerde afritten per snelweg in Engeland (Noord-Ierland heeft ook een M1 en M2), {"M3": {"12": [lat, lon]}}, om "M3 J13-J12" op een matrixbord een plek te geven
# - scripts/gb/geo-ni.json: Noord-Ierland. TrafficwatchNI geeft geen coördinaten, alleen "A0001, LISBURN ROAD, BELFAST"; daarom per M- en A-weg
#   de straatnamen met punten erop, de afritten en de plaatsen
# Alleen nodig om de lijsten te verversen. Draaien (1 à 2 minuten, geen account):
#   pip install pyarrow shapely && python3 scripts/gb/maak-geo.py
# Nieuwe release: pas REL aan (lijst: https://docs.overturemaps.org/release/latest/).
import collections, json, math, os, re
from concurrent.futures import ThreadPoolExecutor
import pyarrow as pa, pyarrow.compute as pc, pyarrow.fs as fs, pyarrow.parquet as pq
from shapely import Point, STRtree, from_wkb, prepare, union_all

REL = 'overturemaps-us-west-2/release/2026-12-16.0/'
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
W, S, E, N = -8.7, 49.8, 1.9, 60.9
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'))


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


# omtrek (lon, lat): afritten alleen in Engeland, parkings in alle vier de landsdelen
REGIONS = ['GB-ENG', 'GB-SCT', 'GB-WLS', 'GB-NIR']
areas = [(x['region'], from_wkb(x['geometry'])) for x in rows('theme=divisions/type=division_area/', ['region', 'subtype', 'class', 'geometry'], 'region', REGIONS) if x['class'] == 'land' and x['subtype'] == 'region']
assert {r for r, _ in areas} == set(REGIONS), 'niet van elk landsdeel een omtrek gevonden'
ni = union_all([g for r, g in areas if r == 'GB-NIR'])
eng, land = union_all([g for r, g in areas if r == 'GB-ENG']).buffer(0.01), union_all([g for _, g in areas])
near_land = land.buffer(0.01)
for g in (eng, ni, land, near_land): prepare(g)

dist = lambda a, b: math.hypot((a[1] - b[1]) * math.cos(math.radians(a[0])) * 111320, (a[0] - b[0]) * 110540)
number = lambda s: int(s) if str(s or '').isdigit() else None
name = lambda x: (x['names'] or {}).get('primary') or ''


def ref(r):
    """'M25', 'A1(M)' of 'A14'; kleine wegen (B, C) vallen af"""
    r = re.sub(r'\s+', '', r or '').upper()
    if re.fullmatch(r'[MA]\d{1,4}(\(M\)|M)?', r): return re.sub(r'(?<=\d)M$', '(M)', r)


# ---------- wegen ----------
lines = collections.defaultdict(list)
streets = collections.defaultdict(lambda: collections.defaultdict(list))   # Noord-Ierland: weg -> straat -> punten
for x in rows('theme=transportation/type=segment/', ['class', 'subclass', 'names', 'routes', 'geometry'], 'class', ['motorway', 'trunk', 'primary', 'secondary']):
    if x['subclass'] == 'link': continue
    refs = {ref(q.get('ref')) for q in x['routes'] or []} - {None}
    if not refs: continue
    g = from_wkb(x['geometry'])
    if near_land.contains(g.interpolate(0.5, normalized=True)):
        for r in refs: lines[r].append(g)
        q = g.interpolate(0.5, normalized=True)
        if ni.contains(q):
            for r in refs: streets[r][name(x).upper()].append((q.y, q.x))
tree_g, tree_r = [], []
for r, l in sorted(lines.items()):
    for g in l: tree_g.append(g); tree_r.append(r)

# ---------- plaatsen ----------
places = [(x['p'], name(x).removeprefix('County Borough of '), x['class']) for x in rows('theme=divisions/type=division/', ['country', 'subtype', 'class', 'names'], 'country', ['GB']) if x['subtype'] == 'locality' and name(x)]
towns = [p for p in places if p[2] in ('city', 'town', 'village')]

# ---------- vrachtwagenparkings ----------
tree = STRtree(tree_g)
def metres(g, p):
    q = g.interpolate(g.project(Point(p[1], p[0])))
    return dist((q.y, q.x), p)
def road_at(p):
    """snelweg of A-weg binnen ongeveer 300 m, snelwegen eerst"""
    c = [(not re.search(r'^M|\(M\)', tree_r[i]), int(re.search(r'\d+', tree_r[i])[0]), tree_r[i]) for i in tree.query(Point(p[1], p[0]).buffer(0.008)) if metres(tree_g[i], p) < 300]
    return min(c)[2] if c else ''
found, juncs, juncs_ni = [], *(collections.defaultdict(lambda: collections.defaultdict(list)) for _ in 'ab')
for x in rows('theme=base/type=infrastructure/', ['class', 'names', 'source_tags'], 'class', ['parking', 'motorway_junction']):
    t = dict(x['source_tags'] or [])
    if x['class'] == 'motorway_junction':
        here = Point(x['p'][1], x['p'][0])
        roads = {tree_r[i] for i in tree.query(here.buffer(0.002)) if re.search(r'^M|\(M\)', tree_r[i]) and metres(tree_g[i], x['p']) < 40} if eng.contains(here) or ni.contains(here) else ()
        for j in re.split(r'[;,/]', t.get('ref') or ''):
            j = re.sub(r'^J\s*|\s+', '', j.strip().upper())
            if re.fullmatch(r'\d{1,2}[A-Z]?', j):
                for r in roads: (juncs_ni if ni.contains(here) else juncs)[r][j].append(x['p'])
        continue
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
json.dump({'src': 'OpenStreetMap (ODbL) via Overture Maps ' + REL.split('/')[2], 'p': res}, open(os.path.join(ROOT, 'site', 'parkings-gb.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(lines), 'wegen,', len(towns), 'plaatsen,', len(found), 'vakken,', len(res), 'parkings,', sum(1 for r in res if r[4]), 'met aantal plaatsen,', sum(1 for r in res if r[3]), 'met weg')
# een afrit heeft in beide richtingen een eigen punt: het midden is precies genoeg. Liggen ze ver uit elkaar, dan klopt er iets niet
def middle(found):
    geo = {}
    for r, js in sorted(found.items()):
        for j, ps in sorted(js.items(), key=lambda q: (int(re.match(r'\d+', q[0])[0]), q[0])):
            c = (sum(p[0] for p in ps) / len(ps), sum(p[1] for p in ps) / len(ps))
            if max(dist(c, p) for p in ps) < 3000: geo.setdefault(r, {})[j] = [round(c[0], 4), round(c[1], 4)]
    return geo
geo, geo_ni = middle(juncs), middle(juncs_ni)
def thin(ps):
    """punten op minstens 300 m van elkaar"""
    out = []
    for p in sorted(ps):
        if all(dist(p, q) >= 300 for q in out): out.append(p)
    return [[round(p[0], 4), round(p[1], 4)] for p in out]
ni_places = collections.defaultdict(list)
for p, n, c in places:
    if ni.contains(Point(p[1], p[0])): ni_places[n.upper()].append([round(p[0], 4), round(p[1], 4)])
json.dump({'roads': {r: {n: thin(ps) for n, ps in sorted(q.items())} for r, q in sorted(streets.items())}, 'junc': geo_ni, 'places': dict(sorted(ni_places.items()))}, open(os.path.join(ROOT, 'scripts', 'gb', 'geo-ni.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('Noord-Ierland:', len(streets), 'wegen,', sum(map(len, streets.values())), 'straten,', sum(map(len, geo_ni.values())), 'afritten,', len(ni_places), 'plaatsen')
json.dump(geo, open(os.path.join(ROOT, 'scripts', 'gb', 'geo.json'), 'w'), separators=(',', ':'))
print(len(geo), 'snelwegen,', sum(map(len, geo.values())), 'afritten')
