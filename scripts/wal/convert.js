// Wallonië: zet open data van SPW (geoservices.wallonie.be, ArcGIS) om naar dezelfde vorm als de andere landen.
// Er is GEEN open live bron voor Waalse files (die feed vraagt een account). Wat er wel in zit:
// - parkings: snelwegparkings met het aantal plaatsen voor vrachtwagens (RES_ROUTIER_REGIONAL_PMQ laag 1)
// - inc: wegvakken waar gelede vrachtwagens > 13 m bij zware sneeuw ("alerte routière") niet op mogen
//   (PLANHIVER_TRONCONS). Of het verbod nu geldt, publiceert SPW niet open; daarom info: true.
// computeWAL({aires, hiver}, nowMs) -> {gen, static: true, files: [], inc, parkings, stats}
function computeWAL(R, now) {
  now = now || Date.now();
  const r4 = x => Math.round(x * 1e4) / 1e4;
  const P = p => [r4(p[0]), r4(p[1])];
  const simp = (pts, n) => { if (pts.length <= n) return pts; const out = []; for (let i = 0; i < n; i++) out.push(pts[Math.round(i * (pts.length - 1) / (n - 1))]); return out; };
  const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'aux', 'sur']);
  const nice = s => String(s || '').trim().toLowerCase().replace(/(^|[\s\-'(])(\p{L}+)/gu, (m, a, w, i) => a + (i && SMALL.has(w) ? w : w[0].toUpperCase() + w.slice(1)));
  const feats = g => (g && Array.isArray(g.features)) ? g.features : [];

  const parkings = [];
  for (const f of feats(R.aires)) {
    const a = f.properties || {}, c = f.geometry && f.geometry.coordinates;
    if (!c || !isFinite(c[0]) || !isFinite(c[1])) continue;
    const pl = +a.NBRE_PLACES_PL || 0;
    parkings.push({ cc: 'WAL', name: nice(a.NOM_TOURISTIQUE || a.NOM), road: String(a.NUMERO_ROUTE || '').trim(), pl, vl: +a.NBRE_PLACES_VL || 0,
      guarded: /^OUI/i.test(String(a.PLACES_PL_SURVEILLEES || '')), douane: a.TYPE === 'DOUA', p: P([+c[1], +c[0]]) });
  }

  // winterwegvakken: T1a + T1b (beide richtingen) en meerdere wegstukken per vak samenvoegen
  const groups = {};
  for (const f of feats(R.hiver)) {
    const a = f.properties || {}, g = f.geometry || {};
    const id = String(a.ID_TRONCON || '').trim(); if (!id) continue;
    const key = id.replace(/[ab]$/, '');
    const paths = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
    const x = groups[key] || (groups[key] = { ids: new Set(), road: '', name: '', paths: [] });
    x.ids.add(id);
    if (!x.name || /a$/.test(id)) { x.name = String(a.DELIMITATION || '').trim(); x.road = (String(a.NOM_COMMUN || '').match(/^\s*([AEN]\d+)/) || [])[1] || ''; }
    for (const p of paths) { const pts = p.map(c => [+c[1], +c[0]]).filter(q => isFinite(q[0]) && isFinite(q[1])); if (pts.length > 1) x.paths.push(pts); }
  }
  // het plan hiver loopt van half oktober tot half april; daarbuiten tonen we de wegvakken niet
  const d = new Date(now), md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  const winter = md >= 1015 || md <= 415;
  const inc = [];
  if (winter) for (const k of Object.keys(groups).sort()) {
    const x = groups[k]; if (!x.paths.length) continue;
    const longest = x.paths.slice().sort((a, b) => b.length - a.length)[0];
    const per = Math.max(2, Math.floor(80 / x.paths.length));
    // meerdere stukken worden een Leaflet multi-lijn (lijst van lijnen)
    inc.push({ cc: 'WAL', t: 'Afsluiting', sub: 'Winterverbod mogelijk', cause: '', com: '', lorry: true, info: true, st: '', en: '',
      p: P(longest[Math.floor(longest.length / 2)]), line: x.paths.length === 1 ? simp(x.paths[0], per).map(P) : x.paths.map(p => simp(p, per).map(P)), road: x.road, name: x.name,
      both: x.ids.size > 1, slip: false });
  }
  return { gen: new Date(now).toISOString().replace(/\.\d+Z$/, 'Z'), static: true, files: [], inc, parkings,
    stats: { aires: feats(R.aires).length, hiver: feats(R.hiver).length, winter } };
}
if (typeof module !== 'undefined') module.exports = { computeWAL };
