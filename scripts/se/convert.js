// Zweden: zet de gegevens van Trafikverket (de Zweedse wegbeheerder) om naar dezelfde vorm als de andere landen. Dekt het nationale wegennet.
// Werkt in Node en in de browser (geen require nodig).
//
// situationsSE(situations, now) -> {files, inc, stats}   meldingen (objecttype Situation 1.6)
// routesSE(routes, now)         -> files                 gemeten reistijd per traject (objecttype TravelTimeRoute 1.5, vooral rond de grote steden)
// mergeSE(gemeld, gemeten)      -> files                 een gemelde file valt weg als hij op een gemeten file ligt
//
// - Een situatie bestaat uit een of meer "deviations" (bv. een ongeval en de rijstrook die daardoor dicht is).
// - Soort en beperking staan als Zweedse tekst (MessageType, MessageCode, TrafficRestrictionType) en als code (MessageCodeValue). We zoeken in allebei.
// - Gemelde files hebben geen vertraging: nd. Gemeten trajecten hebben die wel: nu minstens 1,5x zo lang als normaal en 60 seconden extra.
// - Er is geen algemeen rijverbod in Zweden; de regels die wel gelden staan als vaste tekst in site/i18n.js (se).

const r4SE = x => Math.round(x * 1e4) / 1e4;
const distSE = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoSE = t => t == null || !isFinite(t) ? '' : new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
const listSE = x => x == null ? [] : Array.isArray(x) ? x : [x];
const msSE = s => { const t = Date.parse(s || ''); return isNaN(t) ? null : t; };

// "POINT (18.06 59.33)" of "LINESTRING Z (18.06 59.33 12, ...)" (hoogte wordt overgeslagen) -> [[lat, lon], ...], zonder dubbele punten
function wktSE(s) {
  const out = [];
  for (const m of String(s || '').matchAll(/(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g)) {
    const p = [r4SE(+m[2]), r4SE(+m[1])], o = out[out.length - 1];
    if (!o || o[0] !== p[0] || o[1] !== p[1]) out.push(p);
  }
  return out;
}
const inSE = p => p && p[0] > 55 && p[0] < 69.5 && p[1] > 10 && p[1] < 24.5;

// Werktijden: is de melding nu actief? Zonder rooster altijd. De uren zijn Zweedse tijd en kunnen over middernacht lopen.
function activeSE(d, now) {
  const l = listSE(d.Schedule);
  if (!l.length) return true;
  const hm = new Date(now).toLocaleTimeString('sv-SE', { timeZone: 'Europe/Stockholm', hour: '2-digit', minute: '2-digit' });
  return l.some(s => {
    const a = msSE(s.StartOfPeriod), b = msSE(s.EndOfPeriod);
    if ((a && a > now) || (b && b < now)) return false;
    const t = listSE(s.RecurringTimePeriodOfDay).filter(x => x.Start && x.End).map(x => [x.Start.slice(0, 5), x.End.slice(0, 5)]);
    return !t.length || t.some(([st, en]) => st <= en ? hm >= st && hm <= en : hm >= st || hm <= en);
  });
}

// "E4 från Trafikplats Häggvik till Trafikplats Kista i riktning mot Stockholm" -> "Tpl Häggvik – Tpl Kista (→ Stockholm)"
function placeSE(s) {
  s = String(s || '').replace(/\s+/g, ' ').trim();
  const raw = s;
  s = s.replace(/^(?:Europaväg|Riksväg|Länsväg|Väg|E)\s?\d+(?:\.\d+)?,?\s*/i, '').replace(/\btrafikplats\s+/gi, 'Tpl ').replace(/,?\s*i (?:båda|bägge) riktningar(?:na)?\.?/i, '').replace(/\.$/, '').trim();
  let to = '';
  const d = s.match(/,?\s*(?:i )?riktning (?:mot )?(.+)$/i) || s.match(/\s+mot (.+)$/i);
  if (d) { to = d[1]; s = s.slice(0, d.index); }
  const m = s.match(/(?:^|\s)(?:mellan (.+?) och (.+)|från (.+?) till (.+))$/i);
  if (m) s = (m[1] || m[3]) + ' – ' + (m[2] || m[4]);
  s = s.replace(/^(?:vid|i höjd med|i|på)\s+/i, '');
  return [s, to && `(→ ${to})`].filter(Boolean).join(' ') || raw;
}
const roadSE = d => {
  const m = String(d.RoadNumber || '').match(/^(E)?\D*?(\d+)/i);
  return m ? (m[1] ? 'E' : 'Väg ') + m[2] : '';
};

// eerste regel die past; waarde = Nederlandse sleutel die op de site vertaald wordt. (?<!..) in plaats van \b: \b werkt niet bij å, ä en ö
const QUEUE_SE = /(?<![a-zåäö])kö(?:er|bildning|ande)?(?![a-zåäö])|queu|stationaryTraffic|slowTraffic|långsam(?:t|ma)? (?:trafik|kö)|stillastående/i;
const CLOSED_SE = /(?:väg(?:en|bana|banan)?|körbana(?:n)?|bro(?:n)?|tunnel(?:n)?) (?:är )?(?:helt |tillfälligt )?avstängd|avstängd (?:väg|körbana|bro|tunnel)|roadClosed|carriagewayClosures|bridgeClosed|tunnelClosed/i;
const RAMP_SE = /påfart|avfart|(?<![a-zåäö])ramp|slipRoad|entryClosed|exitClosed/i;
const CAUSE_SE = [[/olycka|accident/i, 'Ongeval'], [/broarbet|bridge.?(?:work|maint)/i, 'Werk aan brug'], [/tunnelarbet/i, 'Werk aan tunnel'], [/beläggning|resurfacing/i, 'Wegdek vernieuwen'], [/räcke|barrier/i, 'Werk aan vangrails'],
  [/bärgning|recovery/i, 'Bergingswerkzaamheden'], [/fordonshaveri|haveri|brokenDown/i, 'Voertuig met pech'], [/tappad last|tappat gods|shedLoad/i, 'Verloren lading'], [/översväm|vatten på|flooding/i, 'Water op de weg'],
  [/skred|ras (?:på|vid|över)|landslip|landslide/i, 'Aardverschuiving'], [/snö|snow/i, 'Sneeuw'], [/hård vind|storm|kraftig(?:a)? vind|strongWind/i, 'Harde wind'], [/evenemang|tävling|publicEvent/i, 'Evenement'], [/polis|police/i, 'Politie-inzet']];
const INC_SE = [[/lastbil.{0,30}(?:haveri|motorstopp|står still)|brokenDownHeavyLorry/i, ['Gestrand voertuig', 'Vrachtwagen met pech']], [/haveri|motorstopp|stillastående fordon|brokenDown/i, ['Gestrand voertuig', '']],
  [/spökbil|fel (?:håll|riktning|körbana)|wrong(?:Side|Way|Carriageway)/i, ['Obstakel op de weg', 'Spookrijder']], [/tappad last|tappat gods|shedLoad/i, ['Obstakel op de weg', 'Verloren lading']], [/djur|(?<![a-zåäö])(?:älg|ren(?:ar)?|vilt)(?![a-zåäö])|animal/i, ['Obstakel op de weg', 'Dieren op de weg']],
  [/person(?:er)? på|gående|people/i, ['Obstakel op de weg', 'Personen op de weg']], [/olja|oljespill|dieselspill|spillage|oil/i, ['Obstakel op de weg', 'Oliespoor']], [/träd|tree/i, ['Obstakel op de weg', 'Boom op de weg']],
  [/översväm|vatten på|flooding|surfaceWater/i, ['Obstakel op de weg', 'Water op de weg']], [/skred|landslip|landslide/i, ['Obstakel op de weg', 'Aardverschuiving']], [/brand|(?<![a-zåäö])fire/i, ['Obstakel op de weg', 'Brand op of bij de weg']],
  [/bärgning|recovery/i, ['Obstakel op de weg', 'Bergingswerkzaamheden']], [/hård vind|storm|kraftig(?:a)? vind|strongWind/i, ['Obstakel op de weg', 'Harde wind']], [/snö|snow/i, ['Obstakel op de weg', 'Sneeuw']], [/halka|halt|slippery|(?<![a-z])ice/i, ['Obstakel op de weg', 'Gladheid']],
  [/dimma|fog/i, ['Obstakel op de weg', 'Mist']], [/trafiksignal|trafficLight/i, ['Obstakel op de weg', 'Verkeerslicht kapot']], [/vägskada|skada(?:d|t)? (?:på )?väg|roadSurface|damagedRoad/i, ['Obstakel op de weg', 'Schade aan wegdek']],
  [/polis|police/i, ['Obstakel op de weg', 'Politie-inzet']], [/föremål|hinder|obstruction|object/i, ['Obstakel op de weg', 'Voorwerpen op de weg']], [/./, ['Obstakel op de weg', 'Verkeersmelding']]];
const pickSE = (l, s) => (l.find(([r]) => r.test(s)) || [])[1];

// welke rijstrook, hoeveel er dicht zijn, tijdelijke maximumsnelheid
function detailsSE(code, text) {
  const s = code + ' ' + text, ev = [];
  if (/körfält\S* (?:är )?(?:blockera|spärra)|laneBlocked|lanesBlocked/i.test(s)) ev.push('Rijstrook geblokkeerd');
  else if (/körfält\S* (?:är )?(?:avstäng|stäng)|avstäng\S* körfält|laneClos/i.test(s)) ev.push('Rijstrook dicht');
  const r = /höger körfält/i.test(s), l = /vänster körfält/i.test(s);
  if (r !== l) ev.push(r ? 'Rechterrijstrook' : 'Linkerrijstrook'); else if (/vägren/i.test(s)) ev.push('Vluchtstrook');
  if (/växelvis|alternat/i.test(s)) ev.push('Om en om rijden');
  if (/trafiksignal|trafikljus/i.test(text)) ev.push('Tijdelijk verkeerslicht');
  if (/omled|vägvisad omväg|diversion/i.test(s)) ev.push('Verkeer wordt omgeleid');
  const v = s.match(/hastighet\D{0,40}(\d{2,3}) ?km/i);
  if (v) ev.push('max. ' + v[1] + ' km/h');
  return ev;
}
// beperkingen die een vrachtwagen raken: gewicht tot 60 t, aslast, hoogte tot 4,5 m, breedte onder 3,5 m, en een verbod voor vrachtwagens
function limitsSE(s) {
  const num = x => parseFloat(x.replace(',', '.')), out = [];
  const add = (re, sub, unit, ok) => { const m = s.match(re); if (m && num(m[1]) > 0 && ok(num(m[1]))) out.push([sub, 'max. ' + m[1] + ' ' + unit]); };
  add(/(?:brutto|total|fordons)vikt\D{0,30}(\d{1,2}(?:[.,]\d+)?) ?ton/i, 'Gewichtsbeperking', 't', v => v <= 60);
  add(/axel(?:tryck|last)\D{0,30}(\d{1,2}(?:[.,]\d+)?) ?ton/i, 'Aslastbeperking', 't', v => v <= 11);
  add(/höjd\D{0,30}(\d(?:[.,]\d+)?) ?m(?![a-zåäö]*\/|m)/i, 'Hoogtebeperking', 'm', v => v >= 1.5 && v <= 4.5);
  add(/bredd\D{0,30}(\d(?:[.,]\d+)?) ?m(?![a-zåäö]*\/|m)/i, 'Breedtebeperking', 'm', v => v >= 1.5 && v < 3.5);
  if (/förb\S* (?:mot|för) (?:trafik med )?(?:tung|lastbil)|avstängd för (?:tung|lastbil)/i.test(s)) out.push(['Verboden voor vrachtwagens', '']);
  return out;
}

function situationsSE(list, now) {
  const files = [], inc = [], seen = new Set(), stats = { items: 0, skipped: 0, unknown: [] };
  for (const sit of list) {
    const devs = sit.Deleted ? [] : listSE(sit.Deviation);
    const main = devs.some(d => /olycka|hinder|vägarbete/i.test(d.MessageType || ''));
    for (const d of devs) {
      stats.items++;
      const g = d.Geometry || {}, pt = wktSE((g.Point || {}).WGS84 || g.WGS84), ln = wktSE((g.Line || {}).WGS84);
      const p = pt[0] || ln[Math.floor(ln.length / 2)], line = ln.length > 1 ? ln : null;
      const st = msSE(d.StartTime), en = msSE(d.EndTime), type = String(d.MessageType || '');
      if (!inSE(p) || d.Suspended || (st && st > now + 5 * 60e3) || (en && en <= now && !d.ValidUntilFurtherNotice) || !activeSE(d, now) || /viktig/i.test(type)) { stats.skipped++; continue; }
      const text = [d.Header, d.Message].filter(Boolean).join('. ').replace(/\s+/g, ' ').trim();
      const code = [d.MessageCode, d.MessageCodeValue, d.TrafficRestrictionType].filter(Boolean).join(', ');
      const n = +d.RoadNumberNumeric || +(roadSE(d).match(/\d+/) || [0])[0], road = roadSE(d), small = road[0] !== 'E' && n >= 500;
      const base = { cc: 'SE', road, name: placeSE(d.LocationDescriptor) || d.RoadName || '', ...(small || !road ? { hw: false } : {}) };
      const id = [road, base.name, type, code, text, p].join('|');
      if (seen.has(id)) { stats.skipped++; continue; }
      seen.add(id);
      const both = d.AffectedDirectionValue === 'BothDirections', ramp = RAMP_SE.test(d.LocationDescriptor || '') || RAMP_SE.test(code), cause = pickSE(CAUSE_SE, code + ' ' + text) || '';
      const rec = (t, sub, extra) => { inc.push({ ...base, t, sub, cause: '', com: '', lorry: false, st: isoSE(st), en: en > now ? isoSE(en) : '', p, line, both, slip: ramp, ...(d.Message ? { det: String(d.Message).replace(/\s+/g, ' ').trim().slice(0, 400) } : {}), ...extra }); };
      // veerponten horen in Zweden bij het wegennet: alleen melden als de pont niet vaart
      if (/färj/i.test(type)) {
        if (/inställ|ur trafik|trafikerar inte|går inte/i.test(text)) rec('Afsluiting', 'Veerpont vaart niet', { name: d.Header || d.JourneyReference || base.name, slip: false }); else stats.skipped++;
        continue;
      }
      if (QUEUE_SE.test(code)) {
        const stop = /stationary|stillastående/i.test(code), slow = /slowTraffic|långsam/i.test(code);
        const len = line ? Math.round(line.slice(1).reduce((s, q, i) => s + distSE(line[i], q), 0)) : 0;
        files.push({ ...base, delay: 0, est: true, nd: true, len, cs: null, ty: stop ? 'Stilstaand verkeer' : slow ? 'Langzaam rijdend verkeer' : 'File', trend: '', st: isoSE(st), ...(cause ? { cause } : {}), segs: [{ h: !slow, p: line || [p, p] }] });
        continue;
      }
      const work = /vägarbete/i.test(type), ev = detailsSE(code, text), lim = limitsSE([d.TemporaryLimit, d.TrafficRestrictionType, d.MessageCode, text].filter(Boolean).join('. '));
      for (const [sub, max] of lim) rec('Afsluiting', sub, { lorry: true, cause: work && !cause ? 'Wegwerkzaamheden' : cause, ev: max ? [max] : [] });
      if (CLOSED_SE.test(code) || /^(?:vägen|bron|tunneln) (?:är )?(?:helt )?avstängd(?! för (?:tung|lastbil))/i.test(d.Message || '')) {
        rec('Afsluiting', ramp ? 'Op- of afrit dicht' : 'Weg dicht', { cause: cause || (work ? 'Wegwerkzaamheden' : ''), ev: ev.filter(e => /omgeleid/.test(e)) });
        continue;
      }
      if (/olycka/i.test(type)) { rec('Ongeval', '', { ev }); continue; }
      const lane = ev.find(e => /^Rijstrook/.test(e));
      if (work) {
        // werk zonder hinder, en klein werk op kleine wegen: niet tonen
        if (!lim.length && !lane && (+d.SeverityCode === 1 || (small && !(+d.SeverityCode > 2)))) { stats.skipped++; continue; }
        if (!lim.length || lane) rec('Afsluiting', lane || 'Wegwerkzaamheden', { cause: cause || (lane ? 'Wegwerkzaamheden' : ''), ev: ev.filter(e => e !== lane) });
        continue;
      }
      if (/restriktion/i.test(type)) {
        // een rijstrook die dicht is door een ongeval of werk uit dezelfde situatie: die staat er al
        if (lane && !main) rec('Afsluiting', lane, { cause, ev: ev.filter(e => e !== lane) }); else if (!lim.length) stats.skipped++;
        continue;
      }
      if (main && !/hinder/i.test(type)) { stats.skipped++; continue; }
      const [t, sub] = pickSE(INC_SE, code || 'x')[1] !== 'Verkeersmelding' ? pickSE(INC_SE, code || 'x') : pickSE(INC_SE, text || 'x');
      if (sub === 'Verkeersmelding') stats.unknown.push(code || type);
      rec(t, sub, { ev });
    }
  }
  return { files, inc, stats };
}

function routesSE(list, now) {
  const c = [];
  for (const x of list) {
    const t = +x.TravelTime, free = +x.FreeFlowTravelTime || +x.ExpectedFreeFlowTravelTime, len = +x.Length, l = wktSE((x.Geometry || {}).WGS84), m = msSE(x.MeasureTime);
    if (x.Deleted || !(t > 0) || !(free > 0) || !(len >= 300) || l.length < 2 || !l.every(inSE) || !m || now - m > 15 * 60e3) continue;
    if (t < 1.5 * free || t - free < 60) continue;
    const cs = Math.round(len / t * 3.6), ns = Math.round(len / free * 3.6), r = String(x.Name || '').match(/(?<![a-zåäö\d])(?:(E)\s?|(?:rv|väg|riksväg|lv)\s?)(\d{1,3})(?!\d)/i);
    c.push({ cc: 'SE', road: r ? (r[1] ? 'E' : 'Väg ') + r[2] : '', name: String(x.Name || '').trim(), delay: Math.round(t - free), len: Math.round(len), cs, ns, st: '', segs: [{ h: cs < ns * 0.4, p: l }] });
  }
  // trajecten overlappen elkaar: het korte traject wijst de file het best aan, dus dat gaat voor
  const out = [];
  for (const f of c.sort((a, b) => a.len - b.len)) if (!out.some(o => overlapSE(f, o))) out.push(f);
  return out;
}
// punt p tot lijn l in meters
function toLineSE(p, l) {
  const k = Math.cos(p[0] * Math.PI / 180) * 111320;
  let best = Infinity;
  for (let i = 1; i < l.length; i++) {
    const ax = (l[i - 1][1] - p[1]) * k, ay = (l[i - 1][0] - p[0]) * 110540, dx = (l[i][1] - l[i - 1][1]) * k, dy = (l[i][0] - l[i - 1][0]) * 110540;
    const q = dx * dx + dy * dy, t = q ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / q)) : 0;
    best = Math.min(best, Math.hypot(ax + t * dx, ay + t * dy));
  }
  return best;
}
// ligt het midden van het korte traject o op f, in dezelfde rijrichting?
function overlapSE(f, o) {
  const a = f.segs[0].p, b = o.segs[0].p, mid = b[Math.floor((b.length - 1) / 2)], end = b[Math.floor((b.length - 1) / 2) + 1];
  if (toLineSE(mid, a) > 40 || toLineSE(end, a) > 40) return false;
  let i = 1, d = Infinity;
  for (let j = 1; j < a.length; j++) { const e = toLineSE(mid, [a[j - 1], a[j]]); if (e < d) { d = e; i = j; } }
  const k = Math.cos(mid[0] * Math.PI / 180);
  return (a[i][1] - a[i - 1][1]) * (end[1] - mid[1]) * k * k + (a[i][0] - a[i - 1][0]) * (end[0] - mid[0]) > 0;
}
function mergeSE(reported, measured) {
  const keep = reported.filter(f => !measured.some(m => toLineSE(f.segs[0].p[0], m.segs[0].p) < 300));
  return measured.concat(keep).sort((a, b) => b.delay - a.delay);
}

if (typeof module !== 'undefined') module.exports = { situationsSE, routesSE, mergeSE, placeSE, activeSE, wktSE };
