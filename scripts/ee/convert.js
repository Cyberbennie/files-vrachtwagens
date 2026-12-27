// Estland: zet de gegevens van Transpordiamet (de Estse wegbeheerder; Smart Road / Tark Tee, DATEX II) om naar dezelfde vorm als de andere landen.
//
// situationsEE(xml)             -> [ruwe meldingen]     DATEX II v2.3 "restrictions": afsluitingen, werk, limieten, ongevallen en obstakels
// srtiEE(json)                  -> [ruwe meldingen]     DATEX II v3.6 "srti": ongevallen, dieren, bomen, blokkades, gladheid, slecht zicht en extreem weer (alleen een punt, zonder weg)
// parkingsEE(xml)               -> [parkings]           DATEX II v2.3 "truckParkingSites": de vrachtwagenparkings van Transpordiamet (zonder live bezetting)
// buildEE(meldingen, plaatsen, now) -> {inc, stats}     wat nu geldt
//
// - Eén gebeurtenis (situation) bestaat uit losse records: weg dicht, werk, snelheid, omleiding. Die voegen we samen tot één melding.
//   Van een omleiding gebruiken we alleen de tekst: de plek die erbij staat is de omleiding zelf, niet het probleem.
// - Wegen met 1 of 2 cijfers zijn hoofdwegen; 5 cijfers is lokaal (hw: false). Alleen werk op een lokale weg tonen we niet.
// - Een limiet staat er als "geldt voor voertuigen vanaf 8 t". Dat tonen we als max. 8 t.
// - Alleen een andere maximumsnelheid, of een verbod voor alleen bromfietsen of landbouwvoertuigen, tonen we niet.
// - Gladheid, slecht zicht en extreem weer komen per weerstation. Stations binnen 25 km met hetzelfde weer voegen we samen, anders staat de lijst in de winter vol.
// - De richting staat er niet bij, dus die tonen we ook niet.

const r4EE = x => Math.round(x * 1e4) / 1e4;
const placeEE = (lat, lon) => lat > 57.45 && lat < 59.85 && lon > 21.6 && lon < 28.3 ? [r4EE(lat), r4EE(lon)] : null;
const distEE = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoEE = s => { const d = typeof s === 'number' ? s : Date.parse(s || ''); return isFinite(d) && Math.abs(d) < 8e15 ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
const numEE = x => String(x).replace('.', ',');
const unxml = s => s.replace(/&#(x?)([\da-f]+);/gi, (m, h, n) => { const c = parseInt(n, h ? 16 : 10); return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// opmerking zonder telefoonnummers (met +372, of 7 à 8 cijfers) en e-mailadressen
const noteEE = s => String(s || '').replace(/\s+/g, ' ').replace(/\S+@\S+/g, '').replace(/(?:(?:tel|telefon|mob|tlf)\.?:? ?)?(?:(?:\+|00)372[ -]?\d(?:[ -]?\d){5,7}|(?<![\d.,-])[5-7]\d{2,3}[ -]?\d{3,4}(?![\d.,-]))/gi, '').replace(/ +([.,])/g, '$1').replace(/,+\./g, '.').trim().slice(0, 600);

const inner = (b, n) => (b.match(new RegExp('<(?:\\w+:)?' + n + '\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?' + n + '>')) || [])[1] || '';
const texts = b => [...b.matchAll(/<(?:\w+:)?value\b[^>]*>([^<]*)</g)].map(q => unxml(q[1])).join(' ');
const KINDS = ['roadOrCarriagewayOrLaneManagementType', 'environmentalObstructionType', 'obstructionType', 'animalPresenceType', 'weatherRelatedRoadConditionType', 'generalNetworkManagementType'];
// soort limiet, eenheid, en de hoogste waarde die een gewone vrachtwagen raakt (hogere limieten laten we weg)
const LIMIT_EE = { grossVehicleWeight: ['Gewichtsbeperking', 't', 60], vehicleHeight: ['Hoogtebeperking', 'm', 4.5], vehicleWidth: ['Breedtebeperking', 'm', 3.5], vehicleLength: ['Lengtebeperking', 'm', 25.25], axleWeight: ['Aslastbeperking', 't', 13] };

function situationsEE(xml) {
  const s = String(xml || ''), out = [];
  if (!/<(?:\w+:)?payloadPublication\b/.test(s)) throw new Error('antwoord is geen DATEX II');
  for (const m of s.matchAll(/<(?:\w+:)?situation\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?situation>/g)) {
    const recs = [];
    for (const q of m[2].matchAll(/<(?:\w+:)?situationRecord\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?situationRecord>/g)) {
      const b = q[2], tag = n => unxml(inner(b, n)).trim(), veh = inner(b, 'forVehiclesWithCharacteristicsOf');
      const limits = [], unknown = [];
      for (const v of veh.matchAll(/<(?:\w+:)?(\w+)>\s*([\d.]+)\s*</g)) { const l = LIMIT_EE[v[1]]; if (!l) unknown.push(v[1]); else if (+v[2] > 0 && +v[2] <= l[2]) limits.push([l[0], l[1], +v[2]]); }
      const line = [...b.matchAll(/<(?:\w+:)?coordinates>([^<]*)</g)].flatMap(c => c[1].trim().split(/\s+/).map(p => p.split(',').map(Number))).map(p => placeEE(p[1], p[0])).filter(Boolean);
      const pt = placeEE(+tag('latitude'), +tag('longitude'));
      const d = [...b.matchAll(/<(?:\w+:)?distanceAlong>\s*([\d.]+)/g)].map(x => +x[1] / 1000);
      recs.push({ type: (q[1].match(/type="(?:\w+:)?(\w+)"/) || [])[1] || '', st: tag('overallStartTime'), en: tag('overallEndTime'), off: tag('validityStatus') === 'suspended',
        kind: KINDS.map(tag).find(Boolean) || '', block: tag('trafficConstrictionType'), limits, unknown,
        veh: [...veh.matchAll(/<(?:\w+:)?vehicleType>\s*(\w+)/g)].map(x => x[1]), load: inner(veh, 'loadType').trim(), hasVeh: /<(?:\w+:)?\w*(?:Weight|Height|Width|Length)>/.test(veh),
        det: texts(inner(b, 'generalPublicComment')), detour: texts(inner(b, 'reroutingItineraryDescription')),
        road: tag('roadNumber').replace(/^0+/, ''), route: texts(inner(b, 'roadName')).trim(), km: d.length ? [Math.min(...d), Math.max(...d)] : null, line: line.length ? line : pt ? [pt] : [] });
    }
    out.push({ id: (m[1].match(/\bid="([^"]+)"/) || [])[1] || '', recs });
  }
  return out;
}

const camel = s => String(s || '').toLowerCase().replace(/_(\w)/g, (m, c) => c.toUpperCase());
function srtiEE(j) {
  const p = j && (j.payload || j);
  if (!p || typeof p !== 'object' || !(Array.isArray(p.situation) || p.publicationTime)) throw new Error('antwoord is geen DATEX II');
  return (p.situation || []).map(s => ({ id: String(s.id || ''), srti: true, recs: (s.situationRecord || []).map(r => {
    const val = x => camel((Array.isArray(x) ? x[0] : x || {})?.value), c = r.locationReference?.pointByCoordinates?.pointCoordinates || {}, t = r.validity?.validityTimeSpecification || {};
    const weather = val(r.weatherRelatedRoadConditionType) || val(r.poorEnvironmentType);
    const pt = placeEE(+c.latitude, +c.longitude), kind = weather || val(r.obstructionType) || val(r.animalPresenceType) || val(r.environmentalObstructionType);
    return { type: weather ? 'Weather' : r.animalPresenceType ? 'AnimalPresenceObstruction' : r.environmentalObstructionType ? 'EnvironmentalObstruction' : 'GeneralObstruction', kind, block: val(r.trafficConstrictionType),
      st: t.overallStartTime || r.situationRecordCreationTime || '', en: t.overallEndTime || '', off: false, limits: [], unknown: [], veh: [], load: '', hasVeh: false, det: '', detour: '', road: '', route: '', km: null, line: pt ? [pt] : [] };
  }) }));
}

// De wachtplaatsen bij de grens met Rusland laten we weg: die grens is sinds 1-12-2026 dicht.
const CLOSED_EE = /koidula|luhamaa|narva/i;
function parkingsEE(xml) {
  const s = String(xml || ''), out = [];
  if (!/<(?:\w+:)?payloadPublication\b/.test(s)) throw new Error('antwoord is geen DATEX II');
  for (const m of s.matchAll(/<(?:\w+:)?parkingRecord\b[^>]*>([\s\S]*?)<\/(?:\w+:)?parkingRecord>/g)) {
    const loc = inner(m[1], 'parkingLocation'), p = placeEE(+inner(loc, 'latitude'), +inner(loc, 'longitude')), name = texts(inner(m[1], 'parkingName')).trim().slice(0, 100);
    const n = +inner(m[1], 'parkingNumberOfSpaces'), road = unxml(texts(inner(m[1], 'roadIdentifier'))).trim();
    if (p && name && !CLOSED_EE.test(name)) out.push({ cc: 'EE', p, name, road: /^[1-9]\d?$/.test(road) ? road : '', pl: n > 0 ? n : null, guarded: false });
  }
  return out;
}

// dichtstbijzijnde plaats; een stad mag wat verder weg liggen dan een dorp
function townEE(towns, p) {
  let best = '', bs = 8000;
  for (const [n, lat, lon, k] of towns) {
    if (Math.abs(lat - p[0]) > 0.12) continue;
    const s = distEE([lat, lon], p) - (k === 'c' ? 4000 : k === 't' ? 2500 : 0);
    if (s < bs) { bs = s; best = n; }
  }
  return best;
}

const CAUSE_EE = { fallenTrees: 'Boom op de weg', flooding: 'Water op de weg', objectOnTheRoad: 'Voorwerpen op de weg', obstructionOnTheRoad: 'Voorwerpen op de weg', animalsOnTheRoad: 'Dieren op de weg', largeAnimalsOnTheRoad: 'Dieren op de weg', slipperyRoad: 'Gladheid', ice: 'Gladheid' };
// extreem weer: gewone regen of kou melden we niet
const weatherEE = k => /slipper|ice|frost|freezing/i.test(k) ? 'Gladheid' : /fog/i.test(k) ? 'Mist' : /visib|whiteOut|smoke|smog|sand|dust/i.test(k) ? 'Slecht zicht' : /snow|blizzard|sleet|winterStorm/i.test(k) ? 'Sneeuw' : /wind|gale|storm(?!s)|tornado/i.test(k) ? 'Harde wind' : /^(?:rain|showers|precipitationInTheArea|temperatureFalling|extreme(?:Cold|Heat))$/.test(k) ? '' : 'Slecht weer';
const BLOCK_EE = { roadBlocked: 'Weg dicht', carriagewayBlocked: 'Rijbaan dicht', lanesBlocked: 'Rijstrook geblokkeerd', roadPartiallyObstructed: 'Soms of deels dicht', carriagewayPartiallyObstructed: 'Soms of deels dicht', lanesPartiallyObstructed: 'Soms of deels dicht' };
// [t, sub, cause, rang]: van één gebeurtenis tonen we het record met de laagste rang. null = zelf geen melding, undefined = onbekend soort
function kindEE(r) {
  // dicht voor alleen gevaarlijke stoffen is geen dichte weg
  if (/hazardous/i.test(r.load)) return ['Afsluiting', 'Verboden voor gevaarlijke stoffen', '', 3];
  if (r.type === 'RoadOrCarriagewayOrLaneManagement') return r.kind === 'roadClosed' ? ['Afsluiting', 'Weg dicht', '', 0] : r.kind === 'laneClosures' ? ['Afsluiting', 'Rijstrook dicht', '', 2] : null;
  if (/^(?:General|Environmental|AnimalPresence)Obstruction$|^WeatherRelatedRoadConditions$/.test(r.type)) return r.kind === 'unprotectedAccidentArea' ? ['Ongeval', '', '', 1] : ['Obstakel op de weg', '', CAUSE_EE[r.kind] || '', 3];
  if (/^(?:Maintenance|Construction)Works$/.test(r.type)) return ['Afsluiting', 'Wegwerkzaamheden', '', 4];
  if (r.type === 'PublicEvent') return ['Afsluiting', 'Evenement', '', 5];
  if (r.type === 'GeneralNetworkManagement') return ['Afsluiting', 'Verkeersregelaar', '', 6];
  return /^(?:SpeedManagement|ReroutingManagement)$/.test(r.type) ? null : undefined;
}
// geldt dit record voor vrachtwagens? (zonder voertuigsoort geldt het voor iedereen)
const forTruck = r => !r.veh.length || r.veh.some(v => !/^(?:agriculturalVehicle|moped)$/.test(v));

function buildEE(list, towns, now) {
  now = now || Date.now();
  const inc = new Map(), ids = new Set(), stats = { items: list.length, skipped: 0, unknown: [] };
  const weather = new Map();
  // eerst de lijst met wegnummers: hetzelfde ongeval uit de srti-lijst valt dan weg als dubbel
  for (const x of [...list].sort((a, b) => !!a.srti - !!b.srti)) {
    // zonder eindtijd laten we een ongeval of obstakel na een dag weg
    const recs = x.recs.filter(r => !r.off && !(Date.parse(isoEE(r.st)) > now + 5 * 60e3) && !(Date.parse(isoEE(r.en)) <= now) && forTruck(r) && !(!r.en && /Obstruction$/.test(r.type) && Date.parse(isoEE(r.st)) < now - 24 * 36e5));
    const w = recs.filter(r => r.type === 'Weather' && r.line.length && weatherEE(r.kind));
    if (w.length) {
      if (x.id && ids.has(x.id)) { stats.skipped++; continue; }
      if (x.id) ids.add(x.id);
      for (const r of w) { const k = weatherEE(r.kind); if (!weather.has(k)) weather.set(k, []); weather.get(k).push(r); }
      continue;
    }
    const kinds = [];
    for (const r of recs) {
      stats.unknown.push(...r.unknown);
      if (r.type === 'Weather') continue;
      let k = kindEE(r);
      if (k === undefined) { stats.unknown.push([r.type, r.kind].filter(Boolean).join(' ')); k = ['Obstakel op de weg', 'Verkeersmelding', '', 7]; }
      if (r.kind === 'other' && !r.hasVeh && !r.load) stats.unknown.push('other zonder maat' + (r.veh.length ? ' (' + r.veh.join() + ')' : ''));
      // "dicht" voor voertuigen vanaf een maat of gewicht is een limiet, geen dichte weg
      if (k && !r.hasVeh && r.line.length) kinds.push({ r, k });
    }
    const lims = recs.filter(r => r.limits.length && r.line.length);
    if ((!kinds.length && !lims.length) || (x.id && ids.has(x.id))) { stats.skipped++; continue; }
    if (x.id) ids.add(x.id);
    kinds.sort((a, b) => a.k[3] - b.k[3]);
    const det = noteEE([...new Set(recs.flatMap(r => [r.det, r.detour]).map(s => s.trim()).filter(Boolean))].join(' '));
    const work = recs.some(r => /Works$/.test(r.type)), event = recs.some(r => r.type === 'PublicEvent');
    const rec = (r, t, sub, cause, extra) => {
      const p = r.line[Math.floor(r.line.length / 2)], main = /^[1-9]\d?$/.test(r.road);
      if (t === 'Afsluiting' && /^(?:Wegwerkzaamheden|Evenement|Verkeersregelaar)$/.test(sub) && r.road && !main) { stats.skipped++; return; }
      const [k1, k2] = r.km ? r.km.map(k => k.toFixed(1)) : ['', ''], far = distEE(r.line[0], r.line[r.line.length - 1]);
      const name = [[townEE(towns, p), k1 && 'km ' + numEE(+k1) + (k2 !== k1 ? '–' + numEE(+k2) : '')].filter(Boolean).join(', '), r.route && `(${r.route})`].filter(Boolean).join(' ');
      const o = { cc: 'EE', road: r.road, name, ...(main ? {} : { hw: false }), t, sub, cause, com: '', lorry: false, st: isoEE(r.st), en: isoEE(r.en), p, line: far > 60 ? r.line : null, both: false, slip: false, ev: [], ...(det ? { det } : {}), ...extra };
      // hetzelfde ongeval of obstakel kan in twee lijsten staan
      if (x.srti && [...inc.values()].some(q => q.t === t && q.cause === cause && distEE(q.p, p) < 500)) { stats.skipped++; return; }
      // van een limiet op dezelfde plek blijft de strengste
      const key = [r.road, k1 || p.map(q => q.toFixed(3)).join(), t, sub, cause, o.lorry && !o.val].join('|'), old = inc.get(key);
      if (!old || (o.val || 0) < (old.val || 0)) inc.set(key, o);
    };
    for (const r of lims) for (const [sub, unit, v] of r.limits) rec(r, 'Afsluiting', sub, work ? 'Wegwerkzaamheden' : '', { lorry: true, val: v, ev: [`max. ${numEE(v)} ${unit}`] });
    if (!kinds.length) continue;
    const { r, k } = kinds[0], ban = k[1] === 'Weg dicht' && r.veh.length > 0 && !r.veh.includes('anyVehicle');
    // werk of evenement naast een limiet is al de aanleiding van die limiet
    if (lims.length && k[3] >= 4) continue;
    rec(r, k[0], ban ? 'Verboden voor vrachtwagens' : k[1], k[2] || (k[1] === 'Weg dicht' || k[1] === 'Rijstrook dicht' ? (work ? 'Wegwerkzaamheden' : event ? 'Evenement' : '') : ''), { lorry: ban || k[1] === 'Verboden voor gevaarlijke stoffen', ev: BLOCK_EE[r.block] ? [BLOCK_EE[r.block]] : [] });
  }
  for (const [cause, recs] of weather) {
    const groups = [];
    for (const r of recs.sort((a, b) => b.line[0][0] - a.line[0][0] || a.line[0][1] - b.line[0][1])) {
      const g = groups.find(g => distEE(g[0].line[0], r.line[0]) < 25000);
      if (g) g.push(r); else groups.push([r]);
    }
    for (const g of groups) {
      const p = g[0].line[0], names = [...new Set(g.map(r => townEE(towns, r.line[0])).filter(Boolean))];
      const st = g.map(r => isoEE(r.st)).filter(Boolean).sort()[0] || '', ends = g.map(r => isoEE(r.en));
      inc.set(['weer', cause, p.join()].join('|'), { cc: 'EE', road: '', name: names.slice(0, 5).join(', ') + (names.length > 5 ? ' …' : ''), hw: false, t: 'Obstakel op de weg', sub: cause, cause: '', com: '', lorry: false, st, en: ends.every(Boolean) ? ends.sort().pop() : '', p, line: null, both: false, slip: false, ev: [] });
    }
  }
  return { inc: [...inc.values()].map(({ val, ...r }) => r), stats };
}

module.exports = { situationsEE, srtiEE, parkingsEE, buildEE, noteEE };
