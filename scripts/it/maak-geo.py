# Maakt scripts/it/geo.json: Italiaanse wegen (A, RA, SS, NSA), afritten en plaatsen, om de namen in de CCISS-berichten
# op de kaart te kunnen zetten. Bron: Overture Maps (open bestanden op Amazon S3), grotendeels OpenStreetMap (ODbL).
# Alleen nodig als er veel nieuwe wegen of afritten zijn. Draaien (ongeveer 5 minuten, geen account):
#   pip install pyarrow requests numpy shapely && python3 scripts/it/maak-geo.py
# Nieuwe release: pas REL aan (lijst: https://docs.overturemaps.org/release/latest/).
import requests,io,os,re,sys,json,math,tempfile,threading,collections
import numpy as np
from shapely import from_wkb,get_coordinates,Polygon,contains_xy,prepare,union_all
import pyarrow.parquet as pq, pyarrow as pa, pyarrow.compute as pc
from concurrent.futures import ThreadPoolExecutor
B='https://overturemaps-us-west-2.s3.amazonaws.com/'; REL='release/2026-12-16.0/'
ROOT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..')
TMP=os.path.join(tempfile.gettempdir(),'overture-it'); os.makedirs(TMP,exist_ok=True)
loc=threading.local()
def S():
    if not hasattr(loc,'s'): loc.s=requests.Session()
    return loc.s
def ls(p):
    out=[];tok=None
    while True:
        r=S().get(B,params={'list-type':2,'prefix':REL+p,**({'continuation-token':tok} if tok else {})}).text
        out+=[(k,int(s)) for k,s in re.findall(r'<Key>(.*?)</Key>.*?<Size>(\d+)</Size>',r)]
        m=re.search(r'<NextContinuationToken>(.*?)<',r)
        if not m: return out
        tok=m[1]
class F(io.RawIOBase):
    def __init__(s,k,n): s.k,s.n,s.p=k,n,0
    def readable(s): return True
    def seekable(s): return True
    def seek(s,o,w=0): s.p=o if w==0 else s.p+o if w==1 else s.n+o; return s.p
    def tell(s): return s.p
    def read(s,n=-1):
        if n<0: n=s.n-s.p
        if n==0: return b''
        for i in range(4):
            try:
                r=S().get(B+s.k,headers={'Range':f'bytes={s.p}-{s.p+n-1}'},timeout=60); r.raise_for_status(); break
            except Exception:
                if i==3: raise
        s.p+=len(r.content); return r.content
def it(p,cols,box=(6.6,35.4,18.6,47.1),filt=None,workers=16):
    fs=ls(p)
    def meta(f):
        pf=pq.ParquetFile(F(*f)); g=[]
        for i in range(pf.metadata.num_row_groups):
            rg=pf.metadata.row_group(i); st={rg.column(j).path_in_schema:rg.column(j).statistics for j in range(rg.num_columns) if rg.column(j).path_in_schema.startswith('bbox.')}
            if st['bbox.xmin'].min<box[2] and st['bbox.xmax'].max>box[0] and st['bbox.ymin'].min<box[3] and st['bbox.ymax'].max>box[1]: g.append(i)
        return f,g,pf.schema_arrow
    with ThreadPoolExecutor(workers) as ex: ms=list(ex.map(meta,fs))
    jobs=[(f,i) for f,g,_ in ms for i in g]
    print(p,len(fs),'files',len(jobs),'rowgroups',file=sys.stderr)
    def rd(j):
        t=pq.ParquetFile(F(*j[0])).read_row_group(j[1],columns=cols+['bbox'],use_threads=False)
        b=t['bbox'].combine_chunks(); x,y=pc.struct_field(b,'xmin'),pc.struct_field(b,'ymin')
        m=pc.and_(pc.and_(pc.greater(x,box[0]),pc.less(x,box[2])),pc.and_(pc.greater(y,box[1]),pc.less(y,box[3])))
        t=t.filter(m); return filt(t) if filt else t
    with ThreadPoolExecutor(workers) as ex: return pa.concat_tables(ex.map(rd,jobs))

# ---------- ophalen ----------
def haal(naam, pad, cols, box, filt):
    f = os.path.join(TMP, naam + '.parquet')
    if not os.path.exists(f): pq.write_table(it(pad, cols, box=box, filt=filt), f)
    return f
isin = lambda k, v: (lambda t: t.filter(pc.is_in(t[k], pa.array(v))))
BOX = (6.6, 35.4, 18.6, 47.1)
SEG = haal('seg', 'theme=transportation/type=segment/', ['class', 'subclass', 'routes', 'geometry'], (6.6, 36.5, 18.6, 47.1), isin('class', ['motorway', 'trunk', 'primary', 'secondary']))
INFRA = haal('infra', 'theme=base/type=infrastructure/', ['class', 'names'], BOX, isin('class', ['motorway_junction', 'toll_booth']))
DIV = haal('div', 'theme=divisions/type=division/', ['country', 'subtype', 'class', 'names'], BOX, isin('country', ['IT']))

# ---------- omzetten ----------
rings=json.load(open(os.path.join(ROOT,'site','landen','IT.json'))); print(type(rings),len(rings),str(rings[0])[:80])
polys=[]
for r in rings:
    a=r if isinstance(r[0][0],(int,float)) else r[0]
    polys.append(Polygon([(p[1],p[0]) for p in a]).buffer(0.02))
IT=union_all(polys); prepare(IT)
def key(s):
    s=re.sub(r'\s+','',s or '')
    m=re.match(r'^(A|SS|RA|NSA|T)(\d+)(.*)$',s)
    if not m: return None
    x=m[3].lower()
    x=re.sub(r'[^a-z]','',x)
    return m[1]+str(int(m[2]))+x
t=pq.read_table(SEG,columns=['class','subclass','routes','geometry'])
pts=collections.defaultdict(dict)
rt=t['routes'].to_pylist(); geo=t['geometry'].to_pylist(); sub=t['subclass'].to_pylist()
for q,g,sc in zip(rt,geo,sub):
    if not q or sc=='link': continue
    ks={key(x['ref']) for x in q if x.get('ref') and not str(x.get('network') or '').startswith(('HR','SI','DZ','TN','FR','AT','CH','BA','e-road'))}-{None}
    if not ks: continue
    c=get_coordinates(from_wkb(g))
    # tussenpunten om de ~400 m
    out=[]
    for a,b in zip(c[:-1],c[1:]):
        n=max(1,int(math.hypot((b[0]-a[0])*80,(b[1]-a[1])*111)/0.4))
        for i in range(n): out.append(a+(b-a)*i/n)
    out.append(c[-1]); out=np.array(out)
    ok=contains_xy(IT,out[:,0],out[:,1])
    for k in ks:
        for (x,y),o in zip(out,ok):
            if o: pts[k].setdefault((round(y*(120 if k[0]=='A' else 80)),round(x*(90 if k[0]=='A' else 60))),(round(y,3),round(x,3)))
allp=np.array([p for k,v in pts.items() for p in v.values()]); 
grid=collections.defaultdict(list)
for k,v in pts.items():
    for p in v.values(): grid[(int(p[0]*20),int(p[1]*20))].append((k,p))
def near(la,lo,km):
    d={}
    for i in range(-1,2):
        for j in range(-1,2):
            for k,p in grid.get((int(la*20)+i,int(lo*20)+j),()):
                e=math.hypot((p[0]-la)*111,(p[1]-lo)*80)
                if e<km and e<d.get(k,9e9): d[k]=e
    return d
J=collections.defaultdict(dict)
for f in (INFRA,):
    for r in pq.read_table(f).to_pylist():
        n=r['names'] and r['names']['primary']; la,lo=r['bbox']['ymin'],r['bbox']['xmin']
        if r['class']=='toll_booth' and not n: continue
        if not n or not contains_xy(IT,lo,la): continue
        for k,d in near(la,lo,1.2).items():
            if k[0] in 'AR' or 1: J[k].setdefault(n,[]).append((la,lo))
jun={k:[[n,round(float(np.mean([p[0] for p in l])),3),round(float(np.mean([p[1] for p in l])),3)] for n,l in v.items()] for k,v in J.items()}
D=pq.read_table(DIV).to_pylist(); pl=[]
for r in D:
    if r['subtype'] not in('locality','microhood','neighborhood','macrohood') : continue
    la,lo=r['bbox']['ymin'],r['bbox']['xmin']
    big=r['class'] in('city','town'); lim=6 if big else 4 if r['class']=='village' else 1.5 if r['class']=='hamlet' else 0.8
    if near(la,lo,lim): pl.append([r['names']['primary'],round(la,3),round(lo,3),1 if big else 0])
def enc(v): # verschil-codering in duizendsten graad
    v=sorted(v.values()); o=[];a=b=0
    for y,x in v:
        y,x=round(y*1000),round(x*1000); o+=[y-a,x-b]; a,b=y,x
    return o
js=json.dumps({'roads':{k:enc(v) for k,v in sorted(pts.items())},'jun':jun,'places':sorted(pl)},ensure_ascii=False,separators=(',',':'))
