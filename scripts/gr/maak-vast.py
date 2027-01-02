# Maakt de vaste gegevens voor Griekenland: site/parkings-gr.json (vrachtwagenparkings) en scripts/gr/punten.json (meetpunten Attiki Odos en knooppunten op de A3).
# Bron: nationaal toegangspunt data.nap.gov.gr: Hellastron (CC BY 4.0), "Parking areas for trucks" (ODbL 1.0) en Attiki Odos VDS Metadata (ODbL 1.0).
# Alleen nodig om de lijsten te verversen. Draaien (geen account): pip install openpyxl xlrd && python3 scripts/gr/maak-vast.py
import io, json, math, os, re, urllib.request
import openpyxl, xlrd

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
NAP = 'https://data.nap.gov.gr/dataset/'
H = NAP + '68247ad4-5b06-46df-bb9a-2d119cbc07cc/resource/'
get = lambda u: urllib.request.urlopen(urllib.request.Request(u, headers={'User-Agent': 'files-vrachtwagens'}), timeout=90).read()
book = lambda u: openpyxl.load_workbook(io.BytesIO(get(u)), read_only=False)
rows = lambda u: [r for r in book(u).worksheets[0].iter_rows(values_only=True)][1:]
num = lambda s: float(str(s).replace('°', '').strip())
km = lambda s: float(re.match(r'(\d+)\+(\d+)', str(s))[1]) + float(re.match(r'(\d+)\+(\d+)', str(s))[2]) / 1000
dist = lambda a, b: math.hypot((a[1] - b[1]) * math.cos(math.radians(a[0])) * 111320, (a[0] - b[0]) * 110540)
def road(s):
    """'Ε75/Α1' (Griekse letters) -> 'A1'"""
    return re.findall(r'A\d+', str(s).replace('Α', 'A'))[0]

# namen zoals op de borden in Latijnse letters (de bron heeft alleen Grieks, meestal in de tweede naamval)
NAMEN = {
    'ΜΑΝΔΡΑΣ': 'Mandra', 'ΜΑΓΟΥΛΑΣ': 'Magoula', 'ΑΣΠΡΟΠΥΡΓΟΥ': 'Aspropyrgos', 'ΠΕΡΙΦ. ΑΙΓΑΛΕΩ': 'Aigaleo (A65)', 'Λ. ΦΥΛΗΣ': 'Fyli', 'Λ. ΔΗΜΟΚΡΑΤΙΑΣ': 'Dimokratias', 'ΜΕΤΑΜΟΡΦΩΣΗΣ': 'Metamorfosi (A1)',
    'Λ. ΗΡΑΚΛΕΙΟΥ': 'Irakleio', 'Λ. ΚΥΜΗΣ': 'Kymis', 'Λ. ΚΗΦΙΣΙΑΣ': 'Kifisias', 'Λ. ΠΕΝΤΕΛΗΣ': 'Pentelis', 'Λ.Δ. ΠΛΑΚΕΝΤΙΑΣ': 'Plakentias', 'ΑΝΘΟΥΣΑΣ': 'Anthousa', 'Λ. ΜΑΡΑΘΩΝΟΣ': 'Marathonos', 'ΛΕΟΝΤΑΡΙΟΥ': 'Leontari',
    'ΚΑΝΤΖΑΣ': 'Kantza', 'ΠΑΙΑΝΙΑΣ': 'Paiania', 'ΜΑΡΚΟΠΟΥΛΟΥ': 'Markopoulo', 'ΝΟΤΙΑΣ ΠΥΛΗΣ': 'Airport', 'Λ. ΚΑΤΕΧΑΚΗ': 'Katechaki', 'ΠΑΠΑΓΟΥ': 'Papagou', 'ΔΗΜΟΚΡΙΤΟΥ': 'Dimokritos', 'ΑΓ. ΠΑΡΑΣΚΕΥΗΣ': 'Agia Paraskevi',
    'ΓΛΥΚΩΝ ΝΕΡΩΝ': 'Glyka Nera', 'ΠΑΛΛΗΝΗΣ': 'Pallini', 'Λ. ΝΑΤΟ': 'Leof. NATO'}
PARK = {'Αλμυρ': 'Almyros', 'Νίκαια': 'Nikaia', 'Ευαγγελισμ': 'Evangelismos', 'Σκοτίνα': 'Skotina', 'Κορινός': 'Korinos', 'ΑΣΠΡΟΠΥΡΓ': 'Aspropyrgos', 'ΜΕΣΟΓΕΙΩΝ': 'Mesogeia', 'Πλατάνου': 'Platanos', 'Σοφάδων': 'Sofades', 'Σπαθοβουν': 'Spathovouni',
    'Αλέα': 'Alea', 'Νεστάνης': 'Nestani', 'Αρφαρών': 'Arfara', 'Πελλάνας': 'Pellana', 'Ευηνοχωρίου': 'Evinochori', 'Αμβρακίας': 'Amvrakia', 'Αμφιλοχίας': 'Amfilochia', 'Φιλιππιάδας': 'Filippiada', 'Επισκοπικού': 'Episkopiko',
    'Βαρυμπόμπης': 'Varympompi', 'Καπανδριτίου': 'Kapandriti', 'Μαλακάσας': 'Malakasa', 'Σχηματαρίου': 'Schimatari', 'Αταλάντης': 'Atalanti', 'Μεγάρων': 'Megara', 'Ζευγολατιού': 'Zevgolatio', 'Βέλου': 'Velo', 'Ακράτας': 'Akrata',
    'Αιγίου': 'Aigio', 'Ψαθοπύργου': 'Psathopyrgos', 'Ανατολικό': 'Rio–Antirrio', 'Δυτικό': 'Rio–Antirrio', 'Αναστασίας': 'Agia Anastasia', 'Ταξιάρχη': 'Taxiarchis', 'Κοζάνης': 'Kozani', 'Ανάληψης': 'Analipsi', 'Βαγιοχωρίου': 'Vagiochori',
    'Μουσθένης': 'Moustheni', 'Αμαξάδων': 'Amaxades', 'Αμαράντων': 'Amaranta', 'Δωρικού': 'Doriko'}
KANT = {'Αθήνα': 'Athens', 'Θεσσαλονίκη': 'Thessaloniki', 'Ελευσίνα': 'Elefsina', 'Αεροδρόμιο': 'Airport', 'Κήποι': 'Kipoi', 'Ηγουμενίτσα': 'Igoumenitsa', 'Εγνατία': 'Egnatia (A2)', 'Λαμία': 'Lamia', 'Καλαμάτα': 'Kalamata', 'Ευρώτας': 'Sparti',
    'Μεγαλόπολη': 'Megalopoli', 'Ιωάννινα': 'Ioannina', 'Αντίρριο': 'Antirrio', 'Ριο': 'Rio', 'Κόρινθος': 'Korinthos', 'Πάτρα': 'Patras'}
find = lambda d, s: next((v for k, v in d.items() if k.lower() in str(s).lower()), None)

# ---------- parkings ----------
# aantal vrachtwagenplaatsen bij de verzorgingsplaatsen: "Parking areas for trucks", één tabblad per snelweg
cap = {}
wb = book(NAP + 'aff3e2b8-0a42-4d2f-a472-85dba6900f8d/resource/fefe8fbc-818b-407b-9316-ca5a17ea2351/download/parking-areas-for-trucks-across-the-motorways-in-greece.xlsx')
strip = lambda s: str(s or '').lower().translate(str.maketrans('άέήίόύώς', 'αεηιουωσ'))
plek = lambda s: next((v for k, v in PARK.items() if strip(k) in strip(s)), None)
for n in ('Μορέας', 'Ολυμπία_Οδός'):
    for r in wb[n].iter_rows(values_only=True):
        m = re.search(r'προς ([^)]+)', str(r[0] or ''))
        if m and isinstance(r[4], (int, float)): cap[plek(r[0]), {'Eleusina': 'Athens'}.get(find(KANT, m[1]), find(KANT, m[1]))] = int(r[4])
for r in wb['Νέα_και_Ιονία_Οδός'].iter_rows(values_only=True):
    for i, c in enumerate(r[:-2]):
        if str(c).strip() in ('ΙΟΝΙΑ', 'ΑΘΕ', 'Ε65', 'E65') and isinstance(r[i + 2], (int, float)):
            right = strip(r[i + 1]).startswith('δεξ')
            cap[plek(r[i - 1]), {'ΙΟΝΙΑ': ('Ioannina', 'Antirrio'), 'ΑΘΕ': ('Thessaloniki', 'Athens')}.get(str(c).strip(), ('Egnatia (A2)', 'Lamia'))[0 if right else 1]] = int(r[i + 2])
cap = {(a, 'Athens' if b == 'Elefsina' else 'Korinthos' if (a, b) == ('Megara', 'Patras') else b): v for (a, b), v in cap.items()}

res = []
def add(p, n, to, rd, c):
    same = next((o for o in res if o['p'] == p and o['r'] == rd), None)      # de bron geeft soms één punt voor beide kanten van de weg
    if same: same['to'] = None; same['c'] = (same['c'] or 0) + c if c and same['c'] else None
    else: res.append({'p': p, 'n': n, 'to': to, 'r': rd, 'c': c})
for r in rows(H + '34ffbe38-9f43-4486-8dae-e6e4a3390817/download/hellastron-parkings.xlsx'):
    if not r[1] or not str(r[8] or '').strip().isdigit() or int(r[8]) < 1: continue       # alleen met vrachtwagenplaatsen
    n = plek(r[1]) or f"km {round(km(r[2]))}"
    add([round(num(r[11]), 5), round(num(r[12]), 5)], n, find(KANT, r[5]), road(r[4]), int(r[8]))
for r in rows(H + '8806eb28-0404-4808-876b-0291b2999767/download/hellastron-motoristservicestations.xlsx'):
    if not r[1] or str(r[16]) != '1': continue
    n, to, rd, p = plek(r[1]), find(KANT, r[5]), road(r[4]), [round(num(r[6]), 5), round(num(r[7]), 5)]
    if any(o['n'] == n and o['r'] == rd for o in res if dist(o['p'], p) < 1500 and o['to'] in (to, None)): continue   # staat al in de eerste lijst
    add(p, n, to, rd, cap.get((n, to)))
out = [[*o['p'], o['n'] + (f" → {o['to']}" if o['to'] else ''), o['r'], o['c'], 0] for o in sorted(res, key=lambda o: (-o['p'][0], o['p'][1]))]
json.dump({'src': 'Hellastron (CC BY 4.0), data.nap.gov.gr (ODbL 1.0)', 'p': out}, open(os.path.join(ROOT, 'site', 'parkings-gr.json'), 'w'), ensure_ascii=False, separators=(',', ':'))

# ---------- meetpunten Attiki Odos ----------
def egsa(E, N):
    """Grieks stelsel GGRS87 (EPSG:2100) -> [lat, lon] in WGS84"""
    a, f, k, FE = 6378137, 1 / 298.257222101, 0.9996, 500000
    e2 = f * (2 - f); ep = e2 / (1 - e2); e1 = (1 - math.sqrt(1 - e2)) / (1 + math.sqrt(1 - e2))
    mu = N / k / (a * (1 - e2 / 4 - 3 * e2**2 / 64 - 5 * e2**3 / 256))
    p = mu + (3 * e1 / 2 - 27 * e1**3 / 32) * math.sin(2 * mu) + (21 * e1**2 / 16 - 55 * e1**4 / 32) * math.sin(4 * mu) + 151 * e1**3 / 96 * math.sin(6 * mu)
    s, c, t = math.sin(p), math.cos(p), math.tan(p)**2; C = ep * c * c; n = a / math.sqrt(1 - e2 * s * s); r = a * (1 - e2) / (1 - e2 * s * s)**1.5; d = (E - FE) / (n * k)
    lat = p - n * math.tan(p) / r * (d * d / 2 - (5 + 3 * t + 10 * C - 4 * C * C - 9 * ep) * d**4 / 24)
    lon = math.radians(24) + (d - (1 + 2 * t + C) * d**3 / 6) / c
    # verschuiving van GGRS87 naar WGS84: -199.87, 74.79, 246.62 m
    x, y, z = (a / math.sqrt(1 - e2 * math.sin(lat)**2) * math.cos(lat) * math.cos(lon) - 199.87, a / math.sqrt(1 - e2 * math.sin(lat)**2) * math.cos(lat) * math.sin(lon) + 74.79, a / math.sqrt(1 - e2 * math.sin(lat)**2) * (1 - e2) * math.sin(lat) + 246.62)
    la = math.atan2(z, math.hypot(x, y) * (1 - e2))
    for _ in range(5): la = math.atan2(z + e2 * a / math.sqrt(1 - e2 * math.sin(la)**2) * math.sin(la), math.hypot(x, y))
    return [round(math.degrees(la), 5), round(math.degrees(math.atan2(y, x)), 5)]
# letter in de naam van het meetpunt = rijbaan: [weg, richting]. Op- en afritten hebben een andere naam en tellen niet mee
BAAN = {'E': ['A6', 'Elefsina'], 'A': ['A6', 'Airport'], 'N': ['A65', ''], 'Z': ['A65', ''], 'B': ['A62', ''], 'Y': ['A62', ''], 'X': ['A62', ''], 'P': ['A62', ''], 'K': ['A62', ''], 'M': ['A62', '']}
inter = [(road(r[4]), num(r[9]), num(r[10]), r[1].strip(), km(r[2])) for r in rows(H + 'd5580f69-dd40-44d7-a08a-8f17c028f105/download/hellastron-interchanges.xlsx') if r[1] and re.search(r'\d+\+\d+', str(r[2]))]
ao = [i for i in inter if i[0] in ('A6', 'A62', 'A65') and i[3] in NAMEN]
sheet = xlrd.open_workbook(file_contents=get(NAP + '031acf81-5a20-4fad-aae0-def7823c4e7e/resource/4cb08ab4-435a-4d03-bc7f-a9c9172b8740/download/attiki-odos-vds-metadata.xls')).sheet_by_index(0)
pts = []
for i in range(3, sheet.nrows):
    r = sheet.row_values(i); m = re.match(r'VDS ([A-Z]) (\d+\.\d+)$', str(r[2]).strip())
    if not m: continue
    p = egsa(r[4], r[5]); near = min(ao, key=lambda q: dist(q[1:3], p) + (0 if q[0] == BAAN[m[1]][0] else 500))
    pts.append([int(r[1]), m[1], float(m[2]), *p, NAMEN[near[3]]])
pts.sort(key=lambda q: (q[1], q[2]))
# knooppunten op de A3 (E65): de borden daar hebben geen coördinaten in de bron, alleen de kilometer
a3 = sorted([round(i[4], 3), round(i[1], 5), round(i[2], 5)] for i in inter if i[0] == 'A3')
# ten noorden van km 111 staan de knooppunten nog niet in de bron: gemeten langs de lijn van de A3 in Overture Maps (weggegevens van OpenStreetMap)
a3 += [[120, 39.6174, 21.7491], [134, 39.6904, 21.6315], [142, 39.7324, 21.5713], [145.8, 39.757, 21.5397], [159.6, 39.8626, 21.5733], [163.6, 39.8879, 21.5447], [175, 39.9455, 21.44], [180, 39.9657, 21.3947]]
json.dump({'baan': BAAN, 'vds': pts, 'a3': a3}, open(os.path.join(ROOT, 'scripts', 'gr', 'punten.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print(len(out), 'parkings,', sum(1 for o in out if o[4]), 'met aantal plaatsen;', len(pts), 'meetpunten;', len(a3), 'knooppunten A3')
