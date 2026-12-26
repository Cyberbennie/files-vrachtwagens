// Engeland: zet de gegevens van National Highways (snelwegen en grote A-wegen) om naar dezelfde vorm als de andere landen.
// De bron is DATEX II 3.4 als JSON. Werkt in Node en in de browser (geen require nodig).
//
// closuresGB(paginas)          -> records   Road & Lane Closures v2: afsluitingen en dichte rijstroken
// signsGB(paginas)             -> records   Digital VMS: tekst op de matrixborden
// buildGB(closures, signs, geo, now) -> {files, inc, stats}   wat er nu speelt; draait elke ronde opnieuw op de bewaarde records
//
// - Er is geen bron met gemeten files. De files komen van de matrixborden: "M3 J13-J12 / 30MIN DELAY" en "QUEUE / AHEAD".
//   Dat is dus geen compleet beeld. De plek van een afrit (J12) staat in geo.json.
// - Een afsluiting van de signaalgevers ("Signs and Signals") krijgt altijd een eindtijd van 15 minuten na de start en wordt verlengd zolang
//   hij geldt. Die eindtijd tonen we niet. "suspended" is voorbij.
// - Gepland werk staat soms nog op "planned" terwijl het al bezig is. Een korte volledige afsluiting (tot 14 uur) tonen we dan met "Volgens planning".

const r4GB = x => Math.round(x * 1e4) / 1e4;
const distGB = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoGB = t => t ? new Date(t).toISOString().replace(/\.\d+Z$/, 'Z') : '';
// "2026-12-26T15:05:50.50Z"; zonder zone is het UTC
const msGB = s => { s = String(s || ''); const t = Date.parse(/(?:Z|[+-]\d\d:?\d\d)$/.test(s) ? s : s + 'Z'); return isNaN(t) ? 0 : t; };
const listGB = x => x == null ? [] : Array.isArray(x) ? x : [x];
// alle waarden onder een veldnaam, op elke diepte (de nesting verschilt per versie van de bron)
function findGB(o, key, out = []) {
  if (o && typeof o === 'object') for (const k in o) { if (k === key) out.push(o[k]); else findGB(o[k], key, out); }
  return out;
}
const inGB = p => p[0] > 49.8 && p[0] < 55.9 && p[1] > -6.5 && p[1] < 1.9;
const lenGB = l => l.slice(1).reduce((s, q, i) => s + distGB(l[i], q), 0);

function posGB(s) {
  const n = String(s || '').trim().split(/\s+/).map(Number), out = [];
  for (let i = 0; i + 1 < n.length; i += 2) { const p = [n[i], n[i + 1]]; if (inGB(p)) out.push(p); }
  return out;
}
// stukken die op elkaar aansluiten (binnen 30 m) worden één lijn; ze staan in willekeurige volgorde
function joinGB(lines) {
  const left = lines.map(l => l.slice()), out = [];
  while (left.length) {
    let l = left.shift();
    for (let i = 0; i < left.length; i++) {
      if (distGB(l[l.length - 1], left[i][0]) < 30) l = l.concat(left[i]); else if (distGB(left[i][left[i].length - 1], l[0]) < 30) l = left[i].concat(l); else continue;
      left.splice(i, 1); i = -1;
    }
    out.push(l);
  }
  return out.sort((a, b) => lenGB(b) - lenGB(a));
}
// minder punten, hooguit 15 m naast de echte lijn
function thinGB(l) {
  if (l.length < 3) return l;
  const a = l[0], b = l[l.length - 1], k = Math.cos(a[0] * Math.PI / 180) * 111320, dx = (b[1] - a[1]) * k, dy = (b[0] - a[0]) * 110540, q = dx * dx + dy * dy;
  let far = 15, at = 0;
  for (let i = 1; i < l.length - 1; i++) {
    const x = (l[i][1] - a[1]) * k, y = (l[i][0] - a[0]) * 110540, t = q ? Math.max(0, Math.min(1, (x * dx + y * dy) / q)) : 0, d = Math.hypot(x - t * dx, y - t * dy);
    if (d > far) { far = d; at = i; }
  }
  return at ? thinGB(l.slice(0, at + 1)).slice(0, -1).concat(thinGB(l.slice(at))) : [a, b];
}

// "M5 southbound between J10 and J11" -> "J10 – J11 (southbound)"
function placeGB(s, road) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (road && s.startsWith(road + ' ')) s = s.slice(road.length + 1);
  const m = s.match(/\b(?:(?:north|south|east|west)bound|(?:anti-?|counter-?)?clockwise|both directions)\b/i);
  if (m) s = (s.slice(0, m.index) + s.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  s = s.replace(/^between (.+?) and (.+)$/i, '$1 – $2').replace(/^(?:within|at|near) /i, '');
  return [s, m && `(${m[0].toLowerCase()})`].filter(Boolean).join(' ');
}
const roadGB = s => (String(s || '').toUpperCase().replace(/\s+/g, '').match(/^[AM]\d{1,4}(?:\(M\)|M\b)?/) || [''])[0].replace(/(\d)M$/, '$1(M)');

// ---------- afsluitingen ----------
// rijstroken die geen gewone rijstrook zijn: vluchtstrook, strookjes langs de kant, parkeerhaven
const DRIVE_GB = u => !/^(?:lh|rh|hs|lb|layby|hardShoulder)/i.test(u);

function closuresGB(pages) {
  const out = [];
  for (const recs of findGB(pages, 'situationRecord')) for (const w of listGB(recs)) {
    // een record zit in een veld met de naam van zijn soort
    const r = w && (w.validity ? w : Object.values(w).find(v => v && v.validity));
    if (!r) continue;
    const v = r.validity, t = v.validityTimeSpecification || {}, type = String((r.roadOrCarriagewayOrLaneManagementType || {}).value || '');
    const sign = !/roadworks/i.test((r.source || {}).sourceIdentification || ''), loc = r.locationReference || {};
    const parts = listGB((loc.locLocationGroupByList || {}).locationContainedInGroup || loc);
    const com = [...new Set(findGB(r.generalPublicComment, 'comment').filter(c => typeof c === 'string' && c.trim() && c.trim() !== type).map(c => c.replace(/\s+/g, ' ').trim()))].join('. ').slice(0, 400);
    const by = new Map();
    for (const x of parts) {
      const l = posGB(findGB(x, 'posList')[0]);
      if (l.length < 2) continue;
      const lanes = findGB(x, 'lane').flatMap(listGB).map(q => [String((q.laneUsage || {}).extendedValueG || (q.laneUsage || {}).value || ''), String(findGB(q, 'lanesStatus')[0] || '').toLowerCase()]);
      const open = findGB(x, 'numberOfOperationalLanes').filter(n => typeof n === 'number'), free = open.length ? Math.max(...open) : null;
      const shut = lanes.filter(([u, s]) => s === 'closed' && DRIVE_GB(u)).length, whole = /^(?:carriagewayClosures|roadClosed)$/.test(type);
      const k = whole && !free || sign && shut && free === 0 ? 'road' : shut ? 'lane' : '';
      if (!k) continue;                                          // vluchtstrook, smalle rijstroken, alles weer open
      const desc = String(findGB(x, 'locationDescription')[0] || ''), road = roadGB(findGB(x, 'roadName')[0]) || roadGB(desc);
      const slip = /\b(?:exit|entry|slip)\b/i.test(desc), both = findGB(x, 'directionRelativeOnLinearSection')[0] === 'both', dir = String(findGB(x, 'directionOnLinearSection')[0] || '');
      const id = [k, road, slip, both, dir].join('|');
      if (!by.has(id)) by.set(id, { k, road, slip, both, n: 0, best: 0, desc, ls: [] });
      const g = by.get(id), d = lenGB(l);
      g.ls.push(l); g.n++;
      if (d > g.best) { g.best = d; g.desc = desc; }
    }
    for (const g of by.values()) {
      if (g.k === 'lane' && g.n > 60) continue;                  // rijdend werk over een hele snelweg: onbekend waar het is
      const line = thinGB(joinGB(g.ls)[0]).map(p => p.map(r4GB));
      out.push({ k: g.k, sign, status: String(v.validityStatus || ''), st: msGB(t.overallStartTime), en: msGB(t.overallEndTime), upd: msGB(r.situationRecordVersionTime), road: g.road, name: placeGB(g.desc, g.road), slip: g.slip, both: g.both,
        cause: /accident/i.test((r.cause || {}).causeType || '') ? 'Ongeval' : sign ? '' : 'Wegwerkzaamheden', com, line });
    }
  }
  return out;
}

// ---------- matrixborden ----------
function signsGB(pages) {
  const out = [], seen = new Set();
  for (const units of findGB(pages, 'vmsControllerStatus')) for (const u of listGB(units)) for (const s of listGB(u.vmsStatus)) {
    // op een bord staan soms codes van een plaatje: [hca1]
    const text = listGB(findGB(s, 'vmsMessage')[0]).flatMap(m => stringsGB(m)).map(x => x.replace(/\[\w+\]/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean).join(' / ').toUpperCase();
    const p = [+findGB(s, 'latitude')[0], +findGB(s, 'longitude')[0]], id = String(findGB(s, 'externalIdentifier')[0] || findGB(u, 'idG').pop() || '');
    if (!text || !inGB(p) || seen.has(id + text)) continue;
    seen.add(id + text);
    const desc = String(findGB(s, 'locationDescription')[0] || ''), road = roadGB(findGB(s, 'roadName')[0]) || roadGB(desc);
    out.push({ id, text, t: Math.max(0, ...findGB(s, 'timeLastSet').map(msGB)), p: p.map(r4GB), road, name: placeGB(desc, road), dir: String(findGB(s, 'direction')[0] || '') });
  }
  return out;
}
// de tekstregels, in volgorde; "textLine" zit in zichzelf genest: {textLine: {textLine: "QUEUE"}, lineIndex: 0}
function stringsGB(o) {
  return findGB(o, 'textLine').flatMap(x => listGB(x)).flatMap(x => typeof x === 'string' ? [x] : x && typeof x === 'object' ? (typeof x.value === 'string' ? [x.value] : stringsGB(x)) : []);
}

// aankondigingen voor later of alleen 's nachts: "M5 J1 29 DEC", "CLOSED 9PM-6AM"
const LATER_GB = /\b(?:JAN|FEB|MAR|APR|MAY|JUNE?|JULY?|AUG|SEPT?|OCT|NOV|DEC)[A-Z]*\b|\b(?:MON|TUE|TUES|WED|WEDNES|THU|THURS|FRI|SAT|SATUR|SUN)(?:DAY)?S?\b|\d ?[AP]M\b|\b\d{1,2}[:.]?\d\d ?- ?\d|\b(?:FROM|UNTIL|TONIGHT|OVERNIGHT|NIGHTS?|WEEKENDS?|TOMORROW|EVENING|EXPECT)\b/;
const JAM_GB = /\b(?:DELAYS?|CONGESTION|QUEUES?|QUEUING|SLOW TRAFFIC)\b/;

// "M3 J13-J12 / 30MIN DELAY" -> {road, from, to, min}; twee berichten op één bord: niet te zeggen wat waarbij hoort
function stretchGB(text) {
  if (LATER_GB.test(text) || /\bCLOSED\b/.test(text) || !JAM_GB.test(text)) return null;
  const s = text.replace(/ \/ /g, ' '), re = /\b([AM]\d+(?:\(M\)|M\b)?).*?\bJ(\d+[A-Z]?) ?(?:-|TO) ?J?(\d+[A-Z]?)\b/, m = s.match(re);
  if (!m || m[2] === m[3] || (s.match(/\bJ\d+[A-Z]? ?(?:-|TO) ?J?\d/g) || []).length > 1) return null;
  const min = s.match(/(\d+) ?MINS? DELAY/) || s.match(/DELAYS? (?:OF )?(\d+) ?MIN/);
  return { road: roadGB(m[1]), from: m[2], to: m[3], min: min ? Math.min(240, +min[1]) : 0 };
}
// wat het bord zegt over de weg vlak erna
const AHEAD_GB = [[/\b(?:COLLISION|ACCIDENT)\b/, ['Ongeval', '']], [/\b(?:QUEUES?|QUEUING|CONGESTION|SLOW TRAFFIC)\b/, ['File', '']], [/\b(?:BROKEN DOWN|STRANDED|STOPPED) VEHICLE\b|\bVEHICLE BROKEN DOWN\b/, ['Gestrand voertuig', 'Voertuig met pech']],
  [/\b(?:DEBRIS|OBSTRUCTION|OBJECTS?)\b/, ['Obstakel op de weg', 'Voorwerpen op de weg']], [/\bANIMALS?\b/, ['Obstakel op de weg', 'Dieren op de weg']], [/\bPEDESTRIANS?\b|\bPEOPLE\b/, ['Obstakel op de weg', 'Personen op de weg']],
  [/\bINCIDENT\b|\bSPILLAGE\b/, ['Obstakel op de weg', 'Verkeersmelding']]];
function aheadGB(text) {
  if (LATER_GB.test(text)) return null;
  const s = text.replace(/ \/ /g, ' ');
  if (/\bSTRONG WINDS?\b|\bHIGH WINDS?\b/.test(s)) return ['Obstakel op de weg', 'Harde wind'];
  // noemt het bord een weg of een afrit, dan gaat het niet over de plek van het bord
  if (/\b[AM]\d|\bJ\d|\bAFTER J/.test(s)) return null;
  return (AHEAD_GB.find(([r]) => r.test(s)) || [])[1] || null;
}
// een rij borden waarschuwt voor hetzelfde: alleen het laatste bord ervoor telt (of het nieuwste, als de rijrichting onbekend is)
function lastGB(list) {
  const axis = { north: [0, 1], south: [0, -1], east: [1, 1], west: [1, -1] };
  return list.filter((a, i) => !list.some((b, j) => {
    if (i === j || !a.s.road || a.s.road !== b.s.road || a.s.dir !== b.s.dir || a.w.join() !== b.w.join()) return false;
    if (distGB(a.s.p, b.s.p) > 4000) return false;
    const x = axis[(a.s.dir.match(/^(?:north|south|east|west)/i) || [''])[0].toLowerCase()], d = x ? (b.s.p[x[0]] - a.s.p[x[0]]) * x[1] : b.s.t - a.s.t;
    return d > 0 || d === 0 && j < i;
  }));
}

// ---------- wat speelt er nu ----------
const H_GB = 3600e3;
function buildGB(closures, signs, geo, now) {
  const files = [], inc = [], seen = new Set(), stats = { closures: closures.length, signs: signs.length, skipped: 0, noPlace: [] };
  // bevestigde afsluitingen eerst: dezelfde staat soms ook nog als gepland in de lijst
  for (const c of closures.slice().sort((a, b) => (b.status === 'active') - (a.status === 'active'))) {
    const active = c.status === 'active', due = c.status === 'planned' && c.k === 'road' && c.st && c.en && c.en - c.st <= 14 * H_GB;
    const over = c.sign ? !c.upd && !c.en || Math.max(c.en, c.upd) < now - 6 * H_GB : c.en && c.en <= now || c.upd && c.upd < now - 28 * 24 * H_GB;
    const p = c.line[Math.floor(c.line.length / 2)], key = [c.k, c.road, c.name, c.slip].join('|');
    if (!active && !due || c.st > now || over || seen.has(key)) { stats.skipped++; continue; }
    seen.add(key);
    const road = c.k === 'road', plan = !active;
    inc.push({ cc: 'GB', road: c.road, name: c.name, t: 'Afsluiting', sub: !road ? 'Rijstrook dicht' : c.slip ? 'Op- of afrit dicht' : 'Weg dicht', cause: c.cause, com: '', lorry: false, st: isoGB(c.st), en: c.sign ? '' : isoGB(c.en), p, line: c.line, both: c.both, slip: c.slip,
      ...(plan ? { ev: ['Volgens planning'] } : {}), ...(c.com ? { det: c.com } : {}) });
  }
  const jams = new Map(), near = [];
  for (const s of signs) {
    const age = now - s.t, j = stretchGB(s.text);
    if (j) {
      if (age > 6 * H_GB) { stats.skipped++; continue; }
      const k = [j.road, j.from, j.to].join('|'), o = jams.get(k);
      if (!o || s.t > o.t) jams.set(k, { ...j, t: s.t, st: Math.min(s.t, o ? o.st : s.t) }); else o.st = Math.min(o.st, s.t);
      continue;
    }
    const w = aheadGB(s.text);
    if (w && age <= 3 * H_GB) near.push({ s, w }); else stats.skipped++;
  }
  for (const j of jams.values()) {
    const g = geo[j.road] || {}, p = g[j.from] || g[j.to];
    if (!p) { stats.noPlace.push(`${j.road} J${j.from}-J${j.to}`); continue; }
    files.push({ cc: 'GB', road: j.road, name: `J${j.from} – J${j.to}`, delay: j.min * 60, len: 0, cs: null, ty: 'File', trend: '', st: isoGB(j.st), ...(j.min ? { dt: String(j.min) } : { nd: true }), segs: [{ h: j.min >= 15, p: [p, p] }] });
  }
  for (const { s, w: [t, sub] } of lastGB(near)) {
    if (t === 'File') files.push({ cc: 'GB', road: s.road, name: s.name, delay: 0, len: 0, cs: null, ty: 'File', trend: '', st: isoGB(s.t), nd: true, segs: [{ h: false, p: [s.p, s.p] }] });
    else inc.push({ cc: 'GB', road: s.road, name: s.name, t, sub, cause: '', com: '', lorry: false, st: isoGB(s.t), en: '', p: s.p, line: null, both: false, slip: false, det: s.text });
  }
  return { files: files.sort((a, b) => b.delay - a.delay), inc, stats };
}

if (typeof module !== 'undefined') module.exports = { closuresGB, signsGB, buildGB, stretchGB, aheadGB, placeGB };
