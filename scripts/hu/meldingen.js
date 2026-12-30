// Hongarije: zet de meldingen van Útinform (Magyar Közút; dataset "Útinform datex", DATEX II v2.3) om naar dezelfde vorm als de andere landen.
//
// situationsHU(xml)                -> {at, list}            de ruwe meldingen en de tijd waarop de bron ze maakte
// buildHU(list, plaatsen, now)     -> {files, inc, stats}   wat nu geldt
//
// - Eén gebeurtenis (situation) bestaat uit losse records: werk, rijstrook dicht, bord, snelheid. Die voegen we samen tot één melding.
// - M-wegen zijn snelwegen en autowegen, 1 t/m 3 cijfers zijn hoofdwegen; 4 en 5 cijfers is lokaal (hw: false).
//   Van lokale wegen tonen we alleen wat een vrachtwagen echt raakt: weg of rijbaan dicht, ongeval, obstakel en gewichtslimiet.
// - De coördinaten zijn het echte begin en eind (nagerekend met de kilometers, 30-12-2026). De weg zelf staat er niet bij, dus een lijn tekenen we
//   alleen bij korte stukken (tot 3 km); anders loopt hij naast de weg.
// - Bij één rijrichting staan de kilometers in de rijrichting: "km 23,0 → 19,0" is richting de laagste kilometer (aligned = oplopend).
// - Ongevallen en pech krijgen van de bron standaard een eindtijd precies een dag later. Die tonen we niet, want hij zegt niets.
// - Files (AbnormalTraffic) stonden er op 30-12-2026 niet in. Komen ze wel, dan gaan ze naar het tabblad Files.

const r4HU = x => Math.round(x * 1e4) / 1e4;
const placeHU = (lat, lon) => lat > 45.7 && lat < 48.65 && lon > 16.05 && lon < 22.95 ? [r4HU(lat), r4HU(lon)] : null;
const distHU = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoOf = s => { const d = Date.parse(s || ''); return isFinite(d) ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
const numHU = x => String(x).replace('.', ',');
const unxml = s => s.replace(/&#(x?)([\da-f]+);/gi, (m, h, n) => { const c = parseInt(n, h ? 16 : 10); return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// opmerking zonder telefoonnummers (+36 of 06 ervoor) en e-mailadressen
const noteHU = s => String(s || '').replace(/\s+/g, ' ').replace(/\S+@\S+/g, '').replace(/(?:tel(?:efon)?\.?:? ?)?(?:\+36|(?<![\d.,-])06)[ /-]?\d{1,2}[ /-]?\d{3}[ /-]?\d{3,4}(?!\d)/gi, '').trim().slice(0, 600);

const inner = (b, n) => (b.match(new RegExp('<(?:\\w+:)?' + n + '\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?' + n + '>')) || [])[1] || '';
const texts = b => [...b.matchAll(/<(?:\w+:)?value\b[^>]*>([^<]*)</g)].map(q => unxml(q[1])).join(' ');
const KINDS = ['abnormalTrafficType', 'accidentType', 'roadOrCarriagewayOrLaneManagementType', 'generalNetworkManagementType', 'vehicleObstructionType', 'environmentalObstructionType', 'obstructionType', 'animalPresenceType',
  'nonWeatherRelatedRoadConditionType', 'weatherRelatedRoadConditionType', 'poorEnvironmentType', 'authorityOperationType', 'publicEventType'];
// soort limiet, eenheid, en de hoogste waarde die een gewone vrachtwagen raakt (hogere limieten laten we weg)
const LIMIT = { grossVehicleWeight: ['Gewichtsbeperking', 't', 60], vehicleHeight: ['Hoogtebeperking', 'm', 4.5], vehicleWidth: ['Breedtebeperking', 'm', 3.5], vehicleLength: ['Lengtebeperking', 'm', 25.25], axleWeight: ['Aslastbeperking', 't', 13] };

function situationsHU(xml) {
  const s = String(xml || ''), list = [];
  if (!/<(?:\w+:)?payloadPublication\b/.test(s)) throw new Error(/messageContainer|d2LogicalModel/.test(s) ? 'antwoord zonder gegevens' : 'antwoord is geen DATEX II');
  for (const m of s.matchAll(/<(?:\w+:)?situation\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?situation>/g)) {
    const recs = [];
    for (const q of m[2].matchAll(/<(?:\w+:)?situationRecord\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?situationRecord>/g)) {
      const b = q[2], tag = n => unxml(inner(b, n)).trim(), limits = [];
      for (const v of inner(b, 'forVehiclesWithCharacteristicsOf').matchAll(/<(?:\w+:)?(\w+)>\s*([\d.]+)\s*</g)) { const l = LIMIT[v[1]]; if (l && +v[2] > 0 && +v[2] <= l[2]) limits.push([l[0], l[1], +v[2]]); }
      // fromPoint/toPoint bij een stuk weg, distanceAlongLinearElement bij een punt
      const ends = ['fromPoint', 'toPoint', 'distanceAlongLinearElement'].map(n => inner(b, n)).filter(Boolean).map(e => ({ p: placeHU(+inner(e, 'latitude'), +inner(e, 'longitude')), km: inner(e, 'referentIdentifier').trim() === '' ? NaN : +inner(e, 'referentIdentifier') + +inner(e, 'distanceAlong') / 1000 }));
      recs.push({ type: (q[1].match(/type="(?:\w+:)?(\w+)"/) || [])[1] || '', st: tag('overallStartTime'), en: tag('overallEndTime'), off: tag('validityStatus') === 'suspended', kind: KINDS.map(tag).find(Boolean) || '', limits,
        speed: +tag('temporarySpeedLimit') || 0, lane: tag('lane'), open: tag('numberOfOperationalLanes'), block: tag('trafficConstrictionType'), queue: +tag('queueLength') || 0, delay: +tag('delayTimeValue') || 0, det: texts(inner(b, 'generalPublicComment')),
        road: tag('roadNumber'), dir: tag('directionRelativeOnLinearSection') || tag('directionRelativeAtPoint'), line: ends.map(e => e.p).filter(Boolean), km: ends.map(e => e.km).filter(isFinite) });
    }
    list.push({ id: (m[1].match(/\bid="([^"]+)"/) || [])[1] || '', recs });
  }
  return { at: isoOf(inner(s, 'publicationTime')), list };
}

// dichtstbijzijnde plaats; een stad mag wat verder weg liggen dan een dorp
function townHU(towns, p) {
  let best = '', bs = 8000;
  for (const [n, lat, lon, k] of towns) {
    if (Math.abs(lat - p[0]) > 0.12) continue;
    const s = distHU([lat, lon], p) - (k === 'c' ? 4000 : k === 't' ? 2500 : 0);
    if (s < bs) { bs = s; best = n; }
  }
  return best;
}

const CAUSE = { fallenTrees: 'Boom op de weg', flooding: 'Water op de weg', flashFloods: 'Water op de weg', mudSlide: 'Aardverschuiving', landslips: 'Aardverschuiving', objectOnTheRoad: 'Voorwerpen op de weg', obstructionOnTheRoad: 'Voorwerpen op de weg',
  animalsOnTheRoad: 'Dieren op de weg', largeAnimalsOnTheRoad: 'Dieren op de weg', slipperyRoad: 'Gladheid', mudOnRoad: 'Modder op de weg', oilOnRoad: 'Oliespoor', roadSurfaceInPoorCondition: 'Schade aan wegdek' };
const weather = k => /slipper|ice|frost|freezing/i.test(k) ? 'Gladheid' : /fog/i.test(k) ? 'Mist' : /visib|smoke|smog|sand|dust/i.test(k) ? 'Slecht zicht' : /snow|blizzard|sleet|winterStorm/i.test(k) ? 'Sneeuw' : /wind|gale|storm(?!s)|tornado/i.test(k) ? 'Harde wind' : 'Slecht weer';
// [t, sub, cause, rang, ook op lokale wegen]: van één gebeurtenis tonen we het record met de laagste rang. null = zelf geen melding, undefined = onbekend soort
function kindHU(r) {
  const obst = (c, local) => ['Obstakel op de weg', c ? '' : 'Verkeersmelding', c, 5, local];
  if (r.type === 'Accident') return ['Ongeval', '', '', 0, true];
  if (r.type === 'RoadOrCarriagewayOrLaneManagement') return { roadClosed: ['Afsluiting', 'Weg dicht', '', 1, true], carriagewayClosures: ['Afsluiting', 'Rijbaan dicht', '', 2, true],
    laneClosures: ['Afsluiting', r.lane === 'hardShoulder' ? 'Vluchtstrook dicht' : 'Rijstrook dicht', '', r.lane === 'hardShoulder' ? 6.5 : 4], contraflow: ['Afsluiting', 'Verkeer over de andere rijbaan', '', 7], narrowLanes: ['Afsluiting', 'Smalle rijstroken', '', 7] }[r.kind] || null;
  if (r.type === 'VehicleObstruction') return /broken|abandoned|damaged/i.test(r.kind) ? ['Gestrand voertuig', '', '', 3, true] : obst('', false);
  if (/^(?:General|Environmental|AnimalPresence)Obstruction$/.test(r.type)) return obst(CAUSE[r.kind] || '', r.kind !== 'other');
  if (r.type === 'NonWeatherRelatedRoadConditions') return obst(CAUSE[r.kind] || '', false);
  if (/^(?:WeatherRelatedRoadConditions|PoorEnvironmentConditions)$/.test(r.type)) return obst(weather(r.kind), false);
  if (r.type === 'AuthorityOperation') return obst(r.kind === 'accidentInvestigationWork' ? 'Ongeval wordt onderzocht' : '', false);
  if (/^(?:Maintenance|Construction)Works$/.test(r.type)) return ['Afsluiting', 'Wegwerkzaamheden', '', 6];
  if (r.type === 'PublicEvent') return ['Afsluiting', 'Evenement', '', 6];
  if (r.type === 'GeneralNetworkManagement') return r.kind === 'trafficBeingManuallyDirected' ? ['Afsluiting', 'Verkeersregelaar', '', 8] : null;
  return /^(?:SpeedManagement|ReroutingManagement|AbnormalTraffic)$/.test(r.type) ? null : undefined;
}
// extra regels die een chauffeur wil weten
const EXTRA = { contraflow: 'Verkeer over de andere rijbaan', narrowLanes: 'Smalle rijstroken', trafficBeingManuallyDirected: 'Verkeersregelaar', temporaryTrafficLights: 'Tijdelijk verkeerslicht' };
const QUEUE = { stationaryTraffic: 'Stilstaand verkeer', queuingTraffic: 'File', stopAndGo: 'File', slowTraffic: 'Langzaam rijdend verkeer' };

function buildHU(list, towns, now) {
  now = now || Date.now();
  const inc = new Map(), files = [], ids = new Set(), stats = { items: list.length, skipped: 0, unknown: [] };
  for (const x of list) {
    // een ongeval of pechgeval van meer dan een dag oud laten we weg (in de bron stonden "kapotte voertuigen" van maanden terug)
    const recs = x.recs.filter(r => !r.off && r.line.length && !(Date.parse(r.st) > now + 5 * 60e3) && !(Date.parse(r.en) <= now) && !(/^(?:Accident|VehicleObstruction)$/.test(r.type) && r.kind !== 'other' && Date.parse(r.st) < now - 24 * 36e5));
    if (!recs.length || (x.id && ids.has(x.id))) { stats.skipped++; continue; }
    if (x.id) ids.add(x.id);
    const work = recs.some(r => /Works$/.test(r.type)), event = recs.some(r => r.type === 'PublicEvent'), why = work ? 'Wegwerkzaamheden' : event ? 'Evenement' : '';
    const det = noteHU([...new Set(recs.map(r => r.det.trim()).filter(Boolean))].join(' ')), speed = Math.min(...recs.map(r => r.speed).filter(Boolean));
    const base = r => {
      const km = r.km.map(k => numHU(k.toFixed(1))), one = r.dir === 'opposite' || r.dir === 'aligned';
      if (r.dir === 'opposite') km.reverse();
      return { cc: 'HU', road: r.road, name: [townHU(towns, r.line[0]), km.length && 'km ' + (km.length > 1 && km[0] !== km[1] ? km.join(one ? ' → ' : '–') : km[0])].filter(Boolean).join(', '), ...(/^(?:M\d+|\d{1,3})$/.test(r.road) ? {} : { hw: false }) };
    };
    const span = r => r.line.length > 1 ? distHU(r.line[0], r.line[1]) : 0;
    const kinds = [];
    let shown = false;
    for (const r of recs) {
      if (r.type === 'AbnormalTraffic' && QUEUE[r.kind]) {
        const len = Math.round(r.queue || (r.km.length > 1 ? Math.abs(r.km[1] - r.km[0]) * 1000 : 0)), p = r.line[0], short = span(r) > 60 && span(r) <= 3000;
        files.push({ ...base(r), delay: Math.round(r.delay), est: true, ...(r.delay ? {} : { nd: true }), len, cs: null, ty: QUEUE[r.kind], trend: '', st: isoOf(r.st), ...(recs.some(q => q.type === 'Accident') ? { cause: 'Ongeval' } : why ? { cause: why } : {}), segs: [{ h: r.kind !== 'slowTraffic', p: short ? r.line : [p, p] }] });
        shown = true;
      }
      const k = kindHU(r);
      if (k === undefined) stats.unknown.push([r.type, r.kind].filter(Boolean).join(' '));
      // "dicht" voor voertuigen vanaf een gewicht is een limiet, geen dichte weg
      if (!r.limits.length) kinds.push({ r, k: k === undefined ? ['Obstakel op de weg', 'Verkeersmelding', '', 9, true] : k });
    }
    const add = (r, t, sub, cause, extra) => {
      const o = { ...base(r), t, sub, cause, com: '', lorry: false, st: isoOf(r.st), en: /^(?:Ongeval|Gestrand voertuig)$/.test(t) ? '' : isoOf(r.en), p: r.line[0], line: span(r) > 60 && span(r) <= 3000 ? r.line : null, both: r.dir === 'both', slip: false, ev: [], ...(det ? { det } : {}), ...extra };
      const key = [r.road, o.name, t, sub, cause].join('|'), old = inc.get(key);
      // van een limiet op dezelfde plek blijft de strengste
      if (!old || (o.val || 0) < (old.val || 0)) inc.set(key, o);
      shown = true;
    };
    const lims = recs.filter(r => r.limits.length);
    for (const r of lims) for (const [sub, unit, v] of r.limits) add(r, 'Afsluiting', sub, why, { lorry: true, val: v, ev: [`max. ${numHU(v)} ${unit}`] });
    const best = kinds.filter(q => q.k).sort((a, b) => a.k[3] - b.k[3])[0];
    // werk, evenement of borden naast een limiet is al de aanleiding van die limiet
    if (best && !(lims.length && best.k[3] >= 6)) {
      const { r, k } = best, main = /^(?:M\d+|\d{1,3})$/.test(r.road), n = +r.open;
      if (main || k[4]) add(r, k[0], k[1], k[2] || (k[0] === 'Afsluiting' && k[1] !== why ? why : ''), { ev: [
        ...(k[1] === 'Rijstrook dicht' && r.road[0] === 'M' && n > 0 && n < 4 ? [`Nog ${n} rijstro${n > 1 ? 'ken' : 'ok'} open`] : []),
        ...new Set(recs.map(q => q.kind === 'laneClosures' && q.lane === 'hardShoulder' ? 'Vluchtstrook dicht' : EXTRA[q.kind]).filter(e => e && e !== k[1] && k[1] !== 'Weg dicht')),
        ...(isFinite(speed) && k[1] !== 'Weg dicht' ? [`max. ${speed} km/h`] : [])] });
    }
    if (!shown) stats.skipped++;
  }
  return { files, inc: [...inc.values()].map(({ val, ...r }) => r), stats };
}

module.exports = { situationsHU, buildHU, noteHU };
