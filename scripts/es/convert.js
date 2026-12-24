// Spanje: zet drie open bronnen (geen account) om naar dezelfde vorm als de andere landen.
// - DGT (heel Spanje behalve Catalonië en Baskenland): DATEX II v3.7, het Spaanse nationale toegangspunt nap.dgt.es
// - SCT (Catalonië): incidenciesGML.xml van de Servei Català de Trànsit
// - Trafikoa / Open Data Euskadi (Baskenland): JSON-API
//
// eventsDGT(xml, now)            -> {files, inc, stats}
// eventsSCT(xml, now)            -> {files, inc, stats}
// eventsEUS(incidences, now)     -> {files, inc, stats}
// passesEUS(incidences)          -> [melding]                 bergpassen die voor vrachtwagens dicht zijn of kettingen vragen
// calendarES(sheets)             -> {roads: [...], adr: [...], last}   maandkalender (Excel) van DGT
// banES(cal, now)                -> {list, perm, adr, last}   rijverboden > 7,5 t per weg, komende 14 dagen
//
// - DGT meldt bijna geen files (alleen werken, afsluitingen, ongevallen, pech, sneeuw). Files komen vooral uit Catalonië.
// - "DGT3.0" zijn de V16-pechlampen die in Spanje verplicht zijn: elke lamp die aan staat is een voertuig met pech.
//   Dat zijn er honderden, daarom alleen op de hoofdwegen.
// - Baskenland geeft geen eindtijd: een melding blijft 2 uur staan (werken 4 uur).
// - Kleine wegen krijgen hw: false; het vinkje "Alleen A- en N-wegen" laat die weg. (A-1205 is een regionale weg, A-2 een snelweg.)

const HOUR = 3600e3, DAY = 24 * HOUR;
const r4 = x => Math.round(x * 1e4) / 1e4;
const isoES = t => t == null || !isFinite(t) ? '' : new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
const unxml = s => String(s || '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');
const kmTxt = x => String(Math.round(x * 10) / 10);
const distES = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
// Spanje inclusief Balearen en Canarische Eilanden
const inES = p => p[0] > 27 && p[0] < 44.5 && p[1] > -18.5 && p[1] < 4.7;
// hoofdweg: autopistas/autovías (A-2, AP-7, SE-30, C-17), radiales (R-3) en alle N-wegen
const mainES = r => /^(N|AP|AG|R)-/.test(r) || /^[A-Z]{1,2}-\d{1,2}[A-Z]?$/.test(r);
const roadOf = r => { const road = String(r || '').trim(); return mainES(road) ? { road } : { road, hw: false }; };

// Spaanse wettijd (vasteland) -> UTC
function madridUTC(y, m, d, h, mi) {
  const lastSun = mo => 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay();
  const t = Date.UTC(y, m - 1, d, h, mi || 0);
  const summer = t >= Date.UTC(y, 2, lastSun(2), 2) && t < Date.UTC(y, 9, lastSun(9), 3);
  return t - (summer ? 2 : 1) * HOUR;
}
// "ENTRADA A VALENCIA CENTRO" enz. is vrije tekst; alleen een korte plaatsnaam gebruiken als richting
function destES(s) {
  s = unxml(s).replace(/\s+/g, ' ').trim().replace(/^(sentido|cap a|direcci[oó]n?)\s+/i, '');
  if (!s || s.length > 24 || !/^[\p{L}' .\-/()·]+$/u.test(s) || /ambos|ambdos|sentid|disponible|tallat|carril|velocitat|horari|\bkm\b|^(norte|sur|este|oeste)$/i.test(s)) return '';
  return s === s.toUpperCase() || s === s.toLowerCase() ? s.toLowerCase().replace(/(^|[\s/(.\-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase()).replace(/ (De|Del|La|Las|Los|El|Y|I) /g, x => x.toLowerCase()) : s;
}

// ---------- DGT ----------
const CAUSE = { roadworks: 'Wegwerkzaamheden', accident: 'Ongeval', vehicleStuck: 'Gestrand voertuig', snowfall: 'Sneeuw', frost: 'Gladheid', fog: 'Mist', rockfalls: 'Aardverschuiving', landslips: 'Aardverschuiving', flooding: 'Overstroming',
  damagedRoadSurface: 'Schade aan wegdek', shedLoad: 'Verloren lading', objectOnTheRoad: 'Voorwerpen op de weg' };
function eventsDGT(xml, now) {
  const files = [], inc = [], stats = { records: 0, old: 0, noLocation: 0, beacons: 0, beaconsSkipped: 0 };
  const seen = new Set();
  const one = (s, t) => { const m = s.match(new RegExp('<(?:\\w+:)?' + t + '>([^<]*)</')); return m ? unxml(m[1]).trim() : ''; };
  for (const sit of String(xml).matchAll(/<sit:situation [^>]*>([\s\S]*?)<\/sit:situation>/g)) {
    const recs = [];
    for (const m of sit[1].matchAll(/<sit:situationRecord ([^>]*)>([\s\S]*?)<\/sit:situationRecord>/g)) {
      stats.records++;
      const b = m[2], st = Date.parse(one(b, 'overallStartTime')), en = Date.parse(one(b, 'overallEndTime'));
      if (st > now || en < now || one(b, 'validityStatus') !== 'active') { stats.old++; continue; }
      const pts = [];
      for (const tag of ['from', 'to', 'point']) for (const q of b.matchAll(new RegExp('<loc:' + tag + '(?: [^>]*)?>([\\s\\S]*?)</loc:' + tag + '>', 'g'))) {
        const p = [+one(q[1], 'latitude'), +one(q[1], 'longitude')];
        if (inES(p)) pts.push({ p, km: one(q[1], 'kilometerPoint') === '' ? null : +one(q[1], 'kilometerPoint'), town: one(q[1], 'municipality') });
      }
      if (!pts.length) { stats.noLocation++; continue; }
      const lane = b.match(/<loc:laneUsage(?: _extendedValue="(\w+)")?>([^<]*)</) || [];
      const cause = ['roadMaintenanceType', 'accidentType', 'vehicleObstructionType', 'poorEnvironmentType', 'environmentalObstructionType', 'obstructionType', 'infrastructureDamageType'].map(t => CAUSE[one(b, t)]).find(Boolean) || (one(b, 'causeType') === 'accident' ? 'Ongeval' : one(b, 'causeType') === 'infrastructureDamageObstruction' ? 'Schade aan wegdek' : '');
      recs.push({ b, type: (m[1].match(/type="sit:(\w+)"/) || [])[1], st, en: isFinite(en) ? en : null, pts, cause, lane: lane[1] || lane[2] || '', k: one(b, 'roadOrCarriagewayOrLaneManagementType'), veh: one(b, 'vehicleType'),
        src: one(b, 'sourceIdentification'), road: one(b, 'roadName'), dest: destES(one(b, 'roadDestination')), both: one(b, 'tpegDirectionRoad') === 'both', sense: one(b, 'tpegDirectionRoad'), slip: /SlipRoad/.test(b),
        num: t => { const v = parseFloat(one(b, t)); return isFinite(v) ? v : 0; } });
    }
    if (!recs.length) continue;
    const base = r => {
      const [a, z] = [r.pts[0], r.pts[r.pts.length - 1]], kms = r.pts.map(q => q.km).filter(x => x != null).sort((x, y) => x - y);
      const km = !kms.length ? '' : kmTxt(kms[0]) === kmTxt(kms[kms.length - 1]) ? `km ${kmTxt(kms[0])}` : `km ${kmTxt(kms[0])}–${kmTxt(kms[kms.length - 1])}`;
      const d = r.pts.length > 1 ? distES(a.p, z.p) : 0, line = d > 30 && d < 60000 ? [a, z].map(q => q.p.map(r4)) : null;
      return { ...roadOf(r.road), cc: 'ES', name: (a.town && z.town && a.town !== z.town ? a.town + ' → ' + z.town : a.town || z.town) + (km ? ` (${km})` : '') + (r.dest && !r.both ? ` → ${r.dest}` : ''),
        st: isoES(r.st), en: isoES(r.en), p: (line ? [(a.p[0] + z.p[0]) / 2, (a.p[1] + z.p[1]) / 2] : a.p).map(r4), line, both: r.both, slip: r.slip };
    };
    const add = (r, o) => {
      const x = { ...base(r), t: 'Afsluiting', sub: '', cause: '', com: '', lorry: false, ...o };
      const id = [x.t, x.sub, x.road, x.name, r.sense, x.lorry, (x.ev || []).join()].join('|');
      if (!seen.has(id)) { seen.add(id); inc.push(x); }
    };
    // files
    for (const r of recs.filter(r => r.type === 'AbnormalTraffic' && now - r.st < DAY)) {
      const kind = one(r.b, 'abnormalTrafficType'), x = base(r), kms = r.pts.map(q => q.km), len = Math.round(Math.abs(kms[kms.length - 1] - kms[0]) * 1000) || 0;
      const stand = /stationary/.test(kind), heavy = stand || /queu|heavy/i.test(kind);
      files.push({ cc: 'ES', ...roadOf(r.road), name: x.name, delay: len ? Math.round(len * (3.6 / (heavy ? 20 : 40) - 3.6 / 80)) : 0, est: true, ...(len ? {} : { nd: true }), len, cs: null,
        ty: stand ? 'Stilstaand verkeer' : heavy ? 'File' : 'Langzaam rijdend verkeer', trend: '', st: x.st, ...(r.cause ? { cause: r.cause } : {}), segs: [{ h: heavy, p: x.line || [x.p, x.p] }] });
    }
    // afsluitingen: de zwaarste per situatie en rijrichting
    const shoulder = r => /Shoulder/i.test(r.lane);
    const rank = r => r.k === 'roadClosed' ? 3 : r.k === 'carriagewayClosures' ? 2 : /^(laneClosures|singleAlternateLineTraffic)$/.test(r.k) || r.k === 'doNotUseSpecifiedLanesOrCarriageways' && /Lane$/.test(r.lane) && !/^all/.test(r.lane) && !r.num('vehicleWidth') ? 1 : 0;
    const cl = recs.filter(r => rank(r) && !shoulder(r) && /^(anyVehicle|)$/.test(r.veh) && !r.num('grossVehicleWeight') && !r.num('vehicleWidth')).sort((a, b) => rank(b) - rank(a));
    const incident = recs.find(r => /^(Ongeval|Gestrand voertuig)$/.test(r.cause) && now - r.st < DAY);
    const done = new Set();
    for (const r of cl) {
      if (done.has(r.sense)) continue;
      done.add(r.sense);
      if (incident && rank(r) === 1) continue;     // staat al bij het ongeval of de pech
      add(r, { sub: r.slip ? 'Op- of afrit dicht' : ['', 'Rijstrook dicht', 'Rijbaan dicht', 'Weg dicht'][rank(r)], cause: r.cause });
    }
    // alleen voor vrachtwagens: verbod bij sneeuw, gewicht, breedte, sneeuwkettingen
    for (const r of recs) {
      const t = r.num('grossVehicleWeight'), w = r.num('vehicleWidth'), l = r.num('vehicleLength');
      if (r.type === 'RoadOrCarriagewayOrLaneManagement' && /heavyVehicle|lorry|articulated/i.test(r.veh) && /^(doNotUse|roadClosed|carriagewayClosures)/.test(r.k)) add(r, { sub: 'Weg dicht', cause: r.cause, lorry: true });
      else if (t > 3 && t <= 60) add(r, { sub: 'Gewichtsbeperking', cause: r.cause, lorry: true, ev: [`> ${t} t`] });
      else if (w >= 2 && w < 3.5) add(r, { sub: 'Breedtebeperking', cause: r.cause, lorry: true, ev: [`> ${w} m`] });
      else if (l > 6 && l < 20) add(r, { sub: 'Weg dicht', cause: r.cause, lorry: true, ev: [`> ${l} m`] });
      if (r.type === 'WinterDrivingManagement') add(r, { sub: 'Sneeuwkettingen verplicht', lorry: true });
    }
    // ongeval, pech, obstakel
    const lanes = cl.some(r => rank(r) === 1) ? 'Rijstrook dicht' : '';
    if (incident) {
      if (incident.src === 'DGT3.0') { if (!mainES(incident.road)) { stats.beaconsSkipped++; continue; } stats.beacons++; }
      add(incident, { t: incident.cause, com: lanes });
    } else {
      const o = recs.find(r => /^(Aardverschuiving|Overstroming|Verloren lading|Voorwerpen op de weg)$/.test(r.cause) && now - r.st < 2 * DAY && !/Management|MaintenanceWorks|Instruction/.test(r.type));
      if (o) add(o, { t: 'Obstakel op de weg', sub: o.cause, com: lanes });
    }
  }
  return { files, inc, stats };
}

// ---------- Catalonië ----------
const CAUSE_CAT = [[/accident/i, 'Ongeval'], [/avaria|retirada de vehicle|vehicle (aturat|avariat)/i, 'Gestrand voertuig'], [/neu\b|allaus/i, 'Sneeuw'], [/gel\b|glaçad/i, 'Gladheid'], [/esllavissada|despreniment/i, 'Aardverschuiving'], [/inundaci|aigua/i, 'Overstroming'],
  [/incendi/i, 'Brand op of bij de weg'], [/obstacle|objecte/i, 'Voorwerpen op de weg'], [/pèrdua de càrrega/i, 'Verloren lading'], [/boira/i, 'Mist']];
function eventsSCT(xml, now) {
  const files = [], inc = [], stats = { records: 0, skipped: 0, noLocation: 0 };
  for (const m of String(xml).matchAll(/<gml:featureMember>([\s\S]*?)<\/gml:featureMember>/g)) {
    stats.records++;
    const g = t => { const q = m[1].match(new RegExp('<cite:' + t + '>([^<]*)<')); return q ? unxml(q[1]).trim() : ''; };
    const c = (m[1].match(/<gml:coordinates[^>]*>([^<]*)</) || [])[1], q = String(c || '').split(',').map(Number), p = [q[1], q[0]].map(r4);
    if (!inES(p)) { stats.noLocation++; continue; }
    const st = Date.parse(g('data')), desc = g('descripcio'), kind = g('descripcio_tipus'), head = g('cap_a'), works = /obres/i.test(kind), causa = g('causa');
    if (st > now + HOUR) { stats.skipped++; continue; }
    const a = parseFloat(g('pk_inici')), b = parseFloat(g('pk_fi')), okKm = isFinite(a) && isFinite(b) && (b > 0 || a < 5) && Math.abs(a - b) < 40;
    const km = !isFinite(a) ? '' : okKm && a !== b ? `km ${kmTxt(Math.min(a, b))}–${kmTxt(Math.max(a, b))}` : `km ${kmTxt(a)}`;
    const both = /ambdos/i.test(g('sentit')), dest = destES(head.split('-')[0]), cause = (CAUSE_CAT.find(x => x[0].test(causa)) || [])[1] || (works || /obres|treballs/i.test(causa) ? 'Wegwerkzaamheden' : '');
    const lane = /carrils? .*tallat|carril.*tal/i.test(head);
    const x = { cc: 'ES', ...roadOf(g('carretera')), name: [km, dest && !both ? '→ ' + dest : ''].filter(Boolean).join(' '), st: isoES(st), en: '', p, line: null, both, slip: false, lorry: false, sub: '', com: '' };
    if (/calçada tallada/i.test(desc)) inc.push({ ...x, t: 'Afsluiting', sub: both ? 'Weg dicht' : 'Rijbaan dicht', cause });
    else if (works) inc.push({ ...x, t: 'Afsluiting', sub: 'Rijstrook dicht', cause });
    else if (/retenc|congesti|aturad/i.test(desc) && now - st < DAY) {
      const len = okKm ? Math.round(Math.abs(a - b) * 1000) : 0, heavy = /congesti|aturad/i.test(desc);
      files.push({ cc: 'ES', ...roadOf(x.road), name: x.name, delay: len ? Math.round(len * (3.6 / (heavy ? 20 : 40) - 3.6 / 80)) : 0, est: true, ...(len ? {} : { nd: true }), len, cs: null,
        ty: heavy ? 'File' : 'Langzaam rijdend verkeer', trend: '', st: x.st, ...(cause ? { cause } : {}), segs: [{ h: heavy, p: [p, p] }] });
    } else if (!/^(Ongeval|Gestrand voertuig)$/.test(cause)) { stats.skipped++; continue; }
    if (/^(Ongeval|Gestrand voertuig)$/.test(cause) && now - st < DAY) inc.push({ ...x, t: cause, cause: '', com: lane ? 'Rijstrook dicht' : '' });
  }
  return { files, inc, stats };
}

// ---------- Baskenland ----------
const eusTime = s => { const m = String(s || '').match(/^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/); return m ? madridUTC(+m[1], +m[2], +m[3], +m[4], +m[5]) : NaN; };
const eusPoint = i => { const p = [+i.latitude, +i.longitude].map(r4); return inES(p) ? p : null; };
const eusBase = i => {
  const a = +i.pkStart, b = +i.pkEnd, km = a > 0 ? (b > 0 && a !== b && Math.abs(a - b) < 60 ? `km ${kmTxt(Math.min(a, b))}–${kmTxt(Math.max(a, b))}` : `km ${kmTxt(a)}`) : '', d = destES(i.direction);
  return { cc: 'ES', ...roadOf(i.road), name: [i.cityTown ? i.cityTown + (km ? ` (${km})` : '') : km, d ? '→ ' + d : ''].filter(Boolean).join(' '), st: isoES(eusTime(i.startDate)), en: '', p: eusPoint(i), line: null, both: false, slip: false, lorry: false, sub: '', cause: '', com: '' };
};
function eventsEUS(list, now) {
  const files = [], inc = [], stats = { records: 0, old: 0, noLocation: 0 }, seen = new Set();
  for (const i of list) {
    if (String(i.sourceId) !== '1' || !/^(Accidente|Seguridad vial|Otras incidencias|Obras|Retenci[oó]n)$/.test(i.incidenceType) || seen.has(i.incidenceId)) continue;
    seen.add(i.incidenceId);
    stats.records++;
    const t = eusTime(i.startDate), works = i.incidenceType === 'Obras';
    if (!(t <= now + 10 * 60000) || now - t > (works ? 4 : 2) * HOUR) { stats.old++; continue; }
    const x = eusBase(i);
    if (!x.p || !i.road) { stats.noLocation++; continue; }
    const jam = { Negro: 'Stilstaand verkeer', Rojo: 'Langzaam rijdend verkeer' }[i.incidenceLevel] || '';
    const c = String(i.cause || '');
    const k = i.incidenceType === 'Accidente' ? ['Ongeval', ''] : /aver[ií]a/i.test(c) ? ['Gestrand voertuig', ''] : /desprendimiento/i.test(c) ? ['Obstakel op de weg', 'Aardverschuiving'] : /ca[ií]da de objetos|obst[aá]culo/i.test(c) ? ['Obstakel op de weg', 'Voorwerpen op de weg'] : /gasoil|aceite/i.test(c) ? ['Obstakel op de weg', 'Oliespoor'] : null;
    if (works) inc.push({ ...x, t: 'Afsluiting', sub: 'Wegwerkzaamheden', com: jam });
    else if (k) inc.push({ ...x, t: k[0], sub: k[1], com: jam });
    if (jam) files.push({ cc: 'ES', ...roadOf(i.road), name: x.name, delay: 0, est: true, nd: true, len: 0, cs: null, ty: jam, trend: '', st: x.st, ...(works ? { cause: 'Wegwerkzaamheden' } : k ? { cause: k[1] || k[0] } : {}), segs: [{ h: jam === 'Stilstaand verkeer', p: [x.p, x.p] }] });
  }
  return { files, inc, stats };
}
// Bergpassen: "T: Abierto C: Cerrado A: Cadenas" (T = auto, C = vrachtwagen, A = trekker met oplegger). De nieuwste stand per pas telt.
function passesEUS(list) {
  const by = new Map();
  for (const i of list) {
    if (String(i.sourceId) !== '1' || i.incidenceType !== 'Puertos de montaña' || !eusPoint(i)) continue;
    const k = [i.road, i.pkStart, i.latitude].join('|');
    if (!by.has(k) || eusTime(by.get(k).startDate) < eusTime(i.startDate)) by.set(k, i);
  }
  return [...by.values()].flatMap(i => {
    const s = String(i.incidenceLevel || '').split(/\bC:/)[1] || '';
    const sub = /cerrado/i.test(s) ? 'Weg dicht' : /cadenas/i.test(s) ? 'Sneeuwkettingen verplicht' : '';
    return sub ? [{ ...eusBase(i), t: 'Afsluiting', sub, cause: 'Sneeuw', lorry: true }] : [];
  });
}

// ---------- rijverboden > 7,5 t ----------
const MES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const num = s => { const v = parseFloat(String(s || '').replace(/\s/g, '').replace(',', '.')); return isFinite(v) ? Math.round(v * 100) / 100 : null; };
const place = s => String(s || '').replace(/\s+/g, ' ').replace(/\.$/, '').trim();
// "Entrada Madrid" -> {to}, "Salida Madrid" -> {out}, "Ambos sentidos" -> {}
function senseES(s) {
  s = place(s);
  if (!s || /ambos/i.test(s)) return {};
  const out = s.match(/^salida (.+)/i);
  return out ? { out: out[1] } : { to: s.replace(/^(entrada|sentido)\s+/i, '').replace(/^frontera/, 'Frontera') };
}
// Maandkalender van DGT: per werkblad (maand) eerst de dagen voor gevaarlijke stoffen, dan per dag de wegen voor vrachtwagens > 7,5 t.
function calendarES(sheets) {
  const roads = [], adr = [];
  let last = 0;
  for (const rows of sheets) {
    let y = 0, mo = 0, day = 0, part = '', cur = null, dayRoads = [];
    for (const o of rows) {
      const c = ['B', 'C', 'D', 'E', 'F', 'G', 'H'].map(k => place(o[k]));
      const head = c[0].match(/^(\p{L}+) (?:de )?(\d{4})$/u);
      if (head && MES.includes(head[1].toLowerCase())) { mo = MES.indexOf(head[1].toLowerCase()) + 1; y = +head[2]; last = Math.max(last, madridUTC(mo === 12 ? y + 1 : y, mo === 12 ? 1 : mo + 1, 1, 0)); continue; }
      if (!y) continue;
      if (/^mercanc[ií]as peligrosas/i.test(c[0])) { part = 'adr'; continue; }
      if (/^veh[ií]culos pesados/i.test(c[0])) { part = 'heavy'; continue; }
      if (part === 'adr' && /^\d{1,2}$/.test(c[0]) && /^\d\d?[:,.]\d\d$/.test(c[1])) {
        const [h1, h2] = [c[1], c[2]].map(x => x.split(/[:,.]/).map(Number));
        adr.push({ st: madridUTC(y, mo, +c[0], h1[0], h1[1]), en: madridUTC(y, mo, +c[0], h2[0], h2[1]), ...(/^todas las comunidades aut[oó]nomas$/i.test(c[3]) ? {} : { reg: c[3] }) });
        continue;
      }
      if (part !== 'heavy') continue;
      const d = c[0].match(/^(?:lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo) (\d{1,2}) de (\p{L}+)/iu);
      if (d) { day = MES.indexOf(d[2].toLowerCase()) + 1 === mo ? +d[1] : 0; cur = null; dayRoads = []; continue; }
      if (/^\[?\(?excepto.*(residencia|domicili)/i.test(c[0])) { if (cur) cur.forEach(x => { x.home = true; }); continue; }
      const a = num(c[1]), b = num(c[3]);
      if (!day || a == null || b == null) continue;
      if (!c[0] && cur) { for (const x of cur) { x.km.push([a, b]); x.b = c[4]; } continue; }   // vervolgtraject van dezelfde weg
      if (!c[0]) continue;
      cur = [...c[5].matchAll(/(\d{1,2})[,.:](\d\d)\s*-\s*(\d{1,2})[,.:](\d\d)/g)].map(h => ({ road: c[0].replace(/\s*\/\s*/g, '/'), km: [[a, b]], a: c[2], b: c[4], ...senseES(c[6]), st: madridUTC(y, mo, day, +h[1], +h[2]), en: madridUTC(y, mo, day, +h[3], +h[4]) }));
      roads.push(...cur);
    }
  }
  return { roads, adr, last };
}

// Vaste regels van de regio's die hun eigen verkeersregels maken. NIEUW JAAR? Nieuwe besluiten komen in januari/februari in de BOE
// (zoek "medidas especiales de regulación de tráfico" en "restricciones a la circulación"); pas dan REGIO, CAT en VAST aan.
// De besluiten van 2026 blijven gelden tot die er zijn, behalve de losse datums.
// Baskenland: Resolución 9-1-2026 (BOE-A-2026-2625), bijlage II, de losse datums in januari 2027.
const REGIO = [
  ...[['A-8', 119.5, 139.2], ['N-634', 107, 120.7], ['BI-3724', 120.7, 128.1], ['BI-734', 128.1, 136.1]].flatMap(([road, a, b]) => [
    { d: [2027, 1, 2], h: [11, 14], road, km: [[a, b]], a: 'Bilbao', b: 'Cantabria', to: 'Cantabria' },
    { d: [2027, 1, 6], h: [16, 21], road, km: [[b, a]], a: 'Cantabria', b: 'Bilbao', to: 'Bilbao' }])
];
// Catalonië: Resolució ISP/300/2026 (BOE-A-2026-6095), punt 7 (Val d'Aran) en bijlage A, de wekelijkse regels.
// Voor 2027 "naar analogie" doorgetrokken, zoals het besluit zegt. Paasweek en zomer staan er niet in: die datums komen met het nieuwe besluit.
const CAT_HOL = ['01-06', '12-08', '12-25', '12-26'];
function catES(now, until) {
  const out = [], WIN = [['N-145', 0, 10, "La Seu d'Urgell", 'Andorra'], ['C-14', 116, 178, 'Ponts', 'Adrall'], ['N-260', 193, 234, 'Bellver de Cerdanya', 'Adrall']];
  const s = new Date(now - DAY);
  for (let t = Date.UTC(s.getUTCFullYear(), s.getUTCMonth(), s.getUTCDate()); t < until; t += DAY) {
    const x = new Date(t), y = x.getUTCFullYear(), m = x.getUTCMonth() + 1, d = x.getUTCDate(), w = x.getUTCDay(), md = x.toISOString().slice(5, 10), hol = CAT_HOL.includes(md);
    const add = (h, o) => out.push({ ...o, st: madridUTC(y, m, d, h[0]), en: madridUTC(y, m, d, h[1]) });
    const sun = w === 0 || hol, sat = w === 6;
    if (sat) add([10, 14], { road: 'N-II', km: [[630, 682.2]], a: 'Montgat', b: 'Can Bartolí' });
    if (w === 0) add([17, 22], { road: 'N-II', km: [[630, 682.2]], a: 'Montgat', b: 'Can Bartolí' });
    const winter = m <= 3 || m === 12 || m === 11 && d >= 28;
    if (winter && md !== '01-01') for (const [road, a, b, pa, pb] of WIN) {
      if (sat) add([10, 14], { road, km: [[a, b]], a: pa, b: pb });
      if (sun && m !== 11 && !(m === 12 && d < 6)) add([17, 22], { road, km: [[a, b]], a: pa, b: pb });
    }
    // Val d'Aran (N-230 en C-28)
    const fr = m <= 3 && w === 5 || m === 12 && (w === 5 && d >= 4 && d <= 18 || d === 24 || d === 31), ll = m <= 3 && w === 0 || m === 12 && w === 0 || md === '01-06' || md === '12-08';
    for (const [road, a, b, pa, pb] of [['N-230', 116, 187, 'Vilaller', 'Bausen'], ['C-28', 23, 34, 'Vielha', 'Salardú']]) {
      if (fr) add([17, 24], { road, km: [[a, b]], a: pa, b: pb, to: 'Frontera Francia', ...(w === 5 && road === 'N-230' ? { home: true } : {}) });
      if (ll) add([13, 20], { road, km: [[b, a]], a: pb, b: pa, to: 'Lleida' });
    }
  }
  return out;
}
// Altijd (of elke dag) verboden. veh: '7.5' = > 7,5 t, '4x' = 4 of meer assen, '26' = > 26 t; tr = alleen doorgaand verkeer; h = uren.
const VAST = [
  // Navarra: Resolución 6302E/2026 (BOE-A-2026-26791), zolang de tunnels van Belate en Almandoz dicht zijn. WEER OPEN? Deze drie regels weghalen.
  { road: 'N-121-A', km: [5.4, 66], a: 'Pamplona', b: 'Behobia', veh: '4x', tr: true, h: '06:00–22:00' },
  { road: 'NA-1210', km: null, a: 'Puerto de Belate', b: '', veh: '4x', tr: true, h: '06:00–22:00' },
  { road: 'N-121-B', km: null, a: 'Oronoz-Mugairi', b: 'Dantxarinea', veh: '4x', tr: true, h: '06:00–22:00' },
  // Navarra: Resolución 24E/2025 (BOE-A-2026-2147)
  { road: 'N-121-C', km: [1.85, 4], a: 'Tudela', b: 'Tarazona', to: 'Tarazona', veh: '4x', tr: true },
  // DGT: Resolución 14-1-2026 (BOE-A-2026-1255), bijlage VII
  { road: 'N-340', km: [957, 997], a: 'Nules', b: 'Oropesa', veh: '7.5' },
  { road: 'N-340', km: [1012.2, 1058.4], a: 'Torreblanca', b: 'Castellón/Tarragona', veh: '4x' },
  { road: 'N-124', km: [39, 46], a: 'Gimileo', b: 'Briñas', veh: '4x' },
  { road: 'N-232', km: [330.9, 446.7], a: 'Alfaro', b: 'Gimileo', veh: '4x' },
  // Catalonië: punt 8, behalve laden/lossen en standplaats
  { road: 'N-II', km: [709, 773.5], a: 'Fornells', b: 'La Jonquera', veh: '26', tr: true },
  { road: 'N-240', km: [36.5, 87.4], a: 'Montblanc', b: 'Lleida', veh: '26', tr: true },
  { road: 'N-340', km: [1058.4, 1122], a: 'Alcanar', b: "L'Hospitalet de l'Infant", veh: '26', tr: true },
  { road: 'N-340', km: [1176.4, 1209.5], a: 'Altafulla', b: 'Vilafranca del Penedès', veh: '26', tr: true }
];
function banES(cal, now) {
  cal = cal || { roads: [], adr: [], last: 0 };
  const until = now + 14 * DAY, f = p => ({ ...p, st: isoES(p.st), en: isoES(p.en) });
  const reg = REGIO.map(({ d, h, ...o }) => ({ ...o, st: madridUTC(...d, h[0]), en: madridUTC(...d, h[1]) }));
  const cut = l => l.filter(p => p.en > now && p.st < until).sort((a, b) => a.st - b.st || a.en - b.en || (a.road < b.road ? -1 : 1));
  return { list: cut([...cal.roads, ...reg, ...catES(now, until)]).map(f), perm: VAST, adr: cut(cal.adr).map(f), last: isoES(cal.last || NaN) };
}

if (typeof module !== 'undefined') module.exports = { eventsDGT, eventsSCT, eventsEUS, passesEUS, calendarES, banES, catES, mainES, destES, madridUTC };
