// Letland: zet de open gegevens van Latvijas Valsts ceļi (LVC, de Letse wegbeheerder; portaal transportdata.gov.lv) om naar dezelfde vorm als de andere landen.
//
// situationsLV(xml)                   -> [ruwe meldingen]     DATEX II v3: ongevallen, obstakels, afsluitingen en werk
// restrictionsLV(geojson)             -> {list, unknown}      hoogte, gewicht, breedte, lengte en aslast
// buildLV(meldingen, km, plaatsen, now) -> {inc, stats}       wat nu geldt, met wegnummer, kilometer en plaats
//
// - De bron noemt bij meldingen geen wegnummer. Dat zoeken we op met de kilometerpaaltjes (km.json, zie maak-km.js).
//   Ligt een melding verder dan 250 meter van elke staatsweg (bijvoorbeeld in Riga), dan staat er alleen een plaatsnaam.
// - In de lijst met werk staan lengte en breedte soms omgewisseld; dat draaien we terug (in Letland is de breedte altijd groter dan de lengte).
// - De richting staat er niet bij, dus die tonen we ook niet.
// - A en P zijn de hoofdwegen en regionale wegen; V is lokaal (hw: false). Werk tonen we alleen op A en P.
// - Files geeft LVC niet live: de tellers worden maar eens per uur ververst.

const r4LV = x => Math.round(x * 1e4) / 1e4;
const inLV = p => p[0] > 55.6 && p[0] < 58.15 && p[1] > 20.8 && p[1] < 28.3;
const placeLV = (a, b) => { const p = a < b ? [r4LV(b), r4LV(a)] : [r4LV(a), r4LV(b)]; return inLV(p) ? p : null; };
const xy = (p, o) => [(p[1] - o[1]) * Math.cos(o[0] * Math.PI / 180) * 111320, (p[0] - o[0]) * 110540];
const distLV = (a, b) => Math.hypot(...xy(a, b));
const isoLV = s => { const d = Date.parse(s || ''); return isFinite(d) ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
const numLV = x => String(x).replace('.', ',');
const unxml = s => s.replace(/&#(x?)([\da-f]+);/gi, (m, h, n) => { const c = parseInt(n, h ? 16 : 10); return c > 31 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
// opmerking zonder telefoonnummers en e-mailadressen
const noteLV = s => String(s || '').replace(/\s+/g, ' ').replace(/(?:(?:mob|tel|tālr|t)[\p{L}]*\.?:? ?)?(?:\+|00)?(?:371[ -]?)?\b(?!20\d\d-\d\d-\d\d)[267]\d(?:[ -]?\d){6}\b/giu, '').replace(/\S+@\S+/g, '').trim().slice(0, 600);

function situationsLV(xml) {
  const s = String(xml || ''), out = [];
  if (!/<(?:\w+:)?payload\b/.test(s)) throw new Error('antwoord is geen DATEX II');
  for (const m of s.matchAll(/<(?:\w+:)?situationRecord\b([^>]*)>([\s\S]*?)<\/(?:\w+:)?situationRecord>/g)) {
    const b = m[2], tag = n => (b.match(new RegExp('<(?:\\w+:)?' + n + '(?: [^>]*)?>([^<]*)</')) || [])[1] || '';
    const comment = (b.match(/<(?:\w+:)?generalPublicComment\b[\s\S]*?<\/(?:\w+:)?generalPublicComment>/) || [''])[0];
    const line = [...b.matchAll(/<(?:\w+:)?latitude>\s*([-\d.]+)\s*<\/(?:\w+:)?latitude>\s*<(?:\w+:)?longitude>\s*([-\d.]+)/g)].map(q => placeLV(+q[1], +q[2])).filter(Boolean);
    out.push({ id: (m[1].match(/\bid="([^"]+)"/) || [])[1] || '', type: (m[1].match(/type="(?:\w+:)?(\w+)"/) || [])[1] || '', st: tag('overallStartTime'), en: tag('overallEndTime'), off: tag('validityStatus') === 'suspended',
      kind: ['roadOrCarriagewayOrLaneManagementType', 'environmentalObstructionType', 'obstructionType', 'animalPresenceType', 'vehicleObstructionType', 'nonWeatherRelatedRoadConditionType', 'weatherRelatedRoadConditionType', 'infrastructureDamageType'].map(tag).find(Boolean) || '',
      block: tag('trafficConstrictionType'), det: noteLV([...comment.matchAll(/<(?:\w+:)?value\b[^>]*>([^<]*)</g)].map(q => unxml(q[1])).join(' ')), line });
  }
  return out;
}

const LIMIT_LV = [[/axle|axis/i, 'Aslastbeperking', 't', 13], [/weight|mass/i, 'Gewichtsbeperking', 't', 60], [/height/i, 'Hoogtebeperking', 'm', 4.5], [/width/i, 'Breedtebeperking', 'm', 3.5], [/length/i, 'Lengtebeperking', 'm', 25.25]];
function restrictionsLV(j) {
  if (!j || !Array.isArray(j.features)) throw new Error('antwoord is geen GeoJSON');
  const list = [], unknown = [];
  for (const f of j.features) {
    const q = f.properties || {}, g = f.geometry || {};
    const c = g.type === 'Point' ? [g.coordinates] : g.type === 'LineString' ? g.coordinates : g.type === 'MultiLineString' ? g.coordinates.flat() : [];
    const line = c.map(p => placeLV(p[1], p[0])).filter(Boolean), limits = [];
    for (const [k, val] of Object.entries(q)) {
      if (!/restriction/i.test(k) || !(+val > 0)) continue;
      const l = LIMIT_LV.find(x => x[0].test(k)), v = l && l[2] === 't' && +val > 500 ? +val / 1000 : +val;
      if (l && v <= l[3]) limits.push([l[1], l[2], v]); else if (!l) unknown.push(k);
    }
    if (!Object.entries(q).some(([k, v]) => /restriction/i.test(k) && +v > 0)) unknown.push(String(q.restrictionClass || 'beperking zonder waarde'));
    // "A3_I" is de weg zelf, "A9RA5C1623_I" een op- of afrit van de A9
    const s = String(q.street || '').match(/^([APV]\d+)(R?)/), km = q.start == null || q.start === '' ? NaN : +q.start;
    if (limits.length && line.length) list.push({ id: String(q.id || ''), type: 'limit', limits, st: q.startDate || '', en: q.endDate || '', det: noteLV(q.notes), line, ...(s ? { road: s[1], slip: !!s[2], ...(isFinite(km) && !s[2] ? { km } : {}) } : {}) });
  }
  return { list, unknown };
}

// weg en kilometer bij een punt: het dichtstbijzijnde stuk tussen twee paaltjes van dezelfde weg; bij een kruising gaat A voor P en P voor V
function roadLV(km, p) {
  let best = null;
  for (const road in km) {
    const l = km[road], extra = road[0] === 'A' ? 0 : road[0] === 'P' ? 40 : 80;
    for (let i = 0; i < l.length; i++) {
      const a = l[i], b = l[i + 1];
      if (Math.abs(a[1] - p[0]) > 0.03 || Math.abs(a[2] - p[1]) > 0.055) continue;
      const A = xy([a[1], a[2]], p);
      let d = Math.hypot(...A), at = a[0];
      if (b) {
        const B = xy([b[1], b[2]], p), dx = B[0] - A[0], dy = B[1] - A[1], n = Math.hypot(dx, dy);
        // paaltjes die niet op elkaar aansluiten (de weg is onderbroken) verbinden we niet
        if (n > 0 && b[0] - a[0] <= 1.6 && n < (b[0] - a[0]) * 1300 + 300) {
          const t = Math.max(0, Math.min(1, -(A[0] * dx + A[1] * dy) / (n * n))), e = Math.hypot(A[0] + t * dx, A[1] + t * dy);
          if (e < d) { d = e; at = a[0] + t * (b[0] - a[0]); }
        }
      }
      if (d <= 250 && (!best || d + extra < best.s)) best = { road, km: at, s: d + extra };
    }
  }
  return best;
}
// meerdere punten: de weg waar de meeste punten op liggen, met het kilometerstuk
function stretchLV(km, line) {
  const pick = line.length <= 5 ? line : [0, 1, 2, 3, 4].map(i => line[Math.round(i * (line.length - 1) / 4)]), by = {};
  for (const p of pick) { const r = roadLV(km, p); if (r) (by[r.road] = by[r.road] || []).push(r.km); }
  const road = Object.keys(by).sort((a, b) => by[b].length - by[a].length || a.localeCompare(b))[0];
  return road ? { road, a: Math.min(...by[road]), b: Math.max(...by[road]) } : null;
}
// dichtstbijzijnde plaats; een stad mag wat verder weg liggen dan een dorp
function townLV(towns, p) {
  let best = '', bs = 8000;
  for (const [n, lat, lon, k] of towns) {
    if (Math.abs(lat - p[0]) > 0.12) continue;
    const s = distLV([lat, lon], p) - (k === 'c' ? 4000 : k === 't' ? 2500 : 0);
    if (s < bs) { bs = s; best = n; }
  }
  return best;
}
const ROUTE_LV = { A1: 'Rīga–Ainaži', A2: 'Rīga–Sigulda–Veclaicene', A3: 'Inčukalns–Valmiera–Valka', A4: 'Baltezers–Saulkalne', A5: 'Salaspils–Babīte', A6: 'Rīga–Daugavpils–Pāternieki', A7: 'Rīga–Bauska–Grenctāle', A8: 'Rīga–Jelgava–Meitene', A9: 'Rīga–Liepāja', A10: 'Rīga–Ventspils', A11: 'Liepāja–Rucava', A12: 'Jēkabpils–Rēzekne–Terehova', A13: 'Grebņeva–Rēzekne–Daugavpils–Medumi' };

const LANE_LV = { roadClosed: 'Weg dicht', roadClosure: 'Weg dicht', carriagewayClosures: 'Rijbaan dicht', laneClosures: 'Rijstrook dicht' };
const CAUSE_LV = { fallenTrees: 'Boom op de weg', flooding: 'Water op de weg', flashFloods: 'Water op de weg', seriousFire: 'Brand op of bij de weg', grassFire: 'Brand op of bij de weg', forestFire: 'Brand op of bij de weg', vehicleOnFire: 'Voertuigbrand', peopleOnRoadway: 'Personen op de weg', childrenOnRoadway: 'Personen op de weg', cyclistsOnRoadway: 'Personen op de weg', looseChippings: 'Los grind of zand op de weg', looseSandOnRoad: 'Los grind of zand op de weg', oilOnRoad: 'Oliespoor', petrolOnRoad: 'Oliespoor', dieselOnRoad: 'Oliespoor', shedLoad: 'Verloren lading', objectOnTheRoad: 'Voorwerpen op de weg', obstructionOnTheRoad: 'Voorwerpen op de weg', roadSurfaceInPoorCondition: 'Schade aan wegdek' };
const OBST_LV = { AnimalPresenceObstruction: 'Dieren op de weg', InfrastructureDamageObstruction: 'Schade aan wegdek', EnvironmentalObstruction: '', GeneralObstruction: '', NonWeatherRelatedRoadConditions: '', WeatherRelatedRoadConditions: '', PoorEnvironmentConditions: '', RoadConditions: '' };
// "geblokkeerd" telt als dicht: daar komt een vrachtwagen niet langs
const BLOCK_LV = { roadBlocked: 'Weg dicht', carriagewayBlocked: 'Rijbaan dicht', lanesBlocked: 'Rijstrook geblokkeerd', roadPartiallyObstructed: 'Soms of deels dicht', carriagewayPartiallyObstructed: 'Soms of deels dicht', lanesPartiallyObstructed: 'Soms of deels dicht' };

function kindLV(x) {
  if (x.type === 'Accident') return ['Ongeval', '', ''];
  if (x.type === 'VehicleObstruction') return ['Gestrand voertuig', '', CAUSE_LV[x.kind] || ''];
  if (/^(?:Construction|Maintenance)Works$/.test(x.type)) return ['Afsluiting', 'Wegwerkzaamheden', ''];
  if (x.type === 'RoadOrCarriagewayOrLaneManagement') return LANE_LV[x.kind] ? ['Afsluiting', LANE_LV[x.kind], ''] : null;
  if (x.type in OBST_LV) return ['Obstakel op de weg', '', CAUSE_LV[x.kind] || (/ice|snow|frost|slippery/i.test(x.kind) ? 'Gladheid' : OBST_LV[x.type])];
  return null;
}

function buildLV(list, km, towns, now) {
  now = now || Date.now();
  const inc = new Map(), ids = new Set(), stats = { items: list.length, skipped: 0, noRoad: 0, unknown: [] };
  for (const x of list) {
    if (x.off || !x.line.length || Date.parse(x.st) > now + 5 * 60e3 || Date.parse(x.en) <= now || (x.id && ids.has(x.id))) { stats.skipped++; continue; }
    if (x.id) ids.add(x.id);
    const work = /Works$/.test(x.type), p = x.line[Math.floor(x.line.length / 2)], far = distLV(x.line[0], x.line[x.line.length - 1]);
    const s = x.road ? { road: x.road, a: x.km, b: x.km } : stretchLV(km, x.line);
    if (work && !(s && /^[AP]/.test(s.road))) { stats.skipped++; continue; }
    if (!s) stats.noRoad++;
    const road = s ? s.road : '', k1 = s && s.a != null ? s.a.toFixed(1) : '', k2 = s && s.b != null ? s.b.toFixed(1) : '';
    const name = [[townLV(towns, p), k1 && 'km ' + numLV(+k1) + (k2 !== k1 ? '–' + numLV(+k2) : '')].filter(Boolean).join(', '), ROUTE_LV[road] && `(${ROUTE_LV[road]})`].filter(Boolean).join(' ');
    const rec = (t, sub, cause, extra) => {
      const r = { cc: 'LV', road, name, ...(/^[AP]/.test(road) ? {} : { hw: false }), t, sub, cause, com: '', lorry: false, st: isoLV(x.st), en: isoLV(x.en), p, line: far > 60 ? x.line : null, both: false, slip: !!x.slip, ev: [], ...(x.det ? { det: x.det } : {}), ...extra };
      // dezelfde melding kan in twee lijsten staan; van een beperking blijft de strengste
      const key = [road, k1 || p.map(q => q.toFixed(2)).join(), t, sub, r.slip].join('|'), old = inc.get(key);
      if (!old || (r.val || 0) < (old.val || 0)) inc.set(key, r);
    };
    if (x.type === 'limit') { for (const [sub, unit, v] of x.limits) rec('Afsluiting', sub, '', { lorry: true, val: v, ev: [`max. ${numLV(v)} ${unit}`] }); continue; }
    let k = kindLV(x);
    if (!k) { stats.unknown.push([x.type, x.kind].filter(Boolean).join(' ')); k = ['Obstakel op de weg', 'Verkeersmelding', '']; }
    rec(k[0], k[1], k[2], { ev: k[1] in { 'Weg dicht': 1, 'Rijbaan dicht': 1, 'Rijstrook dicht': 1 } || !BLOCK_LV[x.block] ? [] : [BLOCK_LV[x.block]] });
  }
  return { inc: [...inc.values()].map(({ val, ...r }) => r), stats };
}

module.exports = { situationsLV, restrictionsLV, buildLV, roadLV, noteLV };
