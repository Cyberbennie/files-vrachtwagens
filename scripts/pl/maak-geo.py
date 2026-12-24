# Maakt scripts/pl/geo.json: hiermee zoekt convert.js een plaatsnaam bij een melding (GDDKiA geeft alleen weg, kilometer en coördinaat).
# - junctions: knooppunten en afritten van snelwegen (A) en expreswegen (S), uit de open gegevens van KPD GDDKiA
# - places: steden en stadjes uit OpenStreetMap via Overture Maps (open bestanden op Amazon S3, ODbL)
# Alleen nodig om de lijst te verversen, bv. als er een nieuw stuk snelweg open is. Draaien (ongeveer 1 minuut, geen account):
#   pip install pyarrow && python3 scripts/pl/maak-geo.py
# Nieuwe release: pas REL aan (lijst: https://docs.overturemaps.org/release/latest/).
import json, os, urllib.request
import pyarrow.compute as pc, pyarrow.dataset as ds, pyarrow.fs as fs

REL = 'overturemaps-us-west-2/release/2026-12-16.0/'
HERE = os.path.dirname(os.path.abspath(__file__))
s3 = fs.S3FileSystem(anonymous=True, region='us-west-2', proxy_options=os.environ.get('HTTPS_PROXY'))
bbox = lambda k: ds.field('bbox', k)
t = ds.dataset(REL + 'theme=divisions/type=division/', filesystem=s3, format='parquet').to_table(
    columns=['names', 'class', 'bbox'],
    filter=(bbox('xmin') > 14.0) & (bbox('xmax') < 24.3) & (bbox('ymin') > 48.9) & (bbox('ymax') < 55.0)
        & (pc.field('country') == 'PL') & (pc.field('subtype') == 'locality') & pc.field('class').isin(['city', 'town']))
places = sorted([x['names']['primary'], round((x['bbox']['ymin'] + x['bbox']['ymax']) / 2, 3), round((x['bbox']['xmin'] + x['bbox']['xmax']) / 2, 3)] for x in t.to_pylist())

with urllib.request.urlopen('https://kpd.gddkia.gov.pl/amp/api/waypoints/junctions.json', timeout=60) as r:
    j = json.load(r)['response']
junctions = sorted([x['road_number'], x['mileage'], x['name'].strip(), round(x['latitude'], 3), round(x['longitude'], 3)] for x in j
                   if x['mileage'] is not None and x['road_number'][0] in 'AS' and 'proj' not in x['road_number'])
json.dump({'src': 'Krajowy Punkt Dostępowy GDDKiA; OpenStreetMap (ODbL) via Overture Maps ' + REL.split('/')[2], 'junctions': junctions, 'places': places},
          open(os.path.join(HERE, 'geo.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(junctions), 'knooppunten,', len(places), 'plaatsen')
