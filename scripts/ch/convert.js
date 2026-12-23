// Zwitserland: zet de DATEX II-feeds (2.x) van ASTRA (Verkehrsdaten-Plattform VDP, opentransportdata.swiss) om naar dezelfde
// vorm als de andere landen. Alleen genummerde wegen: A (Autobahn/Autostrasse) en H (Hauptstrasse).
//
// situationsCH(xml)                      -> {t, list: [{id, v, txt, recs, loc}, ...]}   compacte vorm van de meldingen (gaat in de cache)
// eventsCH(list, tmc, nowMs)             -> {files, inc, stats}
// sitesCH(xml)                           -> {meetpunt-id: [code, richting, lat, lon]}   uit de meetpuntentabel (alleen hoofdrijbaan)
// filesCH(xml, sites, tmc, nowMs)        -> {files, stats}                              files uit de snelheid per meetpunt
// dedupeCH(gemeld, berekend)             -> berekende files zonder de files die ASTRA zelf al meldt
// parkingsCH(xml)                        -> [{cc, name, road, pl, p}]                    vrachtwagenparkings
// banCH(nowMs)                           -> {now, next, day}                            zon-/feestdag- en nachtrijverbod > 3,5 t
//
// - Plaats: ASTRA noemt codes uit de RDS-TMC-tabel; tmc.js geeft daar coördinaten, naam en wegnummer bij (tmc = uitkomst van parseTMC).
// - Files: ASTRA meldt maar weinig files zelf. De rest berekenen we uit de tellers (elke minuut, per rijstrook): gemiddelde
//   snelheid onder 50 km/u = langzaam. Vertraging = extra tijd ten opzichte van 80 km/u (de maximumsnelheid voor vrachtwagens
//   in Zwitserland), dus een schatting (est: true, getoond met ≈).
// - Soorten krijgen dezelfde (Nederlandse) namen als bij NDW, zodat site/i18n.js ze vertaalt.

const allTags = (b, tag) => [...String(b || '').matchAll(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b([^>]*)>([\\s\\S]*?)</(?:[\\w-]+:)?' + tag + '>', 'g'))].map(m => ({ attr: m[1], body: m[2] }));
const oneTag = (b, tag) => { const m = String(b || '').match(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b[^>]*>([^<]*)</(?:[\\w-]+:)?' + tag + '>')); return m ? m[1].trim() : ''; };
const unxml = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const r4 = x => Math.round(x * 1e4) / 1e4;
const P = p => [r4(p[0]), r4(p[1])];
const dist = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const iso = s => { const d = typeof s === 'number' ? s : Date.parse(s || ''); return isFinite(d) ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
const inCH = p => p && p[0] > 45.7 && p[0] < 47.9 && p[1] > 5.9 && p[1] < 10.6;
const DIR = { positive: 1, negative: -1 };

// ---------- meldingen ----------
function situationsCH(xml) {
  xml = String(xml || '');
  const list = [];
  for (const s of xml.matchAll(/<(?:[\w-]+:)?situation\s([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?situation>/g)) {
    const id = (s[1].match(/\bid="([^"]+)"/) || [])[1] || '';
    const recs = [];
    let loc = null, txt = '', v = 0, traffic = null;
    for (const r of allTags(s[2], 'situationRecord')) {
      const b = r.body;
      v = Math.max(v, Date.parse(oneTag(b, 'situationRecordVersionTime')) || 0);
      if (!txt) for (const c of allTags(b, 'value')) { const t = unxml(c.body); if (/^(Freigegeben|Aufgehoben|Libéré|Révoqué|Approvato|Revocato)\b/i.test(t)) { txt = t; break; } }
      if (!loc) {
        const code = allTags(b, 'specificLocation').map(x => +x.body);
        const la = +oneTag(b, 'latitude'), lo = +oneTag(b, 'longitude');
        if (code.length) loc = { a: code[code.length - 1], b: code[0], d: oneTag(b, 'alertCDirectionCoded') };
        else if (la && lo) loc = { p: [la, lo] };
      }
      // ASTRA zet in elk record een eigen code: ((TIC/Closed : 1011-70/72))
      recs.push({
        tic: (b.match(/\(\(TIC\/(\w+)/) || [])[1] || '',
        st: iso(oneTag(b, 'startOfPeriod') || oneTag(b, 'overallStartTime')), en: iso(oneTag(b, 'endOfPeriod') || oneTag(b, 'overallEndTime')),
        off: /suspended/.test(oneTag(b, 'validityStatus')) || undefined,
        kind: oneTag(b, 'abnormalTrafficType') || undefined, len: +oneTag(b, 'lengthAffected') || undefined,
        w: +oneTag(b, 'residualRoadWidth') || undefined, h: +oneTag(b, 'vehicleHeight') || undefined, t: +oneTag(b, 'grossVehicleWeight') || undefined,
        veh: oneTag(b, 'vehicleType') || undefined, chain: /[cC]hain/.test(oneTag(b, 'winterEquipmentManagementType')) || undefined,
        delay: +oneTag(b, 'delayTimeValue') || undefined
      });
    }
    if (id && recs.length) list.push({ id, v, txt, recs, loc });
  }
  return { t: iso(oneTag(xml, 'publicationTime')), list };
}

// reeks plaatscodes van a (begin van het vak, bovenstrooms) naar b, in rijrichting; null als ze niet aan elkaar hangen
function path(tmc, a, b, dir) {
  if (a === b) return [a];
  for (const d of dir === 'negative' ? [-1, 1] : [1, -1]) {
    const out = [a];
    let k = a;
    for (let i = 0; i < 80; i++) {
      const p = tmc.pts[k]; if (!p) break;
      k = d > 0 ? p[5] : p[4];
      if (!k || !tmc.pts[k] || out.includes(k)) break;
      out.push(k);
      if (k === b) return out;
    }
  }
  return null;
}
const chainLen = (tmc, codes) => { let l = 0; for (let i = 1; i < codes.length; i++) l += dist(tmc.pts[codes[i - 1]], tmc.pts[codes[i]]); return l; };
const spanName = (a, b) => a && b && a !== b ? `${a} – ${b}` : a || b;
const LORRY = /^(lorry|heavyGoodsVehicle|articulatedVehicle|largeGoodsVehicle|vehicleWithTrailer|goodsVehicle)$/;
const LORRY_TXT = /für (Lastwagen|Lastzüge|Lkw|LKW|Anhängerzüge|Sattel|schwere|Schwerverkehr)|pour (les )?(camions|poids lourds|trains routiers|semi-remorques)/;
const WORK = /^(Roadworks|ConstructionWork|MaintenanceWork|RoadworksOnTheHardShoulder)$/;
const CAUSE = { Accident: 'Ongeval', BrokenDownVehicle: 'Voertuig met pech', BrokenDownLorry: 'Vrachtwagen met pech', ObjectOnRoadway: 'Voorwerpen op de weg', Snowfall: 'Sneeuw', SnowOnTheRoad: 'Sneeuw', WinterClosure: 'Winterafsluiting', Fire: 'Brand op of bij de weg' };
const CLOSED = { Closed: 'Weg dicht', TunnelClosed: 'Tunnel dicht', BridgeClosed: 'Weg dicht', WinterClosure: 'Weg dicht', NoThroughTraffic: 'Weg dicht', SlipRoadsClosed: 'Op- of afrit dicht', EntrySlipRoadClosed: 'Op- of afrit dicht', ExitSlipRoadClosed: 'Op- of afrit dicht' };
const LANES = /^(LaneClosed|(Right|Left|Centre|Middle)Lane(Blocked|Closed)|CarriagewayReducedToOneLane|CarriagewayReducedToTwoLanes|SingleAlternateLineTraffic)$/;
const num = x => String(x).replace('.', ',');
const zurich = ms => new Date(ms + (zurUTC.summer(ms) ? 2 : 1) * 3600000);

// "nachts"/"tagsüber": buiten die uren geldt de melding niet. De uren staan in het begin en eind van de periode;
// kloppen die niet met het woord (bv. "nachts" van 07:00 tot 17:00), dan tonen we de melding altijd.
function hours(txt, st, en, now) {
  const m = txt.match(/Dauer: *(nachts|tagsüber)\b|Durée: *(de nuit|de jour)\b/);
  if (!m) return null;
  const night = /nacht|nuit/.test(m[0]), h = ms => { const d = zurich(ms); return d.getUTCHours() + d.getUTCMinutes() / 60; };
  let on = true;
  if (st && en) {
    const a = h(Date.parse(st)), b = h(Date.parse(en)), n = h(now);
    if (night && a > b) on = n >= a || n < b;
    if (!night && a < b) on = n >= a && n < b;
  }
  return { on, t: night ? "Alleen 's nachts" : 'Alleen overdag' };
}

function eventsCH(list, tmc, now) {
  now = now || Date.now();
  const files = [], inc = [];
  const stats = { situations: 0, revoked: 0, notNow: 0, old: 0, noRoad: 0, tic: {} };
  for (const s of list || []) {
    stats.situations++;
    if (/^(Aufgehoben|Révoqué|Revocato)/i.test(s.txt)) { stats.revoked++; continue; }
    const recs = s.recs.filter(r => !r.off && !(r.st && Date.parse(r.st) > now) && !(r.en && Date.parse(r.en) < now));
    if (!recs.length) { stats.notNow++; continue; }
    const has = new Set(recs.map(r => r.tic));
    const st = recs.map(r => r.st).filter(Boolean).sort()[0] || '', en = recs.map(r => r.en).filter(Boolean).sort().pop() || '';
    const hr = hours(s.txt, st, en, now);
    if (hr && !hr.on) { stats.notNow++; continue; }

    // plaats en wegnummer
    let pts = null, road = '', name = '', dir = 0, codes = null;
    const L = s.loc;
    if (L && L.a && tmc.pts[L.b]) {
      const a = tmc.pts[L.a] ? L.a : L.b;
      codes = path(tmc, a, L.b, L.d) || (dist(tmc.pts[a], tmc.pts[L.b]) < 30000 ? [a, L.b] : [L.b]);
      pts = codes.map(c => tmc.pts[c]);
      const r = tmc.roads[pts[pts.length - 1][3]];
      road = r[0]; dir = DIR[L.d] || 0;
      name = spanName(pts[0][2], pts[pts.length - 1][2]);
      const to = dir > 0 ? r[2] : dir < 0 ? r[1] : '';
      if (to && !name.endsWith(to)) name += ' → ' + to;
    } else if (L && L.p && inCH(L.p)) {
      road = (s.txt.match(/^\S+ ([AH]\d{1,3}[a-zA-Z]?)\b/) || [])[1] || '';
      pts = [L.p];
      name = (s.txt.match(/^\S+ (?:[AH]\d+\w? )?(.+?)(?: in beide Richtungen| Sachlage:| Situation:|$)/) || [])[1] || '';
    }
    if (!pts || !road) { stats.noRoad++; continue; }
    for (const t of has) stats.tic[t] = (stats.tic[t] || 0) + 1;

    const work = [...has].some(t => WORK.test(t));
    const cause = Object.keys(CAUSE).filter(t => has.has(t)).map(t => CAUSE[t])[0] || (work ? 'Wegwerkzaamheden' : '');
    // ongeplande meldingen zonder eindtijd die lang niet zijn bijgewerkt, zijn vergeten (er stond bv. een file van 3 weken oud in);
    // een afsluiting blijft langer staan, want die kan echt dagen duren
    const planned = work || has.has('WinterClosure') || !!en;
    const age = now - (s.v || Date.parse(st) || 0);
    const line = codes && codes.length > 1 && chainLen(tmc, codes) < 60000 ? pts.map(P) : null;
    const mid = pts[Math.floor((pts.length - 1) / 2)];
    const p = pts.length === 2 ? P([(pts[0][0] + pts[1][0]) / 2, (pts[0][1] + pts[1][1]) / 2]) : P(mid);
    const len = Math.max(0, ...recs.map(r => r.len || 0));
    const ev = hr ? [hr.t] : [];
    const base = { cc: 'CH', st, en, p, road, name, both: !!(L && (L.d === 'both' || L.p)), slip: false };

    // files die ASTRA zelf meldt
    const jam = recs.find(r => /^(stationaryTraffic|queuingTraffic|slowTraffic)$/.test(r.kind || '')) || recs.find(r => /^(StationaryTraffic|QueuingTraffic|SlowTraffic)$/.test(r.tic));
    if (jam) {
      if (age > 6 * 3600e3) { stats.old++; continue; }
      const stand = jam.kind === 'stationaryTraffic' || jam.tic === 'StationaryTraffic';
      const l = jam.len || (codes ? Math.min(chainLen(tmc, codes), 10000) : 0) || 1000;
      const delay = Math.round((jam.delay || l * (3.6 / (stand ? 15 : 30) - 3.6 / REF)));
      files.push({ cc: 'CH', road, name, delay, est: !jam.delay, len: Math.round(l), cs: null, ty: stand ? 'Stilstaand verkeer' : 'Langzaam rijdend verkeer', trend: '', st,
        segs: [{ h: stand, p: line || [p, p] }], dir });
    }
    if (!planned && age > ([...has].some(t => CLOSED[t]) ? 14 * 24 : 48) * 3600e3) { stats.old++; continue; }

    // sneeuwkettingen
    if (recs.some(r => r.chain) || [...has].some(t => /Chain/.test(t))) inc.push({ ...base, t: 'Afsluiting', sub: 'Sneeuwkettingen verplicht', cause: '', com: '', lorry: true, line, ev });

    // ongevallen, pech, voorwerpen
    if (has.has('Accident')) inc.push({ ...base, t: 'Ongeval', sub: '', cause: '', com: '', lorry: false, line: null, ev });
    else if (has.has('BrokenDownVehicle') || has.has('BrokenDownLorry')) inc.push({ ...base, t: 'Gestrand voertuig', sub: '', cause: '', com: '', lorry: false, line: null, ev });
    else if (has.has('ObjectOnRoadway')) inc.push({ ...base, t: 'Obstakel op de weg', sub: '', cause: '', com: '', lorry: false, line: null, ev });

    // afsluitingen: weg, tunnel, op-/afrit of rijstrook
    const cl = Object.keys(CLOSED).find(t => has.has(t));
    const lorry = !!cl && (recs.some(r => LORRY.test(r.veh || '')) || LORRY_TXT.test(s.txt));
    const sub = cl ? CLOSED[cl] : [...has].some(t => LANES.test(t)) ? 'Rijstrook dicht' : '';
    if (sub) inc.push({ ...base, t: 'Afsluiting', sub, cause, com: [...has].some(t => /Diversion/.test(t)) ? 'Verkeer wordt omgeleid' : '', lorry, line, ev, slip: sub === 'Op- of afrit dicht' });

    // tijdelijke beperkingen die een vrachtwagen raken: hoogte tot 4,5 m, gewicht tot 40 t, rijbaan smaller dan 3,5 m
    const h = Math.min(...recs.map(r => r.h || 99)), t = Math.min(...recs.map(r => r.t || 999)), w = Math.min(...recs.map(r => r.w || 99));
    for (const [ok, sb, com] of [[h <= 4.5, 'Hoogtebeperking', num(h) + ' m'], [t <= 40, 'Gewichtsbeperking', num(t) + ' t'], [w < 3.5, 'Breedtebeperking', num(w) + ' m']])
      if (ok) inc.push({ ...base, t: 'Afsluiting', sub: sb, cause, com, lorry: true, line, ev });
  }
  return { files, inc, stats };
}

// ---------- files uit de tellers ----------
// bij een grenspost (binnen 1 km) rijdt iedereen altijd 30 tot 50 km/u: daar is het pas een file onder 20 km/u
const SLOW = 50, SLOW_BORDER = 20, BORDER = 1000, REF = 80, HALF_MAX = 1000, MIN_FLOW = 180;
function sitesCH(xml) {
  const out = {};
  for (const m of allTags(xml, 'measurementSiteRecord')) {
    const id = (m.attr.match(/\bid="([^"]+)"/) || [])[1];
    const cw = oneTag(m.body, 'carriageway'), dir = DIR[oneTag(m.body, 'alertCDirectionCoded')], code = +oneTag(m.body, 'specificLocation');
    const la = +oneTag(m.body, 'latitude'), lo = +oneTag(m.body, 'longitude');
    if (!id || !dir || !code || (cw && cw !== 'mainCarriageway') || !inCH([la, lo])) continue;
    out[id] = [code, dir, la, lo];
  }
  return out;
}

// alle A-wegen als aaneengesloten lijnen: per lijn de codes met de afstand vanaf het begin
function chains(tmc) {
  const out = [], seen = new Set();
  const isA = k => tmc.pts[k] && /^A/.test(tmc.roads[tmc.pts[k][3]][0]);
  for (const k0 of Object.keys(tmc.pts).map(Number)) {
    if (seen.has(k0) || !isA(k0)) continue;
    let k = k0;
    const back = new Set([k]);
    while (isA(tmc.pts[k][4]) && !back.has(tmc.pts[k][4]) && tmc.pts[tmc.pts[k][4]][3] === tmc.pts[k0][3]) { k = tmc.pts[k][4]; back.add(k); }
    const c = { road: tmc.pts[k0][3], codes: [], at: [] };
    let d = 0, prev = null;
    while (k && isA(k) && !seen.has(k) && tmc.pts[k][3] === c.road) {
      if (prev) d += dist(tmc.pts[prev], tmc.pts[k]);
      seen.add(k); c.codes.push(k); c.at.push(d); prev = k; k = tmc.pts[k][5];
    }
    out.push(c);
  }
  return out;
}

function filesCH(xml, sites, tmc, now) {
  now = now || Date.now();
  const stats = { lanes: 0, unknown: 0, old: 0, stations: 0, slow: 0 };
  const where = new Map();
  const ch = chains(tmc);
  const posts = Object.values(tmc.pts).filter(p => p[6]);
  ch.forEach((c, ci) => c.codes.forEach((k, i) => where.set(k, [ci, i])));
  // rijstroken van hetzelfde meetpunt en dezelfde richting samen: gemiddelde snelheid, gewogen naar aantal voertuigen
  const st = new Map();
  for (const m of allTags(xml, 'siteMeasurements')) {
    const id = (m.body.match(/measurementSiteReference\b[^>]*\bid="([^"]+)"/) || [])[1];
    const s = sites[id];
    if (!s) { stats.unknown++; continue; }
    if (!where.has(s[0])) continue;
    const t = Date.parse(oneTag(m.body, 'measurementTimeDefault'));
    if (!isFinite(t) || now - t > 15 * 60000) { stats.old++; continue; }
    stats.lanes++;
    const val = {};
    for (const x of m.body.matchAll(/<(?:[\w-]+:)?measuredValue\b[^>]*\bindex="(\d+)"[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?measuredValue>\s*<\/(?:[\w-]+:)?measuredValue>/g)) {
      if (/dataError[^>]*>true</.test(x[2])) continue;
      const f = oneTag(x[2], 'vehicleFlowRate'), v = oneTag(x[2], 'speed');
      if (f !== '') val[x[1]] = +f; else if (v !== '') val[x[1]] = +v;
    }
    const key = id.replace(/\.\d+$/, '') + '|' + s[1];
    if (!st.has(key)) st.set(key, { s, t, f: 0, fv: 0 });
    const q = st.get(key);
    // 11/12 = auto's, 21/22 = vrachtwagens (aantal per uur / snelheid); 1/2 = alle voertuigen
    const pairs = (val[11] && val[12] != null) || (val[21] && val[22] != null) ? [[val[11], val[12]], [val[21], val[22]]] : [[val[1], val[2]]];
    for (const [f, v] of pairs) if (f > 0 && v > 0) { q.f += f; q.fv += f * v; }
  }
  // meetpunten op hun plek langs de weg zetten
  const by = new Map();
  for (const q of st.values()) {
    if (q.f < MIN_FLOW) continue; // minder dan 3 voertuigen in deze minuut: zegt niets over een file
    stats.stations++;
    const [ci, i] = where.get(q.s[0]), c = ch[ci], p = [q.s[2], q.s[3]];
    let best = Infinity, at = c.at[i];
    for (let j = Math.max(1, i - 2); j <= Math.min(c.codes.length - 1, i + 2); j++) {
      const a = tmc.pts[c.codes[j - 1]], b = tmc.pts[c.codes[j]];
      const kx = Math.cos(a[0] * Math.PI / 180), dx = (b[1] - a[1]) * kx, dy = b[0] - a[0], l2 = dx * dx + dy * dy;
      const u = l2 ? Math.max(0, Math.min(1, ((p[1] - a[1]) * kx * dx + (p[0] - a[0]) * dy) / l2)) : 0;
      const d = dist(p, [a[0] + dy * u, a[1] + (b[1] - a[1]) * u]);
      if (d < best) { best = d; at = c.at[j - 1] + (c.at[j] - c.at[j - 1]) * u; }
    }
    const key = ci + '|' + q.s[1];
    if (!by.has(key)) by.set(key, { c, dir: q.s[1], list: [] });
    by.get(key).list.push({ x: at * q.s[1], p, v: q.fv / q.f, f: q.f, t: q.t, slow: posts.some(b => dist(b, p) < BORDER) ? SLOW_BORDER : SLOW });
  }
  const files = [];
  for (const { c, dir, list } of by.values()) {
    list.sort((a, b) => a.x - b.x);
    const L = [];
    for (const s of list) { const q = L[L.length - 1]; if (q && s.x - q.x < 50) { q.v = (q.v * q.f + s.v * s.f) / (q.f + s.f); q.f += s.f; } else L.push({ ...s }); }
    // naam: het laatste punt vóór en het eerste punt na de file, in rijrichting
    const nm = (x, after) => {
      const o = c.codes.map((k, i) => ({ x: c.at[i] * dir, n: tmc.pts[k][2] })).filter(e => e.n).sort((a, b) => a.x - b.x);
      const e = after ? o.find(e => e.x >= x) || o[o.length - 1] : o.filter(e => e.x <= x).pop() || o[0];
      return e ? e.n : '';
    };
    let run = [];
    const flush = () => {
      if (!run.length) return;
      let len = 0, delay = 0, vs = 0;
      const pts = [];
      for (const i of run) {
        const s = L[i], pr = L[i - 1], nx = L[i + 1];
        const a = pr ? Math.min((s.x - pr.x) / 2, HALF_MAX) : 500, b = nx ? Math.min((nx.x - s.x) / 2, HALF_MAX) : 500;
        len += a + b; delay += (a + b) * (3.6 / Math.max(s.v, 5) - 3.6 / REF); vs += s.v * (a + b);
        const to = (o, f) => o ? [s.p[0] + (o.p[0] - s.p[0]) * f, s.p[1] + (o.p[1] - s.p[1]) * f] : null;
        if (i === run[0]) { const q = to(pr, pr ? a / (s.x - pr.x) : 0); if (q) pts.push(q); }
        pts.push(s.p);
        if (i === run[run.length - 1]) { const q = to(nx, nx ? b / (nx.x - s.x) : 0); if (q) pts.push(q); }
      }
      const first = L[run[0]], last = L[run[run.length - 1]];
      run = [];
      if (delay < 60 || len < 300) return;
      stats.slow++;
      const r = tmc.roads[c.road], cs = Math.round(vs / len), to = dir > 0 ? r[2] : r[1];
      const name = spanName(nm(first.x, false), nm(last.x, true));
      files.push({ cc: 'CH', road: r[0], name: to && !name.endsWith(to) ? name + ' → ' + to : name, delay: Math.round(delay), est: true, len: Math.round(len), cs,
        ty: cs < 20 ? 'Stilstaand verkeer' : 'Langzaam rijdend verkeer', trend: '', st: iso(Math.max(first.t, last.t)), segs: [{ h: cs < 30, p: (pts.length > 1 ? pts : [pts[0], pts[0]]).map(P) }], dir });
    };
    L.forEach((s, i) => { if (s.v < s.slow) run.push(i); else flush(); });
    flush();
  }
  return { files: files.sort((a, b) => b.delay - a.delay), stats };
}

// een berekende file op dezelfde weg, in dezelfde richting en binnen 3 km van een gemelde file is dezelfde file
function dedupeCH(reported, computed) {
  const pts = f => f.segs.flatMap(s => s.p);
  return computed.filter(f => !reported.some(g => g.road === f.road && (!g.dir || g.dir === f.dir) && pts(g).some(a => pts(f).some(b => dist(a, b) < 3000))));
}

// ---------- vrachtwagenparkings ----------
function parkingsCH(xml) {
  const out = [];
  for (const m of allTags(xml, 'parkingRecord')) {
    let pl = 0;
    for (const g of allTags(m.body, 'groupOfParkingSpaces')) if (/vehicleType[^>]*>lorry</.test(g.body)) pl += +oneTag(g.body, 'parkingNumberOfSpaces') || 0;
    const la = +oneTag(m.body, 'latitude'), lo = +oneTag(m.body, 'longitude');
    if (!pl || !inCH([la, lo])) continue;
    const val = t => unxml((allTags((allTags(m.body, t)[0] || {}).body, 'value')[0] || {}).body);
    out.push({ cc: 'CH', name: val('parkingName'), road: (val('roadIdentifier').match(/\b[AH]\d+\w?/) || [''])[0], pl, vl: 0, guarded: false, p: P([la, lo]) });
  }
  return out;
}

// ---------- rijverbod (Verkehrsregelnverordnung VRV, SR 741.11, art. 91) ----------
// Vrachtwagens > 3,5 t, opleggercombinaties > 5 t en aanhangers > 3,5 t: elke nacht 22:00-05:00, en op zondag en feestdagen de hele dag:
// 1 jan, Goede Vrijdag, 2e paasdag, Hemelvaart, 2e pinksterdag, 1 aug, 25 dec, en 26 dec behalve als Kerst op maandag of vrijdag valt.
// Een zondag is dus dicht van zaterdag 22:00 tot maandag 05:00.
function zurUTC(y, m, d, h) {
  const t = Date.UTC(y, m - 1, d, h);
  return t - (zurUTC.summer(t - 3600000) ? 2 : 1) * 3600000;
}
// zomertijd: laatste zondag van maart 01:00 UTC tot laatste zondag van oktober 01:00 UTC
zurUTC.summer = ms => {
  const y = new Date(ms).getUTCFullYear(), last = mo => 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay();
  return ms >= Date.UTC(y, 2, last(2), 1) && ms < Date.UTC(y, 9, last(9), 1);
};
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return Date.UTC(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
function holidaysCH(y) {
  const e = easter(y), plus = n => e + n * 864e5, fix = (mo, da) => Date.UTC(y, mo - 1, da);
  const h = [fix(1, 1), plus(-2), plus(1), plus(39), plus(50), fix(8, 1), fix(12, 25)];
  if (![1, 5].includes(new Date(fix(12, 25)).getUTCDay())) h.push(fix(12, 26));
  return h;
}
function banPeriodsCH(now) {
  const y0 = new Date(now).getUTCFullYear();
  const hol = new Set([y0 - 1, y0, y0 + 1].flatMap(holidaysCH));
  const day = new Date(now), t0 = Date.UTC(y0, day.getUTCMonth(), day.getUTCDate());
  const local = (t, h) => { const d = new Date(t); return zurUTC(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), h); };
  const out = [];
  for (let t = t0 - 5 * 864e5; t < t0 + 21 * 864e5; t += 864e5) {
    const k = hol.has(t) ? 'hol' : new Date(t).getUTCDay() === 0 ? 'we' : '';
    const add = (kind, st, en) => {
      const q = out[out.length - 1];
      if (q && st <= q.en) { q.en = Math.max(q.en, en); if (kind === 'hol' || q.k === 'night') q.k = kind === 'night' ? q.k : kind; } else out.push({ k: kind, st, en });
    };
    add('night', local(t - 864e5, 22), local(t, 5));
    if (k) add(k, local(t, 0), local(t + 864e5, 0));
  }
  return out;
}
function banCH(now) {
  now = now || Date.now();
  const per = banPeriodsCH(now), f = p => p && { k: p.k, st: iso(p.st), en: iso(p.en) };
  // next = het eerstvolgende verbod (vaak gewoon de nacht), day = de eerstvolgende zondag of feestdag als dat een ander verbod is
  const next = per.find(p => p.st > now), day = per.find(p => p.st > now && p.k !== 'night');
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: f(next), day: day === next ? undefined : f(day) };
}

module.exports = { situationsCH, eventsCH, sitesCH, filesCH, dedupeCH, parkingsCH, banCH, banPeriodsCH, holidaysCH };
