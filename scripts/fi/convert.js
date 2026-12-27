// Finland: zet de open gegevens van Fintraffic (Digitraffic) om naar dezelfde vorm als de andere landen.
// Werkt in Node en in de browser (geen require nodig).
//
// messagesFI([lijst, ...], now)            -> {inc, stats}     ongevallen, afsluitingen, werk, beperkingen en zwaar transport (Simple JSON v2)
// trafficFI(data, telpunten, now, lijsten) -> {files, stats}   files uit de snelheid bij de meetpunten (TMS)
//
// - Files: Fintraffic publiceert geen lijst met files. We berekenen ze uit het gemiddelde van de laatste 5 minuten per meetpunt en rijrichting:
//   hoogstens 45 km/u én hoogstens de helft van de normale snelheid daar, met minstens 15 voertuigen in die 5 minuten.
//   Eén langzaam punt zegt niet hoe lang de file is: dan geen lengte en geen vertraging (nd: true). Zijn twee of meer punten achter elkaar langzaam,
//   dan is de afstand ertussen de lengte, en is de vertraging een schatting (est: true, getoond met ≈).
// - Werk staat in fasen in de bron: alleen de fasen van nu tellen mee. "Weg dicht" alleen als het verkeer er in geen enkele fase langs kan,
//   anders "Soms of deels dicht" (vaak is dan alleen een kruising of een rijbaan dicht).
// - Telefoonnummers en mailadressen in de vrije tekst laten we weg.

const r4FI = x => Math.round(x * 1e4) / 1e4;
const distFI = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoFI = s => { const d = typeof s === 'number' ? s : Date.parse(s || ''); return isFinite(d) ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
const inFI = p => p[0] > 59.4 && p[0] < 70.2 && p[1] > 19 && p[1] < 31.7;
const numFI = x => String(x).replace('.', ',');

// GeoJSON -> één lijn [[lat, lon], ...]: aansluitende stukken aan elkaar, de langste blijft (beide rijbanen staan er vaak los in), hoogstens zo'n 150 punten
function lineFI(g) {
  const parts = !g ? [] : g.type === 'Point' ? [[g.coordinates]] : g.type === 'LineString' || g.type === 'MultiPoint' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
  const len = l => l.reduce((s, p, i) => i ? s + distFI(l[i - 1], p) : 0, 0), chains = [];
  for (const part of parts) {
    const l = part.map(c => [c[1], c[0]]).filter(inFI), last = chains[chains.length - 1];
    if (!l.length) continue;
    if (last && distFI(last[last.length - 1], l[0]) < 50) last.push(...l); else chains.push(l);
  }
  const best = chains.sort((a, b) => len(b) - len(a))[0] || [], step = Math.max(60, len(best) / 150), out = [];
  best.forEach((p, i) => { if (!out.length || distFI(out[out.length - 1], p) >= step || (i === best.length - 1 && distFI(out[out.length - 1], p) > 5)) out.push(p); });
  return out.map(p => p.map(r4FI));
}

function detFI(s) {
  return String(s || '').replace(/https?:\/\/\S+/g, '').replace(/\S+@\S+/g, '').replace(/(?:puh\w*\.?:? ?|tel\w*\.?:? ?)?(?:\+358|\b0)[\d -]{6,}\d/gi, '').replace(/\s+/g, ' ').trim().slice(0, 900);
}

const isActiveFI = (t, now) => !(Date.parse((t || {}).startTime) > now + 5 * 60e3) && !(Date.parse((t || {}).endTime) <= now);
// "Helsinki, Itäväylän liittymä – Vuosaaren tunnelin eteläpää"
function nameFI(loc, areas) {
  const a = (loc || {}).primaryPoint || {}, b = (loc || {}).secondaryPoint || {}, n = p => (p.alertCLocation || {}).name || '';
  const between = [n(a), n(b)].filter((x, i, l) => x && l.indexOf(x) === i).join(' – ');
  return [a.municipality, a.roadName && a.roadName !== a.municipality && !(a.roadAddress || {}).road ? a.roadName : '', between].filter(Boolean).join(', ') || (areas || []).map(x => x.name).filter(Boolean).slice(0, 3).join(', ');
}

// kenmerken van een melding: de namen zijn vaste Finse zinnen, de beperkingen bij werk hebben een vaste Engelse code
const FEAT_FI = [
  ['closed', /^Tie on suljettu/], ['half', /ajorata on suljettu/i], ['lane', /ajokaist\S* (?:on )?suljettu|ohjataan vuorotellen/i], ['ferry', /^Lauttaliikenne on keskeytetty/],
  ['lights', /liikennevalo/i], ['short', /pysäytetään ajoittain|ajoittain suljettu/i], ['weight', /suurin sallittu massa/], ['height', /suurin sallittu korkeus/], ['width', /suurin sallittu leveys/],
  ['length', /suurin sallittu pituus/], ['axle', /suurin sallittu akseli/], ['speed', /^Nopeusrajoitus/], ['skip', /kiertotie|saattaa ruuhkautua|järjestelyt ovat muuttuneet|kavennettu|toiselle ajoradalle/i]
];
const WORK_FI = {
  'road closed': 'closed', 'single carriageway closed': 'half', 'single lane closed': 'lane', 'multiple lanes closed': 'lane', 'single alternate line traffic': 'lane', 'traffic lights': 'lights',
  'intermittent short term stops': 'short', 'intermittent short term closure': 'short', 'vehicle gross weight limit': 'weight', 'vehicle height limit': 'height', 'vehicle width limit': 'width', 'vehicle length limit': 'length',
  'vehicle axle weight limit': 'axle', 'speed limit': 'speed', 'narrow lanes': 'narrow', 'contra flow traffic': 'narrow', 'detour gross weight limit': 'detour'
};
// boven deze waarden merkt een gewone vrachtwagen er niets van (hoogstens 76 t, 4,40 m hoog, 2,60 m breed)
const LIMIT_FI = { weight: ['Gewichtsbeperking', 't', x => x < 76], axle: ['Aslastbeperking', 't', x => x < 11.5], height: ['Hoogtebeperking', 'm', x => x < 4.4], width: ['Breedtebeperking', 'm', x => x <= 2.6], length: ['Lengtebeperking', 'm', x => x < 34.5] };
const HAZARD_FI = [['Boom op de weg', /\bpuu\b|\bpuita\b|kaatunu/i], ['Dieren op de weg', /\bhirvi(?:ä|eläin)?\b|\bporoja?\b|eläimiä|\beläin/i], ['Voertuigbrand', /ajoneuvopalo|autopalo/i], ['Voertuig met pech', /rikkoutunut ajoneuvo|rikkoutunut auto/i],
  ['Voorwerpen op de weg', /esine|pudonnut kuorma|estettä? tiellä/i], ['Water op de weg', /tulva|vettä tiellä/i], ['Gladheid', /liukkau|liukas|liukasta/i], ['Schade aan wegdek', /tie on vaurioitunut|sortuma/i], ['Evenement', /yleisötapahtuma|tapahtuman vuoksi/i]];

function messagesFI(lists, now) {
  now = now || Date.now();
  const inc = [], seen = new Set(), stats = { items: 0, later: 0, minor: 0, noplace: 0, unknown: [] };
  for (const f of lists.flatMap(l => l.features || [])) {
    const p = f.properties || {}, a = (p.announcements || []).find(x => x.language === 'fi') || (p.announcements || [])[0];
    if (!a || seen.has(p.situationId)) continue;
    seen.add(p.situationId); stats.items++;
    const kind = String(p.situationType || '').replace(/_/g, ' ').toLowerCase(), ann = String(p.trafficAnnouncementType || '').replace(/_/g, ' ').toLowerCase(), work = kind === 'road work';
    if (/ended|retracted/.test(ann)) continue;
    const phases = (a.roadWorkPhases || []).filter(w => isActiveFI(w.timeAndDuration, now));
    if (!isActiveFI(a.timeAndDuration, now) || ((a.roadWorkPhases || []).length && !phases.length)) { stats.later++; continue; }
    const line = lineFI(f.geometry);
    if (!line.length) { stats.noplace++; continue; }

    const has = new Set(), val = {}, det = [], put = (k, q) => { has.add(k); if (+q > 0) val[k] = Math.min(val[k] || Infinity, +q); };
    let shut = false, passes = false;
    if (work && phases.length) for (const w of phases) {
      const own = new Set();
      for (const r of w.restrictions || []) { const k = WORK_FI[r.type]; if (k) { own.add(k); put(k, (r.restriction || {}).quantity); } }
      const open = !own.has('closed') || ['half', 'lane', 'short', 'narrow'].some(k => own.has(k));
      if (own.has('closed')) shut = true;
      if (open) passes = true;
      det.push(detFI(w.comment));
    } else for (const x of a.features || []) {
      const m = FEAT_FI.find(([, re]) => re.test(x.name || ''));
      // veerpont met minder draagvermogen: het gewicht staat alleen in de toelichting ("44 tonnin lossi")
      const ferry = /^Lautan kantavuus/.test(x.name || '') && String(a.comment || '').match(/(\d{1,2}(?:,\d)?) ?(?:tonni|tn\b|t\b)/);
      if (ferry) put('weight', ferry[1].replace(',', '.'));
      else if (m) { put(m[0], x.quantity); if (m[0] === 'closed') shut = true; } else if (x.name) det.push(x.name + (x.quantity ? ` ${numFI(x.quantity)} ${x.unit || ''}` : ''));
      if (x.description) det.push(detFI(x.description));
    }
    det.unshift(detFI(a.comment));
    if (val.detour < 76) det.push(`Kiertotien maksimikuorma: ${numFI(val.detour)} t`);

    const loc = (a.locationDetails || {}).roadAddressLocation, nr = +(((loc || {}).primaryPoint || {}).roadAddress || {}).road || 0, road = nr && nr < 20000 ? String(nr) : '', hw = nr > 0 && nr < 1000;
    const ev = [], maxw = val.width > 2.6 && val.width <= 4.5 ? { maxw: numFI(val.width) } : {}, cause = work ? 'Wegwerkzaamheden' : '';
    if (shut && passes) ev.push('Soms of deels dicht');
    if (has.has('half')) ev.push('Rijbaan dicht');
    if (has.has('lane')) ev.push('Rijstrook dicht');
    if (has.has('short')) ev.push('Af en toe kort dicht');
    if (has.has('lights')) ev.push('Tijdelijk verkeerslicht');
    const felt = ev.length > 0 || !!maxw.maxw;
    if (val.speed) ev.push(`max. ${val.speed} km/h`);
    const text = det.filter((x, i, l) => x && l.indexOf(x) === i).join(' · ').slice(0, 900);
    const rec = (t, sub, x) => inc.push({ cc: 'FI', road, name: nameFI(loc, ((a.locationDetails || {}).areaLocation || {}).areas), ...(hw ? {} : { hw: false }), t, sub, cause: '', com: '', lorry: false, st: isoFI((a.timeAndDuration || {}).startTime), en: isoFI((a.timeAndDuration || {}).endTime),
      p: line[Math.floor(line.length / 2)], line: line.length > 1 ? line : null, both: (loc || {}).direction === 'both', slip: false, ev, ...maxw, ...(text ? { det: text } : {}), ...x });

    if (/accident/.test(ann) || /onnettomuus/i.test(a.title || '')) { rec('Ongeval', '', { ev: shut ? ['Weg dicht', ...ev] : ev }); continue; }
    if (kind === 'exempted transport') { rec('Obstakel op de weg', 'Exceptioneel transport', {}); continue; }
    let done = false;
    for (const [k, [sub, unit, bites]] of Object.entries(LIMIT_FI)) if (val[k] && bites(val[k])) { done = true; rec('Afsluiting', sub, { lorry: true, cause, ev: [`max. ${numFI(val[k])} ${unit}`, ...ev] }); }
    if (shut && !passes) rec('Afsluiting', 'Weg dicht', { cause, ev: [] });
    else if (done) continue;
    // werk: op de wegen 1-99 altijd, op 100-999 alleen als je er meer van merkt dan een lagere snelheid; kleinere wegen alleen als ze dicht zijn
    else if (work) { if (nr && (nr < 100 || (nr < 1000 && felt)) && !/kevyen liikenteen väylällä|ajoradan ulkopuolella/i.test(text)) rec('Afsluiting', 'Wegwerkzaamheden', {}); else stats.minor++; }
    else if (has.has('ferry')) rec('Afsluiting', 'Veerpont vaart niet', {});
    else if (ev.some(e => /dicht$/.test(e))) { const sub = ev.find(e => /dicht$/.test(e)); rec('Afsluiting', sub, { ev: ev.filter(e => e !== sub) }); }
    else {
      const h = HAZARD_FI.find(([, re]) => re.test(text));
      if (!['traffic announcement', 'weight restriction'].includes(kind)) stats.unknown.push(kind);
      rec('Obstakel op de weg', h ? h[0] : 'Verkeersmelding', {});
    }
  }
  // een afsluiting staat soms zowel bij de meldingen als bij het werk
  const out = [];
  for (const x of inc) if (!out.some(y => y.road && y.road === x.road && y.sub === x.sub && (x.sub === 'Weg dicht' || x.lorry) && (x.ev[0] || '') === (y.ev[0] || '') && distFI(x.p, y.p) < 2000)) out.push(x);
  return { inc: out, stats };
}

const SLOW_FI = 45, MIN_FI = 15 * 12, OLD_FI = 10 * 60e3;
// telpunten: [id, weg, plek op de weg, lat, lon, naam, richting 1, richting 2, normale snelheid 1, normale snelheid 2] (telpunten.json)
function trafficFI(data, points, now, lists) {
  now = now || Date.now();
  const P = new Map(points.map(x => [x[0], x])), by = {}, stats = { used: 0, newest: 0 };
  // tijdelijke maximumsnelheid bij werk: 30 km/u waar je 30 mag is geen file
  const works = [];
  for (const f of (lists || []).flatMap(l => l.features || [])) for (const a of (f.properties || {}).announcements || []) for (const w of a.roadWorkPhases || []) {
    const v = Math.min(...(w.restrictions || []).filter(r => r.type === 'speed limit').map(r => +(r.restriction || {}).quantity || Infinity));
    const loc = (w.locationDetails || a.locationDetails || {}).roadAddressLocation || {}, at = q => { const r = (q || {}).roadAddress || {}; return r.road ? r.roadSection * 1e5 + r.distance : NaN; };
    const s = at(loc.primaryPoint), e = at(loc.secondaryPoint);
    if (isFinite(v) && isFinite(s) && isActiveFI(w.timeAndDuration, now)) works.push({ road: loc.primaryPoint.roadAddress.road, a: Math.min(s, isFinite(e) ? e : s) - 1000, b: Math.max(s, isFinite(e) ? e : s) + 1000, v });
  }
  for (const s of data.stations || []) {
    const q = P.get(s.id);
    if (!q) continue;
    const val = {};
    for (const x of s.sensorValues || []) val[x.name] = x;
    for (const d of [1, 2]) {
      const v = val['KESKINOPEUS_5MIN_LIUKUVA_SUUNTA' + d], n = val['OHITUKSET_5MIN_LIUKUVA_SUUNTA' + d], free = q[7 + d];
      if (!v || !n || !(free > 0) || !(v.value > 0)) continue;
      const t = Date.parse(v.measuredTime || '');
      if (!(t <= now + 5 * 60e3) || now - t > OLD_FI) continue;
      stats.newest = Math.max(stats.newest, t);
      stats.used++;
      if (!(n.value >= MIN_FI)) continue;
      const lim = Math.min(free, ...works.filter(w => w.road === q[1] && w.a <= q[2] && w.b >= q[2]).map(w => w.v));
      (by[q[1] + '/' + d] = by[q[1] + '/' + d] || []).push({ road: q[1], pos: q[2], p: [q[3], q[4]], name: q[5], to: q[5 + d], v: Math.round(v.value), lim, t });
    }
  }
  const files = [];
  for (const [key, l] of Object.entries(by)) {
    l.sort((x, y) => x.pos - y.pos);
    // rijdt het verkeer bij een meetpunt vlak ernaast wel door, dan klopt een van de twee niet: geen file
    const slow = q => q.v <= SLOW_FI && q.v <= q.lim / 2 && !l.some(o => o !== q && o.v >= 60 && distFI(o.p, q.p) < 400);
    const runs = [];
    let run = null;
    for (const q of l) {
      if (!slow(q)) { run = null; continue; }
      if (run && distFI(run[run.length - 1].p, q.p) <= 4000) run.push(q); else runs.push(run = [q]);
    }
    for (const r of runs) {
      if (key.endsWith('/2')) r.reverse();
      let len = 0, delay = 0;
      for (let i = 1; i < r.length; i++) { const d = distFI(r[i - 1].p, r[i].p), v = (r[i - 1].v + r[i].v) / 2, n = Math.min(80, r[i - 1].lim, r[i].lim); len += d; delay += d * 3.6 * (1 / v - 1 / n); }
      const cs = Math.round(r.reduce((s, x) => s + x.v, 0) / r.length), pts = r.map(x => x.p), names = r.map(x => x.name), a = names[0], b = names[names.length - 1], town = a.split(', ')[0];
      const known = len >= 300 && delay >= 60;
      files.push({ cc: 'FI', road: String(r[0].road), name: (a === b ? a : a + ' – ' + (b.startsWith(town + ', ') ? b.slice(town.length + 2) : b)) + (r[0].to ? ' → ' + r[0].to : ''), ...(r[0].road < 1000 ? {} : { hw: false }),
        delay: known ? Math.round(delay) : 0, est: true, ...(known ? {} : { nd: true }), len: known ? Math.round(len) : 0, cs, ty: cs < 15 ? 'Stilstaand verkeer' : 'Langzaam rijdend verkeer', trend: '', st: isoFI(Math.max(...r.map(x => x.t))), segs: [{ h: cs < 20, p: pts.length > 1 ? pts : [pts[0], pts[0]] }] });
    }
  }
  return { files: files.sort((a, b) => b.delay - a.delay || a.cs - b.cs), stats };
}

if (typeof module !== 'undefined') module.exports = { messagesFI, trafficFI, lineFI, detFI };
