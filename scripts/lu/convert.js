// Luxemburg: zet de open DATEX II-feeds van CITA (Administration des ponts et chaussées, data.public.lu, CC0) om
// naar dezelfde vorm als de andere landen. Alleen de snelwegen (A1, A3, A4, A6, A7, A13) en de B40.
// Werkt in Node en in de browser (geen require nodig).
//
// eventsLU(xml, nowMs)               -> {files, inc, stats}   uit situationrecord36 (DATEX II v3.6): ongevallen, werken, afsluitingen
// filesLU([xml, ...], nowMs)         -> {files, stats}        uit trafficstatus_a1 ... _b40 (DATEX II 2.0): snelheid per meetpunt
// parkingsLU(xml)                    -> [{cc, id, name, road, pl, p}]     uit parking_static.xml
// parkingStatusLU(xml)               -> {id: {free, occ, tot, full, closed, t}}  uit parking_dynamic.xml (live bezetting)
// banLU(nowMs)                       -> {fr: {now, next}, de: {now, next}}      rijverbod > 7,5 t op zon- en feestdagen
//
// - Files: CITA publiceert zelf geen files. We berekenen ze uit de meetpunten (lussen/camera's, elke minuut):
//   meetpunt met gemiddelde snelheid onder 50 km/u = langzaam. Aaneengesloten langzame meetpunten op dezelfde weg en
//   rijrichting vormen één file; elk meetpunt telt tot halverwege zijn buren (max. 1 km). Vertraging = extra tijd ten
//   opzichte van 90 km/u (de maximumsnelheid voor vrachtwagens), dus een schatting (est: true, getoond met ≈).
// - Plaatsnamen: dichtstbijzijnde aansluiting uit CITA "Les échangeurs sur le réseau autoroutier national" (CC0, hieronder).
// - Soorten krijgen dezelfde (Nederlandse) namen als bij NDW, zodat site/i18n.js ze vertaalt.

// Aansluitingen (cita.lu/kml/echangeurs.kml, 16 dec 2026): naam, lat, lon
const JUNCTIONS = [
  ['Erpeldange', 49.87057, 6.12916], ['Ingeldorf', 49.85392, 6.12185], ['Ettelbruck', 49.83593, 6.09988], ['Schieren', 49.82017, 6.09835],
  ['Colmar-Berg', 49.80161, 6.11017], ['Mierscherbierg', 49.76065, 6.09173], ['Mersch', 49.75195, 6.09113], ['Schoenfels', 49.73773, 6.0975],
  ['Lorentzweiler', 49.70649, 6.13634], ['Waldhaff', 49.65205, 6.18503], ['Senningerberg', 49.64255, 6.21793], ['Cargo-Center', 49.63896, 6.23323],
  ['Munsbach', 49.64142, 6.26916], ['Flaxweiler', 49.66261, 6.35423], ['Potaschberg', 49.67829, 6.39718], ['Mertert', 49.69362, 6.44782],
  ['Wasserbillig', 49.72569, 6.48958], ['Kirchberg', 49.63594, 6.18249], ['Hamm', 49.61588, 6.17907], ['Croix de Gasperich', 49.57684, 6.12473],
  ['Croix de Cessange', 49.58596, 6.08725], ['Hesperange', 49.58131, 6.12837], ['Helfenterbruck', 49.60588, 6.08091], ['Strassen', 49.62053, 6.08321],
  ['Bridel', 49.63, 6.06668], ['Mamer', 49.63871, 6.00789], ['Steinfort', 49.63559, 5.95513], ['Leudelange-Nord', 49.56695, 6.08538],
  ['Leudelange-Sud', 49.55648, 6.05543], ['Pontpierre', 49.53623, 6.02356], ['Foetz', 49.52292, 6.00537], ['Jonction Esch', 49.52123, 6.00374],
  ['Lallange', 49.51572, 5.9948], ['Jonction Lankelz', 49.51264, 5.97622], ['Rond-Point Raemerich', 49.50867, 5.95774], ['Ehlerange', 49.51732, 5.9731],
  ['Differdange', 49.53394, 5.92808], ['Sanem', 49.54398, 5.91844], ['Pétange', 49.56091, 5.89504], ['Schifflange', 49.51331, 6.01449],
  ['Kayl', 49.49972, 6.05323], ['Burange', 49.49991, 6.08781], ['Croix de Bettembourg', 49.49685, 6.11703], ['Hellange', 49.50178, 6.13135],
  ['Frisange', 49.50682, 6.1928], ['Altwies', 49.51655, 6.24561], ['Mondorf', 49.5134, 6.2926], ['Schengen', 49.47816, 6.3634],
  ['Livange', 49.53173, 6.11323], ['Dudelange', 49.48556, 6.11768], ['Jonction Grunewald', 49.6404, 6.18992]
];

const allTags = (b, tag) => [...String(b || '').matchAll(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b([^>]*)>([\\s\\S]*?)</(?:[\\w-]+:)?' + tag + '>', 'g'))].map(m => ({ attr: m[1], body: m[2] }));
const oneTag = (b, tag) => { const m = String(b || '').match(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?' + tag + '>')); return m ? m[1].trim() : ''; };
const unxml = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const textOf = b => { const v = allTags(b, 'value'); const fr = v.find(x => /lang="fr/.test(x.attr)); return unxml((fr || v[0] || { body: '' }).body); };
const typeOf = attr => ((String(attr).match(/:type="(?:[\w-]+:)?(\w+)"/) || [])[1] || '');
const r4 = x => Math.round(x * 1e4) / 1e4;
const P = p => [r4(p[0]), r4(p[1])];
const dist = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const iso = s => { const d = typeof s === 'number' ? s : Date.parse(s || ''); return isFinite(d) ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
const inLU = p => p && p[0] > 49.4 && p[0] < 50.2 && p[1] > 5.7 && p[1] < 6.6;
const roadOf = s => { const m = String(s || '').match(/\b([AB])\s?0*(\d{1,2})\b/); return m ? m[1] + m[2] : ''; };
// dichtstbijzijnde aansluiting (binnen 4 km)
function junction(p) {
  let best = null, bd = 4000;
  for (const j of JUNCTIONS) { const d = dist(p, [j[1], j[2]]); if (d < bd) { bd = d; best = j[0]; } }
  return best || '';
}

// ---------- meldingen (situationrecord36) ----------
function eventsLU(xml, now) {
  now = now || Date.now();
  const files = [], inc = [];
  const stats = { situations: 0, records: 0, skipped: 0, noLocation: 0, types: {} };
  function where(rec) {
    let pts = [];
    const pl = oneTag(rec, 'posList');
    if (pl) { const n = pl.split(/\s+/).map(Number); for (let i = 0; i + 1 < n.length; i += 2) pts.push([n[i], n[i + 1]]); }
    if (!pts.length) for (const pc of allTags(rec, 'pointCoordinates')) { const la = +oneTag(pc.body, 'latitude'), lo = +oneTag(pc.body, 'longitude'); if (la && lo) pts.push([la, lo]); }
    pts = pts.filter(inLU);
    if (!pts.length) return null;
    const dest = unxml(oneTag(rec, 'roadDestination'));
    const road = roadOf(unxml(oneTag(rec, 'roadName'))) || roadOf(oneTag(rec, 'roadNumber')) || roadOf(dest);
    const ld = textOf(oneTag(rec, 'locationDescription'));
    return { pts, road, dest, ld, len: +oneTag(rec, 'lengthAffected') || 0 };
  }
  const mid = w => w.pts[Math.floor(w.pts.length / 2)];
  const lineOf = w => w.pts.length > 1 && w.len > 30 ? w.pts.map(P) : null;
  const nameOf = (w, both) => { const j = junction(mid(w)); return both ? j || w.dest : [j, w.dest].filter(Boolean).join(' – '); };
  function active(rec) {
    const st = oneTag(rec, 'validityStatus');
    if (st === 'suspended' || st === 'planned') return false;
    const a = Date.parse(oneTag(rec, 'overallStartTime')), b = Date.parse(oneTag(rec, 'overallEndTime'));
    if (isFinite(a) && a > now) return false;
    if (isFinite(b) && b < now) return false;
    return true;
  }
  const LORRY = /<(?:[\w-]+:)?vehicleType>(lorry|heavyGoodsVehicle|articulatedVehicle|largeGoodsVehicle)</;
  for (const s of String(xml || '').matchAll(/<(?:[\w-]+:)?situation\s[^>]*>([\s\S]*?)<\/(?:[\w-]+:)?situation>/g)) {
    stats.situations++;
    const recs = allTags(s[1], 'situationRecord').map(r => ({ type: typeOf(r.attr), b: r.body }));
    stats.records += recs.length;
    for (const r of recs) stats.types[r.type] = (stats.types[r.type] || 0) + 1;
    const live = recs.filter(r => active(r.b));
    if (!live.length) { stats.skipped++; continue; }
    const items = [];
    for (const r of live) {
      const w = where(r.b);
      if (!w) { stats.noLocation++; continue; }
      const st = iso(oneTag(r.b, 'overallStartTime')) || iso(oneTag(r.b, 'situationRecordCreationTime'));
      const en = iso(oneTag(r.b, 'overallEndTime'));
      const com = allTags(r.b, 'comment').map(c => textOf(c.body)).filter(Boolean).join(' · ');
      if (r.type === 'AbnormalTraffic') {
        const kind = oneTag(r.b, 'abnormalTrafficType');
        const len = +oneTag(r.b, 'queueLength') || w.len;
        const dly = +oneTag(r.b, 'delayTimeValue') || 0;
        if (len < 300 && dly < 60) continue;
        const stand = kind === 'stationaryTraffic';
        files.push({ cc: 'LU', road: w.road, name: nameOf(w), delay: dly ? Math.round(dly) : Math.round(len * (3.6 / 20 - 3.6 / 90)), est: !dly, len,
          cs: null, ty: stand ? 'Stilstaand verkeer' : kind === 'slowTraffic' ? 'Langzaam rijdend verkeer' : 'File', trend: '', st,
          segs: [{ h: stand || kind === 'queuingTraffic', p: lineOf(w) || [P(w.pts[0]), P(w.pts[0])] }] });
        continue;
      }
      if (/^(Accident|VehicleObstruction|AnimalPresenceObstruction|GeneralObstruction|EnvironmentalObstruction|InfrastructureDamageObstruction|PoorEnvironmentConditions)$/.test(r.type)) {
        const vo = oneTag(r.b, 'vehicleObstructionType');
        const t = r.type === 'Accident' ? 'Ongeval' : r.type === 'VehicleObstruction' && vo !== 'vehicleOnWrongCarriageway' ? 'Gestrand voertuig' : 'Obstakel op de weg';
        items.push({ t, sub: vo === 'vehicleOnWrongCarriageway' ? 'Spookrijder' : '', w, st, en: '', com, lorry: false });
        continue;
      }
      if (/^(MaintenanceWorks|ConstructionWorks|RoadOrCarriagewayOrLaneManagement|GeneralNetworkManagement|ReroutingManagement|SpeedManagement|NetworkManagement)$/.test(r.type)) {
        // alleen echte afsluitingen: rijbaan dicht, of een rijstrook (niet alleen de vluchtstrook)
        const kind = oneTag(r.b, 'roadOrCarriagewayOrLaneManagementType');
        const op = oneTag(r.b, 'numberOfOperationalLanes'), restr = +oneTag(r.b, 'numberOfLanesRestricted') || 0;
        const lanes = allTags(r.b, 'laneUsage').map(x => x.body.trim());
        const realLane = lanes.some(l => !/hardShoulder|emergencyLane|verge/.test(l));
        const lorry = LORRY.test(r.b) && !/Works$/.test(r.type);
        const slip = /bretelle|entrée|sortie|rampe/i.test(w.ld + ' ' + com);
        let sub = '';
        if (kind === 'roadClosed' || kind === 'carriagewayClosures' || op === '0') sub = slip ? 'Op- of afrit dicht' : kind === 'roadClosed' ? 'Weg dicht' : 'Rijbaan dicht';
        else if (restr > 0 || realLane || /laneClosures|singleAlternateLineTraffic|narrowLanes/.test(kind)) sub = 'Rijstrook dicht';
        else if (lorry) sub = 'Gewichtsbeperking';
        if (!sub) continue;
        items.push({ t: 'Afsluiting', sub, w, st, en, com, lorry, slip: sub === 'Op- of afrit dicht', cause: /Works$/.test(r.type) ? 'Wegwerkzaamheden' : '' });
      }
    }
    // zelfde soort melding in beide rijrichtingen (twee records in één situatie): één keer tonen
    const groups = {};
    for (const x of items) (groups[x.t + '|' + x.sub + '|' + x.w.road] = groups[x.t + '|' + x.sub + '|' + x.w.road] || []).push(x);
    for (const g of Object.values(groups)) {
      const both = g.length > 1 && dist(mid(g[0].w), mid(g[1].w)) < 3000 && g[0].w.dest !== g[1].w.dest;
      for (const x of both ? [g[0]] : g)
        inc.push({ cc: 'LU', t: x.t, sub: x.sub, cause: x.cause || '', com: x.com, lorry: x.lorry, st: x.st, en: x.en,
          p: P(mid(x.w)), line: x.t === 'Afsluiting' ? lineOf(x.w) : null, road: x.w.road, name: nameOf(x.w, both), both, slip: !!x.slip });
    }
  }
  return { files, inc, stats };
}

// ---------- files uit de meetpunten (trafficstatus_*) ----------
const SLOW = 50, REF = 90, HALF_MAX = 1000;
// rijrichting uit de code in het meetpunt-id: A1.GT.8099 -> GT; tunnelmeetpunten A7.NTGRF.8990 -> NF; opritten e.d. tellen niet mee
const dirCode = c => /^[A-Z]{2}$/.test(c) ? c : (c.match(/^([A-Z])T[A-Z]{2,3}([A-Z])$/) || []).slice(1).join('');
function filesLU(xmls, now) {
  now = now || Date.now();
  const sites = [];
  const stats = { sites: 0, used: 0, old: 0, slow: 0 };
  for (const xml of xmls || []) {
    for (const sm of allTags(xml, 'siteMeasurements')) {
      stats.sites++;
      const b = sm.body;
      const id = (b.match(/measurementSiteReference\b[^>]*\bid="([^"]+)"/) || [])[1] || '';
      const [roadRaw, code] = id.split('.');
      const dc = dirCode(code || '');
      const road = roadOf(oneTag(b, 'roadNumber') || roadRaw);
      const km = +oneTag(oneTag(b, 'fromPoint'), 'distanceAlong');
      const la = +oneTag(b, 'latitude'), lo = +oneTag(b, 'longitude');
      if (!dc || !road || !isFinite(km) || !inLU([la, lo])) continue;
      const t = Date.parse(oneTag(b, 'measurementTimeDefault'));
      if (!isFinite(t) || now - t > 15 * 60000) { stats.old++; continue; }
      const sp = oneTag(oneTag(b, 'averageVehicleSpeed'), 'speed');
      const occ = +oneTag(oneTag(b, 'occupancy'), 'percentage') || 0;
      let v = sp === '' ? NaN : +sp;
      // snelheid 0 zonder bezetting = geen verkeer gemeten (bv. 's nachts); 0 met hoge bezetting = stilstand
      if (v === 0 && occ < 25) v = NaN;
      if (v === 0) v = 5;
      if (!isFinite(v)) continue;
      stats.used++;
      sites.push({ key: road + '.' + dc, road, km, p: [la, lo], v, t });
    }
  }
  const by = {};
  for (const s of sites) (by[s.key] = by[s.key] || []).push(s);
  const files = [];
  for (const list of Object.values(by)) {
    list.sort((a, b) => a.km - b.km);
    // dubbele meetpunten (zelfde km) samenvoegen: laagste snelheid telt
    const L = [];
    for (const s of list) { const q = L[L.length - 1]; if (q && Math.abs(q.km - s.km) < 20) { if (s.v < q.v) Object.assign(q, s); } else L.push({ ...s }); }
    let run = [];
    const flush = () => {
      if (!run.length) return;
      let len = 0, delay = 0, vs = 0;
      const pts = [];
      for (const i of run) {
        const s = L[i], pr = L[i - 1], nx = L[i + 1];
        const a = pr ? Math.min((s.km - pr.km) / 2, HALF_MAX) : 500, b = nx ? Math.min((nx.km - s.km) / 2, HALF_MAX) : 500;
        len += a + b; delay += (a + b) * (3.6 / s.v - 3.6 / REF); vs += s.v * (a + b);
        // lijn: van halverwege de vorige naar halverwege de volgende (rechte stukken tussen meetpunten)
        const towards = (o, f) => o ? [s.p[0] + (o.p[0] - s.p[0]) * f, s.p[1] + (o.p[1] - s.p[1]) * f] : null;
        if (i === run[0]) { const q = towards(pr, pr ? a / (s.km - pr.km) : 0); if (q) pts.push(q); }
        pts.push(s.p);
        if (i === run[run.length - 1]) { const q = towards(nx, nx ? b / (nx.km - s.km) : 0); if (q) pts.push(q); }
      }
      const first = L[run[0]], last = L[run[run.length - 1]];
      run = [];
      if (delay < 90 || len < 300) return;
      stats.slow++;
      const j1 = junction(first.p), j2 = junction(last.p);
      const cs = Math.round(vs / len);
      files.push({ cc: 'LU', road: first.road, name: j1 && j2 && j1 !== j2 ? `${j1} – ${j2}` : j1 || j2 || `km ${(first.km / 1000).toFixed(1)}`,
        delay: Math.round(delay), est: true, len: Math.round(len), cs, ty: cs < 20 ? 'Stilstaand verkeer' : 'Langzaam rijdend verkeer', trend: '',
        st: iso(Math.max(first.t, last.t)), segs: [{ h: cs < 30, p: pts.map(P) }] });
    };
    L.forEach((s, i) => { if (s.v < SLOW) run.push(i); else flush(); });
    flush();
  }
  return { files: files.sort((a, b) => b.delay - a.delay), stats };
}

// ---------- vrachtwagenparkings ----------
function parkingsLU(xml) {
  const out = [];
  for (const m of String(xml || '').matchAll(/<(?:[\w-]+:)?parkingRecord\s([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?parkingRecord>/g)) {
    const b = m[2];
    let lorry = 0;
    for (const g of allTags(b, 'groupOfParkingSpaces')) if (/<(?:[\w-]+:)?vehicleType>lorry</.test(g.body)) lorry += +oneTag(g.body, 'parkingNumberOfSpaces') || 0;
    if (!lorry) continue;
    const q = oneTag(b, 'pointCoordinates');
    const la = +oneTag(q, 'latitude'), lo = +oneTag(q, 'longitude');
    if (!inLU([la, lo])) continue;
    out.push({ cc: 'LU', id: (m[1].match(/\bid="([^"]+)"/) || [])[1] || '', name: textOf(oneTag(b, 'parkingName')), road: roadOf(textOf(oneTag(b, 'roadIdentifier'))),
      pl: lorry, vl: 0, guarded: false, p: P([la, lo]) });
  }
  return out;
}
function parkingStatusLU(xml) {
  const out = {};
  for (const r of allTags(String(xml || ''), 'parkingRecordStatus')) {
    const id = (r.body.match(/parkingRecordReference\b[^>]*\bid="([^"]+)"/) || [])[1];
    if (!id) continue;
    const free = oneTag(r.body, 'parkingNumberOfVacantSpaces'), occ = oneTag(r.body, 'parkingNumberOfOccupiedSpaces');
    const st = oneTag(r.body, 'parkingSiteStatus');
    out[id] = { free: free === '' ? null : +free, occ: occ === '' ? null : +occ, tot: free !== '' && occ !== '' ? +free + +occ : null,
      full: st === 'full' || st === 'overcrowded' || free === '0', closed: /closed/.test(oneTag(r.body, 'parkingSiteOpeningStatus')) || st === 'closed',
      t: iso(oneTag(r.body, 'parkingStatusOriginTime')) };
  }
  return out;
}

// ---------- rijverbod > 7,5 t (règlement grand-ducal du 19 juillet 1997) ----------
// (geldende tekst: legilux.public.lu/eli/etat/leg/rgd/1997/07/19/n2/consolide/20241223, nagekeken 16-12-2026)
// Doorgaand vrachtverkeer > 7,5 t op alle openbare wegen in Luxemburg:
//  - van België of Duitsland naar Frankrijk: za en dag voor feestdag 21:30 tot zo/feestdag 21:45
//  - van België of Frankrijk naar Duitsland: za en dag voor feestdag 23:30 tot zo/feestdag 21:45
// Feestdagen (art. 3): 1 jan, 2e paasdag, 1 mei, Hemelvaart, 2e pinksterdag, 15 aug, 1 nov, 25 dec;
// richting Frankrijk ook 8 mei, 14 juli, 11 nov; richting Duitsland ook Goede Vrijdag, Sacramentsdag, 3 okt, 26 dec.
function luxUTC(y, m, d, h, mi) {
  const lastSun = mo => { const x = new Date(Date.UTC(y, mo, 31)); return 31 - x.getUTCDay(); };
  const t = Date.UTC(y, m - 1, d, h, mi || 0);
  const summer = t >= Date.UTC(y, 2, lastSun(2), 2) && t < Date.UTC(y, 9, lastSun(9), 3);
  return t - (summer ? 2 : 1) * 3600000;
}
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return Date.UTC(y, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
function holidaysLU(y, dir) {
  const e = easter(y), plus = n => e + n * 864e5, fix = (mo, da) => Date.UTC(y, mo - 1, da);
  const h = [fix(1, 1), plus(1), fix(5, 1), plus(39), plus(50), fix(8, 15), fix(11, 1), fix(12, 25)];
  if (dir === 'fr') h.push(fix(5, 8), fix(7, 14), fix(11, 11));
  if (dir === 'de') h.push(plus(-2), plus(60), fix(10, 3), fix(12, 26));
  return h;
}
function banPeriodsLU(now, dir) {
  const y0 = new Date(now).getUTCFullYear(), per = [];
  const [sh, sm] = dir === 'fr' ? [21, 30] : [23, 30];
  for (const y of [y0 - 1, y0, y0 + 1]) {
    const hol = new Set(holidaysLU(y, dir));
    for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 864e5) {
      const isHol = hol.has(t);
      if (new Date(t).getUTCDay() !== 0 && !isHol) continue;
      const pv = new Date(t - 864e5), d = new Date(t);
      per.push({ k: isHol ? 'hol' : 'we', st: luxUTC(pv.getUTCFullYear(), pv.getUTCMonth() + 1, pv.getUTCDate(), sh, sm), en: luxUTC(y, d.getUTCMonth() + 1, d.getUTCDate(), 21, 45) });
    }
  }
  per.sort((a, b) => a.st - b.st);
  const out = [];
  for (const p of per) { const q = out[out.length - 1]; if (q && p.st <= q.en) { q.en = Math.max(q.en, p.en); if (p.k === 'hol') q.k = 'hol'; } else out.push({ ...p }); }
  return out;
}
function banLU(now) {
  now = now || Date.now();
  const res = {};
  for (const dir of ['fr', 'de']) {
    const per = banPeriodsLU(now, dir);
    const f = p => p && { k: p.k, st: iso(p.st), en: iso(p.en) };
    res[dir] = { now: per.filter(p => p.st <= now && p.en > now).map(f), next: f(per.find(p => p.st > now)) };
  }
  return res;
}

if (typeof module !== 'undefined') module.exports = { eventsLU, filesLU, parkingsLU, parkingStatusLU, banLU, banPeriodsLU, holidaysLU, JUNCTIONS };
