// Litouwen: zet de open gegevens van Via Lietuva (de Litouwse wegbeheerder, eismoinfo.lt) om naar dezelfde vorm als de andere landen.
// Werkt in Node en in de browser (geen require nodig).
//
// restrictionsLT(list, tellers, now)     -> {files, inc, stats}   werk, afsluitingen, zwakke bruggen en beperkingen (restrictions.eismoinfo.lt)
// trafficLT(tellers, beperkingen, now)   -> {files, stats}        files uit de snelheid per telpunt (traffic-intensity-service)
//
// - Files: Via Lietuva publiceert zelf geen files. We berekenen ze uit de tellers op de A-wegen (gemiddelde per kwartier): sneller dan 0 maar
//   onder 35 km/u en hoogstens de helft van de maximumsnelheid. Het veld trafficType van de bron gebruiken we niet: dat zegt ook "heavy" bij 107 km/u.
//   Een teller geldt voor het stuk weg dat de bron erbij geeft (meestal 1 km). Vertraging = extra tijd ten opzichte van de maximumsnelheid
//   (hoogstens 90 km/u, die van vrachtwagens), dus een schatting (est: true, getoond met ≈).
// - roadClosed staat ook bij werk waar het verkeer er gewoon langs kan. "Weg dicht" tonen we alleen als er geen maximumsnelheid
//   of breedte bij staat; anders "Soms of deels dicht", want de tijden staan alleen in de tekst (bv. werkdagen van 7 tot 18 uur).
// - De codes LD en SVKD legt de bron nergens uit; daar doen we niets mee.
// - In de omschrijving staan namen en telefoonnummers van aannemers; die laten we weg.

const r4LT = x => Math.round(x * 1e4) / 1e4;
const distLT = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoLT = s => { const d = typeof s === 'number' ? s : Date.parse(s || ''); return isFinite(d) ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
const inLT = p => p[0] > 53.8 && p[0] < 56.5 && p[1] > 20.8 && p[1] < 26.9;
const numLT = x => String(x).replace('.', ',');

// LKS94 (EPSG:3346, meters) -> [lat, lon]
function lksLT(E, N) {
  const a = 6378137, f = 1 / 298.257222101, k = 0.9998, e2 = f * (2 - f), ep = e2 / (1 - e2), e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const mu = N / k / (a * (1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256));
  const p = mu + (3 * e1 / 2 - 27 * e1 ** 3 / 32) * Math.sin(2 * mu) + (21 * e1 ** 2 / 16 - 55 * e1 ** 4 / 32) * Math.sin(4 * mu) + 151 * e1 ** 3 / 96 * Math.sin(6 * mu);
  const s = Math.sin(p), c = Math.cos(p), t = Math.tan(p) ** 2, C = ep * c * c, n = a / Math.sqrt(1 - e2 * s * s), r = a * (1 - e2) / (1 - e2 * s * s) ** 1.5, d = (E - 500000) / (n * k);
  const lat = p - n * Math.tan(p) / r * (d * d / 2 - (5 + 3 * t + 10 * C - 4 * C * C - 9 * ep) * d ** 4 / 24);
  const lon = (d - (1 + 2 * t + C) * d ** 3 / 6) / c;
  return [r4LT(lat * 180 / Math.PI), r4LT(24 + lon * 180 / Math.PI)];
}

// "54.62 24.96 54.63 24.97 ..." -> [[lat, lon], ...], uitgedund tot een punt per 60 meter
function lineLT(s) {
  const n = String(s || '').trim().split(/\s+/).map(Number), out = [];
  for (let i = 0; i + 1 < n.length; i += 2) {
    const p = [r4LT(n[i]), r4LT(n[i + 1])], o = out[out.length - 1];
    if (inLT(p) && (!o || distLT(o, p) > 60 || (i + 3 >= n.length && (o[0] !== p[0] || o[1] !== p[1])))) out.push(p);
  }
  return out;
}

// "A1 Vilnius–Kaunas–Klaipėda 113.500-113.800km." -> weg, traject en kilometers; "0001037004 A01_113.669_04 (Sitkūnų I sankr.) ..." is een op- of afrit
function streetLT(s) {
  s = String(s || '').replace(/\*/g, '').replace(/\s+/g, ' ').trim();
  const km = s.match(/(\d+\.\d+)-(\d+\.\d+) ?km/), slip = s.match(/^\d{10} (A?)0*(\d+)_[\d.]+_\d+(?: \(([^)]+)\))?/);
  const a = km ? +km[1] : null, b = km ? +km[2] : null;
  if (slip) return { road: slip[1] + slip[2], route: '', junction: slip[3] || '', a: null, b: null, slip: true };
  const m = s.match(/^(A\d{1,2}|\d{3,4}) (.*?)(?: ?\d+\.\d+-\d+\.\d+ ?km.*)?$/);
  return { road: m ? m[1] : '', route: m ? m[2].trim() : s, junction: '', a, b, slip: false };
}
// A-wegen (magistralės) en wegen met drie cijfers (krašto keliai) zijn de doorgaande wegen; vier cijfers is lokaal
const mainLT = r => /^(A\d+|\d{3})$/.test(r);

// plaatsnaam: het dichtstbijzijnde telpunt dat naar een plaats heet (binnen 6 km)
function townsLT(sites) {
  const out = [];
  for (const s of sites || []) {
    const m = String(s.name || '').match(/^\p{Lu}\p{Ll}{3,}(?: \p{Lu}?\p{Ll}{3,})?(?=$| \d| I+$| A\d)/u);
    if (m && !/smart|mobil|gatv|fort|aplink/i.test(s.name) && inLT([s.x, s.y])) out.push([m[0], s.x, s.y]);
  }
  return out;
}
function townLT(towns, p) {
  let best = '', bd = 6000;
  for (const t of towns) { const d = distLT(p, [t[1], t[2]]); if (d < bd) { bd = d; best = t[0]; } }
  return best;
}
// omschrijving zonder aannemer en telefoonnummers; alleen "Kelio remontas" (wegwerk) zegt niets extra's
function detLT(s) {
  s = String(s || '').replace(/\s+/g, ' ').replace(/(?:Darbų (?:vykdytoja|rangova)\S*|Darbus (?:atlieka|vykdo)|Budint|(?:UAB|AB|RUAB)[ ,„"“]).*$/u, '').replace(/(?:tel\S* ?(?:nr\S*)? ?)?\+?370[\d ]{6,}/gi, '').trim();
  return /^(?:(?:kapitalinis )?kelio (?:remontas|darbai|taisymas|rekonstravimas|rekonstrukcija)|remonto darbai)?\W*$/i.test(s) ? '' : s.slice(0, 900);
}

const LIMIT_LT = { weightLimit: ['Gewichtsbeperking', 't', 60], axleWeightLimit: ['Aslastbeperking', 't', 13], heightLimit: ['Hoogtebeperking', 'm', 4.5], widthLimit: ['Breedtebeperking', 'm', 3] };
const CAUSE_LT = { weakBridge: 'Zwakke brug', damagedBridge: 'Schade aan brug', damagedRoadSurface: 'Schade aan wegdek', infrastructureDamageType: 'Schade aan wegdek', flooding: 'Water op de weg' };
const activeLT = (x, now) => !(Date.parse(x.startTime) > now + 5 * 60e3) && !(Date.parse(x.endTime) <= now);

function restrictionsLT(list, sites, now) {
  now = now || Date.now();
  const files = [], inc = new Map(), towns = townsLT(sites), stats = { items: list.length, skipped: 0, unknown: [] };
  for (const x of list) {
    const loc = x.location || {}, line = lineLT(loc.polyline);
    if (!activeLT(x, now) || !line.length) { stats.skipped++; continue; }
    const s = streetLT(loc.street), hw = mainLT(s.road), mid = line[Math.floor(line.length / 2)], R = x.restrictions || [], work = x.type === 'CONSTRUCTION';
    const vals = t => R.filter(r => r.restrictionType === t && +r.value > 0).map(r => +r.value), low = t => Math.min(...vals(t));
    const kms = s.a == null ? '' : 'km ' + numLT(+s.a.toFixed(1)) + (s.b.toFixed(1) !== s.a.toFixed(1) ? '–' + numLT(+s.b.toFixed(1)) : '');
    const name = [s.junction || [townLT(towns, mid), kms].filter(Boolean).join(', '), s.route && `(${s.route})`].filter(Boolean).join(' ');
    const det = detLT(x.description), cause = work ? 'Wegwerkzaamheden' : CAUSE_LT[x.subtype] || '', ev = [];
    // dicht én een maximumsnelheid of breedte: alleen op bepaalde uren of voor een deel dicht; de uren staan hooguit in de tekst
    const shut = x.type === 'ROAD_CLOSED' || R.some(r => r.restrictionType === 'roadClosed'), passes = vals('speedLimit').length > 0 || vals('widthLimit').length > 0;
    if (shut && passes) ev.push('Soms of deels dicht');
    if (/šviesofor/i.test(x.description)) ev.push('Tijdelijk verkeerslicht');
    if (vals('speedLimit').length) ev.push(`max. ${low('speedLimit')} km/h`);
    const width = low('widthLimit'), maxw = width > 3 && width <= 4.5 ? { maxw: numLT(width) } : {};
    const rec = (t, sub, extra) => {
      const r = { cc: 'LT', road: s.road, name, ...(hw ? {} : { hw: false }), t, sub, cause: '', com: '', lorry: false, st: isoLT(x.startTime), en: isoLT(x.endTime), p: mid, line: line.length > 1 ? line : null,
        both: loc.direction === 'BOTH_DIRECTIONS', slip: s.slip, ev, ...maxw, ...(det ? { det } : {}), ...extra };
      // dezelfde beperking staat soms twee keer in de bron: de strengste (of anders de eerste) blijft
      const key = [s.road, s.junction, kms, sub].join('|'), old = inc.get(key);
      if (!old || (extra.val || 0) < (old.val || 0)) inc.set(key, r);
    };
    if (x.type === 'JAM') { files.push({ cc: 'LT', road: s.road, name, ...(hw ? {} : { hw: false }), delay: 0, est: true, nd: true, len: 0, cs: null, ty: 'File', trend: '', st: isoLT(x.startTime), segs: [{ h: true, p: line.length > 1 ? line : [line[0], line[0]] }] }); continue; }
    if (x.type === 'ACCIDENT') { rec('Ongeval', '', {}); continue; }

    let done = false;
    for (const [type, [sub, unit, max]] of Object.entries(LIMIT_LT)) {
      const v = low(type);
      if (v <= max) { done = true; rec('Afsluiting', sub, { lorry: true, cause, val: v, ev: [`max. ${numLT(v)} ${unit}`, ...ev] }); }
    }
    if (shut && !passes) {
      const border = /pasienio (?:kontrolės )?punkt|\bPKP\b/i.test(x.description);
      rec('Afsluiting', border ? 'Grensovergang dicht' : s.slip ? 'Op- of afrit dicht' : 'Weg dicht', { cause: border ? '' : cause, ev: [] });
      continue;
    }
    if (done) continue;
    if (work) {
      // werk: op de A-wegen altijd, op de wegen met drie cijfers alleen als je er iets van merkt
      if (/^A/.test(s.road) || (hw && (ev.length || maxw.maxw))) rec('Afsluiting', 'Wegwerkzaamheden', {});
      else stats.skipped++;
    } else if (x.type === 'HAZARD') {
      // slechte wegen en zwakke bruggen staan er vaak jaren: die horen bij werk en afsluitingen, niet bij "Ongeval & pech"
      if (hw || x.subtype === 'flooding') rec(x.subtype === 'flooding' ? 'Obstakel op de weg' : 'Afsluiting', cause || 'Verkeersmelding', {});
      else stats.skipped++;
    } else { stats.unknown.push(x.type + ' ' + x.subtype); rec('Obstakel op de weg', 'Verkeersmelding', {}); }
  }
  return { files, inc: [...inc.values()].map(({ val, ...r }) => r), stats };
}

const SLOW_LT = 35, OLD_LT = 45 * 60e3;
function trafficLT(sites, restrictions, now) {
  now = now || Date.now();
  const towns = townsLT(sites), by = {}, stats = { sites: sites.length, used: 0, newest: 0 };
  // tijdelijke maximumsnelheid bij werk: 30 km/u waar je 30 mag is geen file
  const works = (restrictions || []).filter(x => activeLT(x, now)).map(x => ({ ...streetLT((x.location || {}).street), v: Math.min(...(x.restrictions || []).filter(r => r.restrictionType === 'speedLimit' && +r.value > 0).map(r => +r.value)) })).filter(x => x.a != null && isFinite(x.v));
  for (const s of sites) {
    const t = Date.parse(s.date || '');
    if (!(t <= now + 5 * 60e3) || now - t > OLD_LT) continue;
    stats.newest = Math.max(stats.newest, t);
    if (!/^A\d+$/.test(s.roadNr || '')) continue;
    for (const g of s.roadSegments || []) {
      const v = +g.averageSpeed, a = Math.min(g.kmFrom, g.kmTo), b = Math.max(g.kmFrom, g.kmTo);
      // snelheid 0 = niet gemeten (sommige tellers tellen alleen auto's); minder dan 10 auto's in een kwartier zegt te weinig
      if (!(v > 0) || !(g.numberOfVehicles >= 10) || !(b > a) || b - a > 10) continue;
      stats.used++;
      const lim = Math.min(90, +g.winterSpeed || 90, +g.summerSpeed || 90, ...works.filter(w => w.road === s.roadNr && w.a < b && w.b > a).map(w => w.v));
      const ends = [lksLT(g.startX, g.startY), lksLT(g.endX, g.endY)];
      (by[s.roadNr + g.direction] = by[s.roadNr + g.direction] || []).push({ road: s.roadNr, route: String(s.roadName || '').replace(/\*/g, '').split('–'), fwd: g.direction !== 'BACKWARD', a, b, km: s.km, v, lim, t, p: [s.x, s.y], ends: ends.every(inLT) ? ends : [[r4LT(s.x), r4LT(s.y)]] });
    }
  }
  const files = [];
  for (const l of Object.values(by)) {
    // rijdt het verkeer bij een teller vlak ernaast wel door, dan is er geen file maar een teller die niet klopt
    const slow = l.filter(q => q.v < SLOW_LT && q.v <= q.lim / 2 && !l.some(o => o !== q && o.v >= 60 && Math.abs(o.km - q.km) < 0.5)).sort((x, y) => x.a - y.a);
    const runs = [];
    for (const q of slow) { const r = runs[runs.length - 1]; if (r && q.a - r[r.length - 1].b <= 1) r.push(q); else runs.push([q]); }
    for (const r of runs) {
      let end = r[0].a, len = 0, delay = 0;
      for (const q of r) { const d = Math.max(0, q.b - Math.max(end, q.a)); end = Math.max(end, q.b); len += d; delay += d * 3600 * (1 / q.v - 1 / q.lim); }
      if (delay < 60) continue;
      const q = r[0], cs = Math.round(r.reduce((s, x) => s + x.v, 0) / r.length), to = q.route.length > 1 ? (q.fwd ? q.route[q.route.length - 1] : q.route[0]).trim() : '';
      const a = numLT(+q.a.toFixed(1)), b = numLT(+end.toFixed(1)), pts = r.flatMap(x => x.ends);
      files.push({ cc: 'LT', road: q.road, name: [townLT(towns, q.p), `km ${q.fwd ? a : b}–${q.fwd ? b : a}`].filter(Boolean).join(', ') + (to ? ' → ' + to : ''), delay: Math.round(delay), est: true, len: Math.round(len * 1000), cs,
        ty: cs < 15 ? 'Stilstaand verkeer' : 'Langzaam rijdend verkeer', trend: '', st: isoLT(Math.max(...r.map(x => x.t))), segs: [{ h: cs < 20, p: pts.length > 1 ? pts : [pts[0], pts[0]] }] });
    }
  }
  return { files: files.sort((a, b) => b.delay - a.delay), stats };
}

if (typeof module !== 'undefined') module.exports = { restrictionsLT, trafficLT, streetLT, detLT, lksLT };
