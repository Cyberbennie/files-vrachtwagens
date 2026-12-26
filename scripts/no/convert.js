// Noorwegen: zet de gegevens van Statens vegvesen (de Noorse wegbeheerder) om naar dezelfde vorm als de andere landen.
// Werkt in Node en in de browser (geen require nodig).
//
// situationsNO(features, now)       -> {files, inc, stats}   meldingen (WFS-laag SituationSimple_v2)
// travelNO(features, wegen, now)    -> files                 gemeten reistijd per traject (WFS-laag TravelTimeSimple_v2, vooral rond de grote steden)
// mergeNO(gemeld, gemeten)          -> files                 een gemelde file valt weg als hij op een gemeten file ligt
// parkingsNO(objecten)              -> parkings              døgnhvileplasser (rustplaatsen voor vrachtwagens) uit het wegenregister NVDB
//
// - Een melding (SITUATION_ID) bestaat uit een of meer regels, elk met eigen codes: bv. wegwerk + weg dicht + omleiding. Wij maken er zo min mogelijk regels van.
// - ACTIVE zegt alleen iets bij meldingen met werktijden (NUM_PERIODS > 0); zonder werktijden staat hij altijd op 0 en gelden begin en eind.
// - Soort en hinder komen uit de codes (DATEX II). Alleen de maten van een beperking staan enkel in de Noorse tekst.
// - De Noorse tekst zelf tonen we onvertaald: dat vragen de voorwaarden van Statens vegvesen. Daarom hier ook geen vertaalknop.

const r4NO = x => Math.round(x * 1e4) / 1e4;
const distNO = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoNO = t => t == null || !isFinite(t) ? '' : new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
const msNO = s => { const t = Date.parse(s || ''); return isNaN(t) ? null : t; };
const inNO = p => p && p[0] > 57.5 && p[0] < 71.5 && p[1] > 4 && p[1] < 31.6;

// GeoJSON (lon, lat) -> lijst van lijnen [[lat, lon], ...], uitgedund tot een punt per 60 meter (de bron geeft er soms duizenden)
function linesNO(g) {
  if (!g) return [];
  const raw = g.type === 'Point' ? [[g.coordinates]] : g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
  return raw.map(l => {
    const out = [];
    l.forEach((c, i) => {
      const p = [r4NO(c[1]), r4NO(c[0])], o = out[out.length - 1];
      if (inNO(p) && (!o || distNO(o, p) > 60 || (i === l.length - 1 && (o[0] !== p[0] || o[1] !== p[1])))) out.push(p);
    });
    return out;
  }).filter(l => l.length);
}
const lenNO = l => l.slice(1).reduce((s, q, i) => s + distNO(l[i], q), 0);

// 'R13' -> 'Rv. 13', 'F17' -> 'Fv. 17', 'K8450' -> 'Kv. 8450'; ontbreekt het nummer, dan staat het vaak wel voorin de plaats
function roadNO(p) {
  const m = String(p.ROAD_NUMBER || '').match(/^([ERFK])\s?(\d+)/) || String(p.LOCATION_DESCRIPTION || '').match(/^([ERFK])v?\.?\s?(\d+)/);
  return m ? ({ E: 'E', R: 'Rv. ', F: 'Fv. ', K: 'Kv. ' })[m[1]] + m[2] : '';
}
// E- en riksveger en de doorgaande fylkesveger (nummer onder 1000); de rest is lokaal
const mainNO = r => /^(E|Rv)/.test(r) || (/^Fv/.test(r) && +r.slice(4) < 1000);

// "Rv. 13 Låtefoss i Ullensvang, Vestland - rv. 13 Flateholmen i Ullensvang, Vestland, i retning mot Odda" -> "Låtefoss – Flateholmen (Ullensvang) → Odda"
function placeNO(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  if (!s || /^No suppl/i.test(s)) return '';
  let to = '';
  s = s.replace(/,? i retning mot (.+)$/i, (m, x) => { to = x; return ''; });
  const one = x => {
    x = x.split(';')[0].replace(/^[ERFK]v?\.?\s?\d+\s*/i, '').replace(/\((?:av|på)kjøringsveg\)|\(ferge\)|\(ferje\)|\(sted\)|\(kryss\)|\(rundkjøring\)|\[\d+\w?\]/gi, ' ').replace(/^\s*Ferjestrekningen\s+/i, '').replace(/\s+/g, ' ').trim();
    const m = x.match(/^(.*) i ([^,]+)(?:, [^,]+)?$/);
    return m ? [m[1].trim(), m[2].trim()] : [x.replace(/, [^,]+$/, ''), ''];
  };
  const parts = s.split(/ - (?=[ERFK]v?\.?\s?\d)/i).map(one);
  const names = [...new Set(parts.map(x => x[0]).filter(Boolean))], towns = [...new Set(parts.map(x => x[1]).filter(Boolean))];
  const town = towns.length && !names.some(n => towns.every(t => n.includes(t))) ? ` (${towns.join(' / ')})` : '';
  return (names.join(' – ') + town + (to ? ' → ' + to : '')).replace(/\s+/g, ' ').trim();
}

// Beperkingen: "Veg stengt, gjelder for totalvekt større enn 3,5 tonn." Alleen wat een vrachtwagen raakt:
// breedte onder 3 m, hoogte tot 4,5 m, lengte tot 25,25 m, gewicht tot 60 t.
const LIMIT_NO = [[/totalvekt|vekt/i, 'Gewichtsbeperking', 't', 60], [/aks(?:el|ling)/i, 'Aslastbeperking', 't', 13], [/høyde/i, 'Hoogtebeperking', 'm', 4.5], [/bredde/i, 'Breedtebeperking', 'm', 3], [/lengde/i, 'Lengtebeperking', 'm', 25.25]];
function limitsNO(text) {
  const out = [];
  let cond = false;
  for (const m of text.matchAll(/gjelder for ([^|.]*?) (?:større|høyere|lengre|bredere|tyngre) enn (\d+(?:,\d+)?) ?(tonn|t|m)\b/gi)) {
    cond = true;
    const l = LIMIT_NO.find(([re]) => re.test(m[1])), v = parseFloat(m[2].replace(',', '.'));
    if (l && v > 0 && v <= l[3]) out.push([l[1], 'max. ' + m[2] + ' ' + l[2]]);
  }
  if (!out.some(x => x[0] === 'Aslastbeperking') && /aksellastrestriksjon/i.test(text)) out.push(['Aslastbeperking', '']);
  if (/(?:stengt|forbudt)[^|.]{0,25} for (?:tunge kjøretøy|lastebil|vogntog|tungtrafikk)|gjelder for (?:tunge kjøretøy|lastebil|vogntog)/i.test(text)) { cond = true; out.push(['Verboden voor vrachtwagens', '']); }
  return { cond, list: out };
}

const EV_NO = {
  temporaryTrafficLights: 'Tijdelijk verkeerslicht', trafficBeingManuallyDirected: 'Verkeersregelaar', intermittentShortTermClosures: 'Af en toe kort dicht', contraflow: 'Verkeer over de andere rijbaan',
  singleAlternateLineTraffic: 'Om en om rijden', laneClosures: 'Rijstrook dicht', followDiversionSigns: 'Verkeer wordt omgeleid', convoyService: 'Kolonnerijden', overnightClosures: "Alleen 's nachts",
  hardShoulderRunningInOperation: 'Vluchtstrook', noOvertaking: 'Inhaalverbod'
};
const CLOSED_NO = /^(roadClosed|carriagewayClosures|bridgeClosed|tunnelClosed|closedPermanentlyForTheWinter|overnightClosures)$/;
const QUEUE_NO = { stationaryTraffic: 'Stilstaand verkeer', queuingTraffic: 'File', slowTraffic: 'Langzaam rijdend verkeer', heavyTraffic: 'Druk verkeer' };
// soort van de melding (SECONDARY_TYPES, anders SITUATION_TYPE) -> soort en toelichting; de eerste die past geldt
const INC_NO = [[/accident|collision/i, ['Ongeval', '']], [/brokenDownHeavyLorry/i, ['Gestrand voertuig', 'Vrachtwagen met pech']], [/brokenDown|VehicleObstruction/, ['Gestrand voertuig', '']],
  [/wrongCarriageway|vehicleOnWrong/i, ['Obstakel op de weg', 'Spookrijder']], [/vehicleOnFire/i, ['Obstakel op de weg', 'Voertuigbrand']], [/vehicleRecovery|RoadsideAssistance/i, ['Obstakel op de weg', 'Bergingswerkzaamheden']], [/shedLoad/i, ['Obstakel op de weg', 'Verloren lading']], [/animal/i, ['Obstakel op de weg', 'Dieren op de weg']],
  [/people|cyclists|children/i, ['Obstakel op de weg', 'Personen op de weg']], [/spillage|oil/i, ['Obstakel op de weg', 'Oliespoor']], [/fallenTree/i, ['Obstakel op de weg', 'Boom op de weg']], [/flood|flashFlood/i, ['Obstakel op de weg', 'Water op de weg']],
  [/landslip|rockfall|avalanche|mudSlide|subsidence/i, ['Obstakel op de weg', 'Aardverschuiving']], [/fire/i, ['Obstakel op de weg', 'Brand op of bij de weg']], [/wind|gale|storm|hurricane/i, ['Obstakel op de weg', 'Harde wind']],
  [/snowAndIceDebris/i, ['Obstakel op de weg', 'Voorwerpen op de weg']], [/slippery|\bice|blackIce|icy|WeatherRelatedRoad/, ['Obstakel op de weg', 'Gladheid']], [/snow|blizzard/i, ['Obstakel op de weg', 'Sneeuw']], [/fog|visibility/i, ['Obstakel op de weg', 'Mist']],
  [/damaged|InfrastructureDamage/i, ['Obstakel op de weg', 'Schade aan wegdek']], [/trafficLight/i, ['Obstakel op de weg', 'Verkeerslicht kapot']], [/police/i, ['Obstakel op de weg', 'Politie-inzet']], [/object|obstruction|debris/i, ['Obstakel op de weg', 'Voorwerpen op de weg']]];
const WORK_NO = /MaintenanceWorks|ConstructionWorks/;

function situationsNO(list, now) {
  const sits = new Map(), files = [], inc = [], stats = { items: list.length, situations: 0, skipped: 0, unknown: [] };
  for (const f of list) {
    const p = f.properties || {}, st = msNO(p.START_TIME), en = msNO(p.END_TIME);
    if ((st && st > now + 5 * 60e3) || (en && en <= now) || (p.NUM_PERIODS > 0 && !+p.ACTIVE)) { stats.skipped++; continue; }
    if (!sits.has(p.SITUATION_ID)) sits.set(p.SITUATION_ID, []);
    sits.get(p.SITUATION_ID).push({ p, g: f.geometry });
  }
  for (const recs of sits.values()) {
    stats.situations++;
    const main = recs.find(r => +r.p.IS_MAIN_RECORD) || recs[0], p = main.p, text = String(p.DESCRIPTION || '').trim();
    const codes = new Set(recs.flatMap(r => String(r.p.SECONDARY_TYPES || '').split(',')).filter(Boolean)), has = c => codes.has(c);
    const lines = linesNO(main.g), line = lines.slice().sort((a, b) => lenNO(b) - lenNO(a))[0];
    if (!line) { stats.skipped++; continue; }
    const road = roadNO(p), hw = mainNO(road), name = placeNO(p.LOCATION_DESCRIPTION), st = msNO(p.START_TIME), en = msNO(p.END_TIME);
    const code = String(p.SECONDARY_TYPES || p.SITUATION_TYPE || ''), work = WORK_NO.test(p.SITUATION_TYPE);
    const special = ['convoyService', 'snowChainsMandatory'].some(has);
    const kind = work || special ? null : (INC_NO.find(([re]) => re.test(code)) || INC_NO.find(([re]) => re.test(p.SITUATION_TYPE || '')) || [])[1];
    const base = { cc: 'NO', road, name, ...(hw ? {} : { hw: false }) };
    const cause = work ? 'Wegwerkzaamheden' : kind ? kind[1] || (kind[0] === 'Ongeval' ? 'Ongeval' : 'Voertuig met pech') : '';
    const ev = [...codes].filter(c => c !== 'laneClosures').map(c => EV_NO[c]).filter(Boolean), v = text.match(/Fartsgrense (\d+) km/i);
    if (v) ev.push('max. ' + v[1] + ' km/h');
    const det = text.split('|').map(s => s.replace(/\s+/g, ' ').trim()).filter(Boolean).join(' ').slice(0, 400);
    // op- of afrit: bij een traject alleen als allebei de uiteinden er een zijn
    const slip = String(p.LOCATION_DESCRIPTION || '').split(/ - (?=[ERFK]v?\.?\s?\d)/i).every(x => /\((?:av|på)kjøringsveg\)/i.test(x));
    const rec = (t, sub, extra) => inc.push({ ...base, t, sub, cause: '', com: '', lorry: false, st: isoNO(st), en: isoNO(en), p: line[Math.floor(line.length / 2)], line: line.length > 1 ? line : null,
      both: /begge retninger/i.test(text), slip, ...(det ? { det } : {}), ...extra });

    // veerponten horen in Noorwegen bij het wegennet: alleen melden als de pont niet vaart
    if (p.SITUATION_TYPE === 'TransitInformation') { if (/ferje\S* - innstilt/i.test(text)) rec('Afsluiting', 'Veerpont vaart niet', {}); else stats.skipped++; continue; }

    const queue = Object.keys(QUEUE_NO).find(has);
    if (queue) files.push({ ...base, delay: 0, est: true, nd: true, len: Math.round(lenNO(line)), cs: null, ty: QUEUE_NO[queue], trend: '', st: isoNO(st), segs: [{ h: /^(stationary|queuing)/.test(queue), p: line.length > 1 ? line : [line[0], line[0]] }] });

    const lim = limitsNO(text);
    for (const [sub, max] of lim.list) rec('Afsluiting', sub, { lorry: true, cause, ev: max ? [max] : [] });
    // "gjelder for ..." bij een afsluiting: alleen dicht voor voertuigen boven die maat
    const closed = !lim.cond && [...codes].find(c => CLOSED_NO.test(c));
    if (closed) {
      const winter = closed === 'closedPermanentlyForTheWinter';
      rec('Afsluiting', winter ? 'Winterafsluiting' : slip ? 'Op- of afrit dicht' : 'Weg dicht', { cause: winter ? '' : cause, ev: ev.filter(e => /omgeleid|nachts/.test(e)) });
    }
    if (kind && kind[0] === 'Ongeval') { rec('Ongeval', '', { ev: has('laneClosures') ? ['Rijstrook dicht', ...ev] : ev }); continue; }
    if (closed || queue) continue;
    if (kind) { if (!lim.list.length) rec(kind[0], kind[1], { ev: has('laneClosures') ? ['Rijstrook dicht', ...ev] : ev }); continue; }
    if (lim.cond) { if (!lim.list.length) stats.skipped++; continue; }
    if (has('laneClosures')) { if (hw) rec('Afsluiting', 'Rijstrook dicht', { cause, ev }); else stats.skipped++; continue; }
    if (has('convoyService')) { rec('Afsluiting', 'Kolonnerijden', { ev: ev.filter(e => e !== 'Kolonnerijden') }); continue; }
    if (has('snowChainsMandatory') || /kjetting\S* (?:er )?påbud|påbud om kjetting/i.test(text)) { rec('Afsluiting', 'Sneeuwkettingen verplicht', { ev }); continue; }
    // werk: alleen op de doorgaande wegen, en alleen als je er iets van merkt (verkeerslicht, regelaar, kort dicht, andere rijbaan)
    if (work) { if (hw && ev.some(e => !/^max\./.test(e))) rec('Afsluiting', 'Wegwerkzaamheden', { ev }); else stats.skipped++; continue; }
    if (p.SITUATION_TYPE === 'PublicEvent') { rec('Obstakel op de weg', 'Evenement', { ev }); continue; }
    if (/Management/.test(p.SITUATION_TYPE || '')) { if (hw && ev.length) rec('Obstakel op de weg', 'Verkeersmelding', { ev }); else stats.skipped++; continue; }
    stats.unknown.push(p.SITUATION_TYPE + ' ' + code);
    rec('Obstakel op de weg', 'Verkeersmelding', { ev });
  }
  return { files, inc, stats };
}

// Een traject telt als file als het nu minstens 1,5x zo lang duurt als normaal en 60 seconden extra kost (zelfde grens als bij Zweden)
function travelNO(list, roads, now) {
  const c = [];
  for (const f of list) {
    const p = f.properties || {}, t = +p.ACTUAL_TIME, free = +p.EXPECTED_TIME, l = linesNO(f.geometry).flat(), m = msNO(p.VALID_AT_TIME);
    if (+p.MISSING_DATA || !(t > 0) || !(free > 0) || l.length < 2 || !m || now - m > 20 * 60e3 || t < 1.5 * free || t - free < 60) continue;
    const len = Math.round(lenNO(l)), cs = Math.round(len / t * 3.6), ns = Math.round(len / free * 3.6);
    if (len < 300 || cs < 1 || ns > 130) continue;
    c.push({ cc: 'NO', road: roads[p.REFERENCE_ID] || '', name: String(p.LOCATION_DESCRIPTION || '').replace(/\s+/g, ' ').replace(/(^| - )(?:E|Rv|Fv)\.?\s?\d+ /g, '$1').replace(/ - /g, ' – ').trim(), delay: Math.round(t - free), len, cs, ns, st: '', segs: [{ h: cs < ns * 0.4, p: l }] });
  }
  return c;
}
function mergeNO(reported, measured) {
  const near = (p, l) => l.some(q => distNO(p, q) < 300);
  return measured.concat(reported.filter(f => !measured.some(m => near(f.segs[0].p[0], m.segs[0].p)))).sort((a, b) => b.delay - a.delay);
}

// [lat, lon, naam, weg, plaatsen voor vrachtwagens, doorlopend bewaakt]
function parkingsNO(list) {
  const out = [];
  for (const o of list) {
    const e = {};
    for (const x of o.egenskaper || []) e[x.navn] = x.verdi;
    if ((o.metadata || {}).sluttdato) continue;
    // NVDB geeft lat lon (in die volgorde); van een vlak nemen we het midden
    const pts = [...String((o.geometri || {}).wkt || '').matchAll(/(-?\d+\.\d+) (-?\d+\.\d+)/g)].map(m => [+m[1], +m[2]]);
    if (!pts.length) continue;
    const mid = i => (Math.min(...pts.map(q => q[i])) + Math.max(...pts.map(q => q[i]))) / 2, p = [mid(0), mid(1)];
    if (!inNO(p)) continue;
    const v = (((o.lokasjon || {}).vegsystemreferanser || [])[0] || {}).vegsystem || {}, road = ({ E: 'E', R: 'Rv. ', F: 'Fv. ', K: 'Kv. ' })[v.vegkategori];
    const n = String(e['Navn'] || '').replace(/^(?:E\d+(?:\/(?:E|Rv\. ?)\d+)?|Rv\. ?\d+)\s+/i, '').replace(/\s+/g, ' ').trim();
    out.push([Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5, n, road ? road + v.nummer : '', +e['Antall oppstillingsplasser vogntog'] || null, /^Kontinuerlig/.test(e['Vaktordning'] || '') ? 1 : 0]);
  }
  return out.sort((a, b) => b[0] - a[0]);
}

if (typeof module !== 'undefined') module.exports = { situationsNO, travelNO, mergeNO, parkingsNO, placeNO, limitsNO };
