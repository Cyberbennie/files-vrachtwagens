// Denemarken: zet de open GeoJSON-lagen van Vejdirektoratet (de Deense rijkswegenbeheerder, trafikinfo.dk) om naar dezelfde vorm als de andere landen.
// Dekt de rijkswegen (snelwegen, E-wegen en routes) in heel Denemarken, en de wegwerkzaamheden van de gemeente Kopenhagen.
// Werkt in Node en in de browser (geen require nodig).
//
// makeGeoDK(geo.json)          -> zoekhulp voor wegnummers en plaatsen
// eventsDK(layers, geo, now)   -> {files, inc, stats}    layers = {naam: {point: FeatureCollection, line: FeatureCollection}}
//
// - Elke melding heeft een omschrijving in vaste alinea's: plaats ("E45 Østjyske Motorvej fra Horsens mod Aarhus mellem <51> X og Y"),
//   omstandigheden ("Uheld, Spor spærret, Kun 1 farbart spor"), toelichting en de verwachte eindtijd.
// - Bij de wegwerkzaamheden van Vejdirektoratet zelf ontbreekt de eerste alinea: weg en plaats komen dan uit geo.json
//   (OpenStreetMap via Overture Maps, zie maak-geo.py).
// - Files: Vejdirektoratet geeft extra reistijd als klasse ("op til 10 min.", "10-30 min."). Die tonen we zoals hij is (dt);
//   delay is het midden en dient alleen om te sorteren en op te tellen. Zonder klasse: nd (geen minuten), we verzinnen niets.
// - Er is geen algemeen rijverbod in Denemarken; de regels die wel gelden staan als vaste tekst in site/i18n.js.

const r4DK = x => Math.round(x * 1e4) / 1e4;
const distDK = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoDK = t => t == null || !isFinite(t) ? '' : new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
const lenDK = l => l.slice(1).reduce((s, p, i) => s + distDK(l[i], p), 0);

// "24-12-2026 kl. 13:52" (Deense tijd, zelfde zomertijdregels als de rest van de EU) -> UTC in ms
function timeDK(s) {
  const m = String(s || '').match(/^(\d\d)-(\d\d)-(\d{4}) kl\. (\d\d):(\d\d)$/);
  if (!m) return null;
  const y = +m[3], lastSun = mo => 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay();
  const t = Date.UTC(y, m[2] - 1, +m[1], +m[4], +m[5]);
  return t - (t >= Date.UTC(y, 2, lastSun(2), 2) && t < Date.UTC(y, 9, lastSun(9), 3) ? 2 : 1) * 3600e3;
}

// ---------- wegen en plaatsen ----------
function makeGeoDK(g) {
  const parts = [];
  for (const road in g.roads) for (const v of g.roads[road]) {
    const l = [];
    for (let i = 0, a = 0, b = 0; i < v.length; i += 2) { a += v[i]; b += v[i + 1]; l.push([a / 1e4, b / 1e4]); }
    const la = l.map(p => p[0]), lo = l.map(p => p[1]);
    parts.push({ road, l, box: [Math.min(...la) - .003, Math.min(...lo) - .005, Math.max(...la) + .003, Math.max(...lo) + .005] });
  }
  return { parts, places: g.places };
}
// afstand van punt p tot lijnstuk a-b in meters
function segDK(p, a, b) {
  const k = Math.cos(p[0] * Math.PI / 180) * 111320, ax = (a[1] - p[1]) * k, ay = (a[0] - p[0]) * 110540, dx = (b[1] - a[1]) * k, dy = (b[0] - a[0]) * 110540;
  const q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / q)) : 0;
  return Math.hypot(ax + t * dx, ay + t * dy);
}
// genummerde weg waar de punten op liggen (gemiddeld binnen 40 m); bij twee nummers op dezelfde weg wint de E-weg, dan het laagste nummer
function roadAtDK(pts, geo) {
  const step = Math.max(1, Math.floor(pts.length / 8)), smp = pts.filter((p, i) => i % step === 0), sum = {};
  for (const p of smp) {
    const near = {};
    for (const s of geo.parts) {
      if (p[0] < s.box[0] || p[0] > s.box[2] || p[1] < s.box[1] || p[1] > s.box[3]) continue;
      for (let i = 1; i < s.l.length; i++) { const d = segDK(p, s.l[i - 1], s.l[i]); if (d < (near[s.road] ?? 300)) near[s.road] = d; }
    }
    for (const r in near) { sum[r] = sum[r] || { n: 0, d: 0 }; sum[r].n++; sum[r].d += near[r]; }
  }
  const c = Object.entries(sum).map(([road, s]) => ({ road, d: (s.d + (smp.length - s.n) * 300) / smp.length })).filter(x => x.d < 40).sort((a, b) => a.d - b.d);
  const rank = r => (r[0] === 'E' ? 0 : 1000) + +r.match(/\d+/)[0];
  return c.filter(x => x.d < c[0].d + 10).sort((a, b) => rank(a.road) - rank(b.road)).map(x => x.road)[0] || '';
}
function townDK(p, geo) {
  let n = '', d = 15000;
  for (const [name, la, lo] of geo.places) { const e = distDK(p, [la, lo]); if (e < d) { d = e; n = name; } }
  return n;
}

// ---------- tekst ----------
const plainDK = s => s.replace(/<periodDescription>[\s\S]*?<\/periodDescription>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const COND = /^(Vejarbejde|Anlægsarbejde|Uheld|Kø\b|Spor |Vejen er|Kun \d|Indsnævret|Havareret|Tabt gods|Redningsarbejde|Kraftig|Sidevind|Vand på|Levende dyr|Personer på|Midlertidig|Der arbejdes|Indtil)/;
function parasDK(html) {
  const ps = [...String(html || '').matchAll(/<p>([\s\S]*?)<\/p>/g)].map(m => plainDK(m[1]));
  const loc = ps.length && !COND.test(ps[0]) ? ps.shift() : '';
  return { loc, cond: (ps[0] || '').replace(/,\s*(?=,|$)/g, ''), more: ps.slice(1).filter(Boolean).join(' ') };
}
// "E45 Østjyske Motorvej fra Horsens mod Aarhus mellem <51> Skanderborg N og Aarhus Vest" -> weg E45, "Skanderborg N – Aarhus Vest (→ Aarhus)"
function placeDK(loc) {
  const m = loc.match(/^(E ?\d{2}|Rute \d{1,3})\b\s*/i), road = m ? (/^e/i.test(m[1]) ? 'E' + m[1].replace(/\D/g, '') : 'Rute ' + m[1].replace(/\D/g, '')) : '';
  const ramp = /\b(tilkørsel|frakørsel|rampe)\b/i.test(loc);
  let s = loc.slice(m ? m[0].length : 0).replace(/<\d+[a-z]?>\s*/gi, '').replace(/ i retning mod /gi, ' mod ').replace(/\bmotorvejskryds /gi, '').replace(/\s*\((?:vestfra|østfra|nordfra|sydfra)\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
  if (/^kryds\b/i.test(s)) return { road, name: s, ramp };
  let to = '', between = '', at = '';
  let q = s.match(/\s*,?\s*\b(?:tilkørsel|frakørsel)\s+(.+)$/i); if (q) { at = q[1]; s = s.slice(0, q.index); }
  q = s.match(/\s*\bmellem (.+?) og (.+)$/); if (q) { between = q[1] + ' – ' + q[2]; s = s.slice(0, q.index); }
  q = s.match(/\s*\b(?:fra (.+?) )?mod (?!\/)(.+)$/); if (q) { to = q[2]; if (!between && !at && q[1]) between = q[1]; s = s.slice(0, q.index); }
  const name = [between || at || s, to && `(→ ${to})`].filter(Boolean).join(' ').trim();
  return { road, name: name || loc, ramp };
}
// eerste regel die past; waarde = Nederlandse sleutel die op de site vertaald wordt
const pick = (l, s) => (l.find(([r]) => r.test(s)) || [])[1] || '';
const CAUSE_DK = [[/vejarbejde|anlægsarbejde|asfalt/i, 'Wegwerkzaamheden'], [/uheld/i, 'Ongeval'], [/havareret|langsomtkørende/i, 'Voertuig met pech'], [/tabt gods/i, 'Verloren lading'], [/oversvøm|vand på/i, 'Water op de weg'], [/blæst|vind/i, 'Harde wind'], [/sne/i, 'Sneeuw'], [/redningsarbejde|oprydning/i, 'Bergingswerkzaamheden'], [/politi/i, 'Politie-inzet']];
const INC_DK = [
  [/uheld/i, ['Ongeval', '']], [/havareret/i, ['Gestrand voertuig', '']], [/langsomtkørende/i, ['Obstakel op de weg', 'Langzaam rijdend voertuig']], [/tabt gods|genstande på/i, ['Obstakel op de weg', 'Verloren lading']],
  [/genstande kastes/i, ['Obstakel op de weg', 'Er wordt met voorwerpen gegooid']], [/dyr/i, ['Obstakel op de weg', 'Dieren op de weg']], [/personer|fodgænger|cyklist/i, ['Obstakel op de weg', 'Personen op de weg']],
  [/spøgelsesbilist|modkørende|forkerte? (side|retning)/i, ['Obstakel op de weg', 'Spookrijder']], [/olie/i, ['Obstakel op de weg', 'Oliespoor']], [/vand på|oversvøm/i, ['Obstakel op de weg', 'Water op de weg']],
  [/sidevind|blæst|storm|vind/i, ['Obstakel op de weg', 'Harde wind']], [/brand/i, ['Obstakel op de weg', 'Brand op of bij de weg']], [/\bsne|snefygning/i, ['Obstakel op de weg', 'Sneeuw']], [/glat|\bis\b/i, ['Obstakel op de weg', 'Gladheid']],
  [/tåge/i, ['Obstakel op de weg', 'Mist']], [/redningsarbejde|oprydning/i, ['Obstakel op de weg', 'Bergingswerkzaamheden']], [/politi/i, ['Obstakel op de weg', 'Politie-inzet']], [/./, ['Obstakel op de weg', 'Verkeersmelding']]];
// welke rijstrook, hoeveel er nog open zijn, tijdelijke maximumsnelheid
function detailsDK(cond, more) {
  const s = cond + ' ' + more, ev = [];
  if (/spor spærret/i.test(cond)) ev.push('Rijstrook dicht'); else if (/spor blokeret/i.test(cond)) ev.push('Rijstrook geblokkeerd');
  if (/nødspor/i.test(more)) ev.push('Vluchtstrook'); else if (/højre (spor|vognbane)/i.test(more) && !/venstre/i.test(more)) ev.push('Rechterrijstrook'); else if (/venstre (spor|vognbane)/i.test(more) && !/højre/i.test(more)) ev.push('Linkerrijstrook');
  const open = s.match(/kun (\d) farbar/i); if (open && +open[1] <= 3) ev.push(['', 'Nog 1 rijstrook open', 'Nog 2 rijstroken open', 'Nog 3 rijstroken open'][+open[1]] || '');
  const v = s.match(/hastighed\S*\s+(?:ned til\s+|sættes ned til\s+)?(\d{2,3}) km/i); if (v) ev.push('max. ' + v[1] + ' km/h');
  if (/kun om natten/i.test(s)) ev.push("Alleen 's nachts");
  return ev.filter(Boolean);
}
// tijdelijke beperkingen die een vrachtwagen raken: hoogte tot 4,5 m, breedte onder 3,5 m, gewicht tot 60 t
function limitsDK(s) {
  const num = x => parseFloat(x.replace(',', '.')), out = [];
  let m = s.match(/højde\D{0,20}(\d(?:[.,]\d+)?) ?m/i); if (m && num(m[1]) <= 4.5) out.push(['Hoogtebeperking', m[1] + ' m']);
  m = s.match(/bredde\D{0,20}(\d(?:[.,]\d+)?) ?m/i); if (m && num(m[1]) < 3.5) out.push(['Breedtebeperking', m[1] + ' m']);
  m = s.match(/(?:vægt|over)\D{0,20}(\d{1,2}(?:[.,]\d+)?) ?tons?\b/i); if (m && num(m[1]) <= 60) out.push(['Gewichtsbeperking', m[1] + ' t']);
  return out;
}
// een melding kan uit losse lijnstukken bestaan: aansluitende stukken aan elkaar, langste geheel terug
function longestDK(geom) {
  const parts = (geom ? geom.type === 'LineString' ? [geom.coordinates] : geom.type === 'MultiLineString' ? geom.coordinates : [] : []).map(l => l.map(c => [r4DK(c[1]), r4DK(c[0])])).filter(l => l.length > 1);
  const out = [];
  for (const l of parts) { const o = out[out.length - 1]; if (o && distDK(o[o.length - 1], l[0]) < 40) o.push(...l); else out.push([...l]); }
  for (const l of out) for (let i = l.length - 1; i > 0; i--) if (l[i][0] === l[i - 1][0] && l[i][1] === l[i - 1][1]) l.splice(i, 1);
  const best = out.filter(l => l.length > 1).sort((a, b) => lenDK(b) - lenDK(a))[0];
  return best || null;
}

function eventsDK(layers, geo, now) {
  const files = [], inc = [], seen = new Set(), stats = { items: 0, skipped: 0, noPlace: 0, unknown: [] };
  for (const layer in layers) {
    const lines = new Map((((layers[layer].line || {}).features) || []).map(f => [f.properties.featureId, f.geometry]));
    for (const f of (layers[layer].point.features || [])) {
      const x = f.properties || {}, g = f.geometry;
      stats.items++;
      const st = timeDK(x.beginPeriod), en = timeDK(x.endPeriod), work = /roadwork/.test(layer), state = x.kommune === 'Vejdirektoratet';
      // suspended = voorbij, of (bij werk) nu even geen werk; zonder eindtijd en een dag niet bijgewerkt = vergeten
      const mod = Date.parse(x.lastModifiedString || '') || st || 0;
      if (!g || g.type !== 'Point' || x.suspended || x.future || x.visible === false || (st && st > now + 5 * 60e3) || (en && en <= now && !x.overrunning) || (!work && !(en > now) && now - mod > 24 * 3600e3)) { stats.skipped++; continue; }
      const p = [r4DK(g.coordinates[1]), r4DK(g.coordinates[0])], line = longestDK(lines.get(x.featureId));
      const t = parasDK(x.description), w = placeDK(t.loc), all = [x.title, t.cond, t.more].join(', ');
      // windmelding zonder tekst bij de Grote Belt: dat is de Storebæltsbrug
      if (!t.loc && /wind/.test(layer) && p[0] > 55.28 && p[0] < 55.42 && p[1] > 10.8 && p[1] < 11.2) Object.assign(w, { road: 'E20', name: 'Storebæltsbroen' });
      const road = w.road || (state ? roadAtDK(line || [p], geo) : '');
      const name = w.name || [...new Set([townDK(line ? line[0] : p, geo), townDK(line ? line[line.length - 1] : p, geo)])].filter(Boolean).join(' – ');
      if (!name) stats.noPlace++;
      const base = { cc: 'DK', road, name, ...(state ? {} : { hw: false }) };
      const id = [road, name, x.title, t.cond, t.more].join('|');       // de gemeente zet hetzelfde werk soms per rijrichting neer
      if (seen.has(id)) { stats.skipped++; continue; }
      seen.add(id);
      if (layer === 'current-queue') {
        const r = t.cond.match(/rejsetid:?\s*(op til|over|mere end)?\s*(\d+)(?:\s*-\s*(\d+))?\s*(min|time)/i);
        const k = r && /time/i.test(r[4]) ? 60 : 1, a = r ? r[2] * k : 0, b = r && r[3] ? r[3] * k : 0;
        const dt = !r ? '' : b ? `${a}–${b}` : /op til/i.test(r[1] || '') ? '≤ ' + a : r[1] ? '> ' + a : String(a);
        const cause = pick(CAUSE_DK, t.cond.replace(/^kø,?/i, '') + ' ' + t.more), slow = /langsom/i.test(t.cond), stop = /stillestående|holder stille/i.test(all);
        const segs = [{ h: !slow, p: line || [p, p] }];
        files.push({ ...base, delay: (b ? (a + b) / 2 : a) * 60, est: true, ...(r ? { dt } : { nd: true }), len: line ? Math.round(lenDK(line)) : 0, cs: null,
          ty: stop ? 'Stilstaand verkeer' : slow ? 'Langzaam rijdend verkeer' : 'File', trend: '', st: isoDK(st), ...(cause ? { cause } : {}), segs });
        continue;
      }
      const rec = (type, sub, extra) => inc.push({ ...base, t: type, sub, cause: '', com: '', lorry: false, st: isoDK(st), en: en > now ? isoDK(en) : '', p, line: null, both: false, slip: w.ramp, ...extra });
      const ev = detailsDK(t.cond, t.more), cause = pick(CAUSE_DK, t.cond + ' ' + t.more) || (work ? 'Wegwerkzaamheden' : '');
      for (const [sub, max] of limitsDK(all)) rec('Afsluiting', sub, { lorry: true, cause, ev: ['max. ' + max], line });
      if (/blocking|roadblocks/.test(layer) || /vejen er spærret/i.test(t.cond)) { rec('Afsluiting', w.ramp ? 'Op- of afrit dicht' : 'Weg dicht', { cause, line, ev: ev.filter(e => /^(Alleen|max)/.test(e)) }); continue; }
      if (work) {
        // gemeentelijk werk waarbij het verkeer gewoon door kan: niet tonen
        const lane = /spor spærret|farbar|indsnævret/i.test(t.cond);
        if (!state && !lane) { stats.skipped++; continue; }
        const sub = /spor spærret|farbar/i.test(t.cond) ? 'Rijstrook dicht' : 'Wegwerkzaamheden';
        rec('Afsluiting', sub, { cause: sub === cause ? '' : cause, line, ev: ev.filter(e => e !== sub) });
        continue;
      }
      const [type, sub] = pick(INC_DK, t.cond || x.title || '');
      if (sub === 'Verkeersmelding') stats.unknown.push(x.title + ': ' + t.cond);
      rec(type, sub, { ev });
    }
  }
  files.sort((a, b) => b.delay - a.delay);
  return { files, inc, stats };
}

if (typeof module !== 'undefined') module.exports = { eventsDK, makeGeoDK, placeDK, timeDK };
