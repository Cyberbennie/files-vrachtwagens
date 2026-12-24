// Polen: zet de meldingen van KPD GDDKiA (het nationale toegangspunt van de Poolse rijkswegenbeheerder) om naar dezelfde vorm als de andere landen.
// Dekt de rijkswegen in heel Polen: snelwegen (A), expreswegen (S) en landelijke wegen (DK). Geen provinciale (DW) of gemeentelijke wegen.
// Werkt in Node en in de browser (geen require nodig).
//
// makeGeoPL(geo.json)         -> zoekhulp voor afritten en plaatsen
// eventsPL(items, geo, now)   -> {files, inc, stats}      items = situations.json en winterSituations.json
// parkingsPL(mops)            -> [[lat, lon, naam, weg, plaatsen, 0], ...]
// banPL(now)                  -> {now: [], next}          rijverbod > 12 t, wordt uitgerekend (geen jaarlijkse kalender nodig)
//
// - GDDKiA meldt een file soms als eigen soort ("Duże natężenie ruchu", met lengte) en soms alleen in de tekst bij een ongeval
//   ("powstał zator dł. ok. 4 km"); allebei worden een file. De vertraging staat er bijna nooit bij: dan nd (geen minuten), we verzinnen niets.
// - Wegnummers hebben intern een letter per weggedeelte (S3a, 94g); die letter staat niet op de borden en gaat eraf.
// - Plaats: tussen welke afritten (A en S) of bij welke stad (DK), met de kilometer, die in Polen langs de weg staat.

const r4PL = x => Math.round(x * 1e4) / 1e4;
const distPL = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoPL = t => t == null || !isFinite(t) ? '' : new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
// kleine letters zonder Poolse tekens, zodat \b en \w in de zoekpatronen werken
const flatPL = s => String(s || '').replace(/&#x(?:a|d|a0);|[()]/gi, ' ').toLowerCase().replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\b(kier|dl|ok|m|w|ul|odc|str)\./g, '$1 ').replace(/\s+/g, ' ').trim();
const numPL = s => parseFloat(String(s).replace(',', '.'));

// ---------- wegen en plaatsen ----------
// "S3a" -> S3, "94g" -> DK94, "DW713" blijft
function roadPL(r) {
  const m = String(r || '').trim().match(/^(DW|[AS])?\s*(\d{1,3})/i);
  return m ? (m[1] ? m[1].toUpperCase() : 'DK') + +m[2] : '';
}
const makeGeoPL = g => ({ junctions: g.junctions, places: g.places });
function wherePL(x, p, geo) {
  const km = x.mileage, sec = x.road_number, base = roadPL(sec);
  let name = '';
  if (/^[AS]/.test(base)) {
    // zelfde weggedeelte: dan kloppen de kilometers en weten we tussen welke afritten het is
    const on = geo.junctions.filter(j => j[0] === sec), end = km + (x.length || 0);
    const a = on.filter(j => j[1] <= km + .3).pop(), b = on.find(j => j[1] >= end - .3);
    if (a && b && km - a[1] < 40 && b[1] - end < 40) name = a[2] === b[2] ? a[2] : a[2] + ' – ' + b[2];
    else {
      const n = geo.junctions.filter(j => roadPL(j[0]) === base).map(j => [distPL(p, [j[3], j[4]]), j[2]]).sort((q, r) => q[0] - r[0])[0];
      if (n && n[0] < 12000) name = n[1];
    }
  }
  if (!name) { let d = 25000; for (const [n, la, lo] of geo.places) { const e = distPL(p, [la, lo]); if (e < d) { d = e; name = n; } } }
  return name;
}
// rijrichting uit de tekst; de naam staat verbogen ("w kierunku Szczecina"), daarom herkennen aan het begin
const TO_PL = Object.entries({
  warszaw: 'Warszawa', wroclaw: 'Wrocław', szczecina: 'Szczecin', 'szczecin\\b': 'Szczecin', katowic: 'Katowice', gdansk: 'Gdańsk', rzesz: 'Rzeszów', poznan: 'Poznań', bialegostoku: 'Białystok', bialystok: 'Białystok', krak: 'Kraków',
  lublin: 'Lublin', 'lodz\\b': 'Łódź', 'lodzi\\b': 'Łódź', korczow: 'Korczowa', radom: 'Radom', pyrzowic: 'Pyrzowice', zielon: 'Zielona Góra', gdyn: 'Gdynia', terespol: 'Terespol', koszalin: 'Koszalin', gliwic: 'Gliwice', zgorzel: 'Zgorzelec',
  jedrzychowic: 'Jędrzychowice', august: 'Augustów', kudow: 'Kudowa', bielsk: 'Bielsko-Biała', ostraw: 'Ostrava', gorzow: 'Gorzów Wlkp.', chelm: 'Chełm', zamosc: 'Zamość', tych: 'Tychy', kielc: 'Kielce', swinoujsc: 'Świnoujście', olsztyn: 'Olsztyn',
  bydgoszcz: 'Bydgoszcz', piotrk: 'Piotrków Tryb.', lomz: 'Łomża', gorzycz: 'Gorzyczki', olszyn: 'Olszyna', elblag: 'Elbląg', berlin: 'Berlin', torun: 'Toruń', czestochow: 'Częstochowa', swieck: 'Świecko', opol: 'Opole', legnic: 'Legnica',
  zwardon: 'Zwardoń', zakopane: 'Zakopane', cieszyn: 'Cieszyn', tarnow: 'Tarnów', przemysl: 'Przemyśl', suwalk: 'Suwałki', budzisk: 'Budzisko', barwink: 'Barwinek', rumi: 'Rumia'
}).map(([k, v]) => [new RegExp('^' + k), v]);
function towardPL(s) {
  if (/ob(u|ydwu) kierunk|obie strony|obu stron/.test(s)) return '';
  const l = [...s.matchAll(/(?:kierun\w*|\bkier\b\.?|w strone|\bna|\bdo)[\s:>–-]+(?:na |do |m\. ?)?([a-z][\w-]+)/g)].filter(m => /^(kier|w strone)/.test(m[0])).map(m => (TO_PL.find(([re]) => re.test(m[1])) || [])[1]).filter(Boolean);
  return new Set(l).size === 1 ? l[0] : '';
}

// ---------- tekst ----------
const BLOCK = '(?:zab?lokowan|zajet|zajeci|zamkniet|zamkniec|blokuj|wylaczon|wygrodzon)\\w*';
const near = (a, b) => new RegExp(`${a}[^.,;]{0,25}?${b}|${b}(?: (?:pasa?|ruchu|jezdni|czesciowo|jest|zostal\\w*|w kier\\w* \\w+))*,? ${a}`);
const RIGHT_PL = near(BLOCK, '\\b(?:praw(?:y|ego|ym) (?:woln\\w+ )?pas|pas(?:a|em)? (?:ruchu )?(?:praw(?:y|ego|ym)|woln(?:y|ego|ym))|woln(?:y|ego|ym) pas)');
const LEFT_PL = near(BLOCK, '\\b(?:lew(?:y|ego|ym) (?:szybk\\w+ )?pas|pas(?:a|em)? (?:ruchu )?(?:lew(?:y|ego|ym)|szybki(?:ego|m)?)|szybki(?:ego|m)? pas)');
const HARD_PL = near(BLOCK, '\\b(?:pas(?:a|em)? awaryjn\\w+|pobocz\\w+)');
const LANE_PL = near(BLOCK, '\\bpas(?:a|y|ow|em)?\\b(?! (?:awaryjn|zjazdow|wjazdow|wlaczan|wylaczan|zielen|rozdzial))');
const CARR_PL = /(?:jezdni\w*|droga\b(?! (?:powiatow|gminn|wewnetrzn|serwisow|dojazdow|woj)))[^.,;]{0,45}?(?:calkowicie )?(?:zab?lokowan|zamkniet|nieprzejezdn)\w*\b(?! (?:zjazd|wjazd|lacznic))|(?:zablokowan|zamkniet)\w* (?:cala |calkowicie )?(?:jezdni\w*|droga\b(?! (?:powiatow|gminn|wewnetrzn|serwisow|dojazdow|woj)))|calkowit\w* (?:blokad|zamkniec)\w*|calkowicie zablokowan/;
// dicht: de rijbaan of een op- of afrit? Wat het eerst genoemd wordt telt
const carrFirstPL = s => { const c = s.match(CARR_PL), r = s.match(RAMP_PL); return c && (!r || c.index < r.index) ? c[0] : ''; };
const RAMP_PL = /(?:zamkniet|zablokowan|wylaczon|zamkniec)\w*[^.,;]{0,25}?(?:lacznic|zjazd|wjazd)\w*|(?:lacznic|zjazd|wjazd)\w*[^.;]{0,40}?(?:zamkniet|zablokowan)\w*/;
const SHUTTLE = /wahadl/;
// voertuigen met pech, van meest naar minst bepaald
const TRUCK_PL = /ciezarow|\btir(?:a|em|y)?\b|ciagnik\w* siodlow|naczep/;

// hoe lang is de file volgens de tekst, in meters; 0 = wel een file maar geen lengte, null = geen file
function jamPL(s) {
  s = s.replace(/(?:obwodnic\w*|kierunk\w*|kier|miejscowosc\w*|\bm|do|od|kolo) zator\w*/g, ' ');     // Zator is ook een stadje (DK28/DK44)
  if (!/\b(zator|kor(?:ek|ki|ka)\b|kolejk)/.test(s) || /mozliw\w* (?:\w+ )?(?:zator|kork)|mog[al] (?:wystapic|tworzyc)|ryzyko|w przypadku|w razie|aby uniknac/.test(s)) return null;
  const m = s.match(/(?:zator|kor(?:ek|ki|ka)\b|kolejk)[^.;]{0,30}?(?:dl\.?|dlugosci|odc\.?|na odcinku|ok\.?|okolo)?[^\d;]{0,12}(\d{1,2}(?:[.,]\d)?) ?km/);
  return m ? Math.round(numPL(m[1]) * 1000) : 0;
}
// beperkingen die een vrachtwagen raken: hoogte tot 4,5 m, breedte onder 3,5 m, gewicht tot 60 t, aslast tot 11,5 t
function limitsPL(restr, s) {
  const best = {}, set = (k, v, max) => { if (v > 0 && v <= max && !(best[k] <= v)) best[k] = v; };      // de strengste telt
  for (const r of restr) {
    const d = flatPL(r.description) + ' ' + (r.restriction_type || '').toLowerCase();
    if (/pionow|wysokosc|vertical|height/.test(d)) set('Hoogtebeperking', r.value, 4.5);
    else if (/poziom|szerokosc|width|horizontal/.test(d)) set('Breedtebeperking', r.value, 3.49);
    else if (/nacisk|axle/.test(d)) set('Aslastbeperking', r.value, 11.5);
    else if (/nosnosc|masa|masy|weight|capacity/.test(d)) set('Gewichtsbeperking', r.value, 60);
  }
  let m = s.match(/(?:\bdmc|masy calkowitej|calkowitej masy|masie calkowitej|tonazu?|nosnosci?)[^.;\d]{0,30}(\d{1,2}(?:[.,]\d+)?) ?(?:t\b|ton)/); if (m) set('Gewichtsbeperking', numPL(m[1]), 60);
  // "nieprzejezdny dla samochodów powyżej 3,5 t, objazd ..."
  if (/objazd|nieprzejezdn|przekierowan|zakaz (?:ruchu|wjazdu|przejazdu)/.test(s)) { m = s.match(/(?:pojazd|samochod|ciezar)\w*[^.;\d]{0,70}\b(?:powyzej|pow\b\.?|ponad) ?(\d{1,2}(?:[.,]\d+)?) ?(?:t\b|ton)/); if (m) set('Gewichtsbeperking', numPL(m[1]), 60); }
  m = s.match(/(?:wysokosc\w*|skrajni\w* pionow\w*)[^.;\d]{0,25}(\d(?:[.,]\d+)?) ?m\b/); if (m) set('Hoogtebeperking', numPL(m[1]), 4.5);
  m = s.match(/(?:szerokosc\w*|skrajni\w* poziom\w*)[^.;\d]{0,25}(\d(?:[.,]\d+)?) ?m\b/); if (m && numPL(m[1]) >= 2) set('Breedtebeperking', numPL(m[1]), 3.49);
  const unit = { Hoogtebeperking: ' m', Breedtebeperking: ' m', Gewichtsbeperking: ' t', Aslastbeperking: ' t' };
  const out = Object.entries(best).map(([k, v]) => [k, 'max. ' + String(v).replace('.', ',') + unit[k]]);
  if (!best.Gewichtsbeperking && /zakaz (?:ruchu|wjazdu|przejazdu)[^.;]{0,30}(?:ciezarow|\btir)/.test(s)) out.push(['Verboden voor vrachtwagens', '']);
  return out;
}
const has = (x, re) => (x.restrictions || []).some(r => re.test(r.restriction_type || ''));
function detailsPL(x, s) {
  const ev = [], eff = flatPL(x.effects);
  if (RIGHT_PL.test(s)) ev.push('Rijstrook dicht', 'Rechterrijstrook');
  else if (LEFT_PL.test(s)) ev.push('Rijstrook dicht', 'Linkerrijstrook');
  else if (HARD_PL.test(s)) ev.push('Vluchtstrook dicht');
  else if (LANE_PL.test(s) || /pas/.test(eff) && /zablok|zajet/.test(eff)) ev.push('Rijstrook dicht');
  if (has(x, /ALTERNATE/) || SHUTTLE.test(eff) || SHUTTLE.test(s)) ev.push('Om en om rijden');
  if (has(x, /TRAFFIC_LIGHTS/)) ev.push('Tijdelijk verkeerslicht');
  if (has(x, /CARRIAGEWAY_CLOSURES/)) ev.push('Verkeer over de andere rijbaan');
  const v = (x.restrictions || []).filter(r => /SPEED/.test(r.restriction_type || '') && r.value >= 10).map(r => r.value);
  const m = s.match(/predkosc\w*[^.;\d]{0,70}(\d{2,3}) ?km/); if (m && !v.length) v.push(+m[1]);
  if (v.length) ev.push('max. ' + Math.min(...v) + ' km/h');
  if (/zakaz\w* wyprzedzania/.test(s)) ev.push('Inhaalverbod');
  if (/policj/.test(eff)) ev.push('Politie regelt het verkeer');
  return ev;
}
// soort melding bij "Utrudnienia - różne" en andere losse meldingen: eerste regel die past
const KIND_PL = [
  [/niewybuch|niewypal/, 'Oude bom gevonden'], [/nienormatywn/, 'Exceptioneel transport'], [/protest|blokad\w* rolnik|manifestac/, 'Demonstratie'], [/procesj|pielgrzym|imprez|maraton|zawod|festiwal|sportow/, 'Evenement'], [/kontrol\w* granic/, 'Grenscontrole'],
  [/pozar/, 'Brand op of bij de weg'], [/zalan|podtop|\bwod[aey]\b|powodz/, 'Water op de weg'], [/mgl[ay]/, 'Mist'], [/silny wiatr|wichur/, 'Harde wind'], [/drzew[oa]|konar/, 'Boom op de weg'], [/zwierz|losi|dzik/, 'Dieren op de weg'],
  [/plam\w* (?:oleju|ropy)|ropopochodn|rozlan|wyciek/, 'Oliespoor'], [/rozsypan/, 'Verloren lading'], [/slisk|oblodz|gololedz/, 'Gladheid'], [/zepsut|awari\w* (?:pojazd|samochod|ciezar|autokar|autobus|tir)|opon[ay]?\b|unieruchomi|utkne|z rowu/, 'Gestrand voertuig'], [/(?:awari|wylaczeni|niedzialajac)\w* sygnaliz|sygnalizacj\w* (?:swietln\w* )?nie/, 'Verkeerslicht kapot'],
  [/uszkodz|wybrzusz|osuwisk|tapniec|przelom|zapad|plyt beton|podmyc|ubytk/, 'Schade aan wegdek'], [/przegub|most|wiadukt|obiek\w* /, 'Schade aan brug'], [/\bludzi|piesz/, 'Personen op de weg'], [/natezeni/, 'Druk verkeer'], [/remont|roboty|prace|budow/, 'Wegwerkzaamheden']];
const kindPL = s => (KIND_PL.find(([re]) => re.test(s)) || [])[1] || '';
// alleen stoep, berm of fietspad: daar merkt een vrachtwagen niets van
const SIDE_ONLY = /chodnik|zieleni|rowu\b|row\b|pobocz|sciezk\w* rowerow|drog\w* rowerow|drogi dla (?:pieszych|rowerow)/;
// namen en telefoonnummers van uitvoerders horen niet op de site: dan de hele toelichting weglaten
const PRIVATE_PL = /\btel\b|telefon|kierownik|inspektor|\d{3}[ -]\d{3}[ -]\d{3}|\b\d{9}\b|@/;
function detPL(d, s) {
  const t = String(d || '').replace(/&#x(?:a|d|a0);/gi, ' ').replace(/\s+/g, ' ').trim();
  return !t || t.length < 12 || PRIVATE_PL.test(s) ? '' : t.length > 400 ? t.slice(0, 397).replace(/\s+\S*$/, '') + ' …' : t;
}

// ---------- meldingen ----------
function eventsPL(items, geo, now) {
  const files = [], inc = [], seen = new Set(), stats = { items: items.length, skipped: 0, unknown: [] };
  for (const x of items) {
    const st = x.start_date, en = x.expiration_date;
    if (x.active === false || x.end_date || !x.latitude || !x.longitude || (st && st > now + 5 * 60e3) || (en && en <= now) || (!en && now - (x.create_date || st || 0) > 24 * 3600e3)) { stats.skipped++; continue; }
    const p = [r4PL(x.latitude), r4PL(x.longitude)], s = flatPL(x.description), cls = flatPL(x.situation_class) + ' ' + flatPL(x.situation_type), eff = flatPL(x.effects);
    const road = roadPL(x.road_number), to = towardPL(s), place = wherePL(x, p, geo);
    const kmTxt = x.mileage > 0 ? 'km ' + (Math.round(x.mileage * 10) / 10).toLocaleString('nl-NL', { useGrouping: false }) : '';
    const name = [place, to && `(→ ${to})`, kmTxt && '· ' + kmTxt].filter(Boolean).join(' ');
    const ev = detailsPL(x, s), det = detPL(x.description, s), limits = limitsPL(x.restrictions || [], s);
    const base = { cc: 'PL', road, name }, id = [road, name, x.situation_type, s, ev.join()].join('|');
    if (seen.has(id)) { stats.skipped++; continue; }     // zelfde werk per rijrichting apart ingevoerd
    seen.add(id);
    const rec = (type, sub, extra) => inc.push({ ...base, t: type, sub, cause: '', com: '', lorry: false, st: isoPL(st), en: en > now ? isoPL(en) : '', p, line: null, both: false, slip: false, ev, ...(det ? { det } : {}), ...extra });
    const accident = /wypad|kolizj/.test(cls), broken = /uszkodzony pojazd|awaria pojazdu/.test(cls), busy = /natezenie ruchu|zator|nieprawidlowy ruch|korek/.test(cls), ice = /slisk/.test(cls), work = /prace utrzymaniowe|roboty/.test(cls);

    // file: eigen soort (met lengte) of genoemd in de tekst
    const jam = jamPL(s), len = jam || (busy ? Math.round((x.length || 0) * 1000) : 0), delay = x.delay_time_value >= 30 ? x.delay_time_value : 0;
    if (jam != null || (busy && len >= 300) || (delay && !work)) {
      const cause = accident ? 'Ongeval' : broken ? (TRUCK_PL.test(s) ? 'Vrachtwagen met pech' : 'Voertuig met pech') : work ? 'Wegwerkzaamheden' : '';
      files.push({ ...base, delay, est: true, ...(delay ? {} : { nd: true }), len, cs: null, ty: 'File', trend: '', st: isoPL(st), ...(cause ? { cause } : {}), segs: [{ h: true, p: [p, p] }] });
      if (busy) continue;
    }
    for (const [sub, max] of limits) rec('Afsluiting', sub, { lorry: true, cause: work ? 'Wegwerkzaamheden' : '', ev: max ? [max] : [] });

    const border = /(?:zamkniet|zamkniec|zawiesz)\w*[^.;]{0,30}przejsci\w* graniczn|przejsci\w* graniczn\w*[^.;]{0,30}(?:zamkniet|zawiesz)/.test(s);
    // geldt de afsluiting alleen boven een bepaald gewicht, dan staat hij al bij de beperkingen
    const heavy = limits.some(l => l[0] === 'Gewichtsbeperking');
    const closed = heavy ? '' : border ? 'Grensovergang dicht' : /\bmop\b[^.;]{0,40}zamkn|zamkn\w*[^.;]{0,15}\bmop\b/.test(s) ? 'Parkeerplaats dicht'
      : has(x, /^ROAD_CLOSED/) || /przerwa w ruchu|droga (?:zablokowana|zamknieta)/.test(eff) ? 'Weg dicht' : carrFirstPL(s) ? (/drog|calkow/.test(carrFirstPL(s)) ? 'Weg dicht' : 'Rijbaan dicht') : RAMP_PL.test(s) ? 'Op- of afrit dicht' : '';
    if (accident) { rec('Ongeval', '', { cause: TRUCK_PL.test(s) ? 'Vrachtwagen betrokken' : '', ev: closed ? [closed, ...ev.filter(e => !/^Rijstrook|rijstrook$/.test(e))] : ev }); continue; }
    if (broken) { rec('Gestrand voertuig', '', { cause: TRUCK_PL.test(s) ? 'Vrachtwagen met pech' : '', ev: closed ? [closed, ...ev] : ev }); continue; }
    if (ice) { rec('Obstakel op de weg', 'Gladheid', { ev, both: true }); continue; }
    if (closed) { const k = work ? 'Wegwerkzaamheden' : kindPL(s); rec('Afsluiting', closed, { cause: k === 'Personen op de weg' ? '' : k, slip: closed === 'Op- of afrit dicht', ev: ev.filter(e => /^max/.test(e)) }); continue; }
    if (work) {
      if (!ev.length && !limits.length || (SIDE_ONLY.test(s) && !ev.some(e => /^(Rijstrook|Om en om|Tijdelijk|Verkeer over)/.test(e)) && !limits.length)) { stats.skipped++; continue; }
      const lane = ev.includes('Rijstrook dicht');
      rec('Afsluiting', lane ? 'Rijstrook dicht' : 'Wegwerkzaamheden', { cause: lane ? 'Wegwerkzaamheden' : '', ev: ev.filter(e => e !== 'Rijstrook dicht') });
      continue;
    }
    if (/chodnik/.test(s) && !ev.length || (limits.length && !s.match(/wahadl/))) { if (!limits.length) stats.skipped++; continue; }
    let sub = kindPL(s) || (busy ? 'Druk verkeer' : '');
    if (sub === 'Gestrand voertuig') { rec('Gestrand voertuig', '', { cause: TRUCK_PL.test(s) ? 'Vrachtwagen met pech' : '' }); continue; }
    if (sub === 'Wegwerkzaamheden') { rec('Afsluiting', sub, {}); continue; }
    if (!sub) { sub = 'Verkeersmelding'; if (s) stats.unknown.push(x.situation_type + ': ' + s.slice(0, 80)); }
    rec('Obstakel op de weg', sub, {});
  }
  files.sort((a, b) => b.delay - a.delay || b.len - a.len);
  return { files, inc, stats };
}

// ---------- parkings ----------
// MOP = verzorgingsplaats langs A en S; de lijst heeft ook particuliere parkings vlak bij een afrit
function parkingsPL(mops) {
  const out = [];
  for (const m of mops) {
    if (!(m.places_for_trucks > 0) || !m.latitude || !m.longitude) continue;
    const priv = m.category === 'PRIVATE_PARKING', n = String(m.name || '').trim(), own = !n || /^oour$/i.test(n);
    const name = (priv ? 'Parking ' : 'MOP ') + (own ? String(m.city || '').trim() : n.replace(/^mop\s+/i, '')) + (m.direction ? ` (→ ${String(m.direction).trim()})` : '');
    out.push([Math.round(m.latitude * 1e5) / 1e5, Math.round(m.longitude * 1e5) / 1e5, name.trim(), roadPL((m.technical_road_class || '') + m.road_number), m.places_for_trucks, 0]);
  }
  return out;
}

// ---------- rijverbod > 12 t ----------
// Rozporządzenie van 31 juli 2007 (Dz.U. 2023 poz. 2423, gewijzigd Dz.U. 2026 poz. 1110), § 2:
// 1) feestdagen 8-22 uur; 2) de avond vóór de feestdagen b t/m j 18-22 uur; 3) zomervakantie: vrijdag 18-22, zaterdag 8-14, zondag 8-22 uur.
// Kerstavond (24 december), Driekoningen (6 januari) en oudejaarsavond staan er niet in.
const DAY_PL = 864e5;
function warsawPL(day, h) {            // dag (UTC-middernacht) + uur in Poolse tijd -> UTC in ms
  const y = new Date(day).getUTCFullYear(), lastSun = mo => Date.UTC(y, mo, 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay()), t = day + h * 3600e3;
  return t - (t >= lastSun(2) + 2 * 3600e3 && t < lastSun(9) + 3 * 3600e3 ? 2 : 1) * 3600e3;
}
function easterPL(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
function banDaysPL(y) {
  const out = [], add = (d, a, b, k) => out.push({ st: warsawPL(d, a), en: warsawPL(d, b), k }), U = (m, d) => Date.UTC(y, m - 1, d), E = easterPL(y), wd = t => new Date(t).getUTCDay();
  const eve = [E, E + DAY_PL, U(5, 1), U(5, 3), E + 49 * DAY_PL, E + 60 * DAY_PL, U(8, 15), U(11, 1), U(11, 11)];
  for (const d of [U(1, 1), ...eve, U(12, 25), U(12, 26)]) add(d, 8, 22, 'hol');
  for (const d of eve) add(d - DAY_PL, 18, 22, 'eve');
  // laatste schooldag = eerste vrijdag na 20 juni; school begint op de eerste werkdag van september, en op maandag als dat een vrijdag of zaterdag is
  let f = U(6, 21); while (wd(f) !== 5) f += DAY_PL;
  let s = U(9, 1); while ([5, 6, 0].includes(wd(s))) s += DAY_PL;
  for (; f < s; f += 7 * DAY_PL) { if (f + 2 * DAY_PL >= s) break; add(f, 18, 22, 'sum'); add(f + DAY_PL, 8, 14, 'sum'); add(f + 2 * DAY_PL, 8, 22, 'sum'); }
  out.sort((a, b) => a.st - b.st || b.en - a.en);
  const res = [];                      // overlap (bv. 15 augustus op een zomerse zondag) samenvoegen
  for (const p of out) { const o = res[res.length - 1]; if (o && p.st <= o.en) o.en = Math.max(o.en, p.en); else res.push({ ...p }); }
  return res;
}
function banPL(now) {
  const y = new Date(now).getUTCFullYear(), per = [...banDaysPL(y), ...banDaysPL(y + 1)], f = p => ({ k: p.k, st: isoPL(p.st), en: isoPL(p.en) });
  const next = per.find(p => p.st > now);
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: next ? f(next) : null };
}

if (typeof module !== 'undefined') module.exports = { makeGeoPL, eventsPL, parkingsPL, banPL, banDaysPL, roadPL, towardPL, jamPL, limitsPL, detailsPL, flatPL };
