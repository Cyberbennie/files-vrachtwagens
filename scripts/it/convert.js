// Italië: zet de open nieuwsfeed (RSS) van CCISS om naar dezelfde vorm als de andere landen.
// CCISS (Centro di Coordinamento Informazioni sulla Sicurezza Stradale, ministerie van Infrastructuur en Transport) is het
// Italiaanse nationale toegangspunt voor verkeersdata. De feed dekt heel Italië: tolsnelwegen (A), raccordi (RA) en staatswegen (SS).
// Werkt in Node en in de browser (geen require nodig).
//
// parseIT(xml)                    -> [{road, title, text, pub}]          de losse berichten
// mergeIT(old, items, now)        -> [{... , first, seen}]               stand bijhouden (zie hieronder)
// makeGeoIT(geo.json)             -> zoekhulp voor plaatsen langs wegen
// eventsIT(items, geo, now)       -> {files, inc, stats}
// parkingsIT(rows, geo)           -> {list, missed}                      vrachtwagenparkings (Excel van CCISS)
// banIT(now)                      -> {now: [], next, last}               rijverbod > 7,5 t buiten de bebouwde kom
//
// - De feed geeft alleen de NIEUWSTE 100 berichten en geen coördinaten. Een bericht dat verdwijnt terwijl het nog binnen het
//   tijdvak van de feed viel, is ingetrokken. Is het er alleen afgevallen omdat er 100 nieuwere zijn, dan blijft het staan tot
//   de eindtijd uit de tekst (hooguit 24 uur), en zonder eindtijd nog 2 uur na de laatste update.
// - Plaats: "tra Svincolo X e Svincolo Y" wordt opgezocht in geo.json (OpenStreetMap via Overture Maps, zie maak-geo.py):
//   eerst de afritten van die weg, dan plaatsen langs die weg. Niet gevonden = niet tonen (telt mee in stats.noLocation).
// - CCISS geeft bij files geen lengte of vertraging: die laten we weg (nd: true), we verzinnen niets.

const r4 = x => Math.round(x * 1e4) / 1e4;
const distIT = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
const isoIT = t => t == null || !isFinite(t) ? '' : new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
const unxmlIT = s => String(s || '').replace(/^<!\[CDATA\[|\]\]>$/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&#(\d+);/g, (m, n) => String.fromCharCode(+n)).replace(/&amp;/g, '&');

// Italiaanse tijd -> UTC (zelfde zomertijdregels als de rest van de EU)
function romeUTC(y, m, d, h, mi) {
  const lastSun = mo => { const x = new Date(Date.UTC(y, mo, 31)); return 31 - x.getUTCDay(); };
  const t = Date.UTC(y, m - 1, d, h, mi || 0);
  const summer = t >= Date.UTC(y, 2, lastSun(2), 2) && t < Date.UTC(y, 9, lastSun(9), 3);
  return t - (summer ? 2 : 1) * 3600000;
}

// ---------- feed lezen ----------
function parseIT(xml) {
  const out = [];
  for (const m of String(xml || '').matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const g = t => { const q = m[1].match(new RegExp('<' + t + '>([\\s\\S]*?)</' + t + '>')); return q ? unxmlIT(q[1].trim()) : ''; };
    const title = g('title').replace(/\s+/g, ' ').trim();
    let text = g('description').replace(/<br\s*\/?>[\s\S]*$/, '').replace(/\s+/g, ' ').trim();
    if (text.startsWith(title)) text = text.slice(title.length).trim();
    const pub = Date.parse(g('dc:date') || g('pubDate'));
    if (title && text && isFinite(pub)) out.push({ title, road: roadIT(title), text, pub });
  }
  return out;
}
// "SS3bis Bis tiberina (e45)" -> SS3bis, "R06 Raccordo Bettolle-Perugia" -> RA6, "SS80 Racc Di Teramo" -> SS80racc
function roadIT(title) {
  const m = String(title).match(/^(A|SS|RA|R|NSA|T)\s?0*(\d{1,3})\s?(bis|ter|quater|racc|dir|var|a|r)?\b(?:\s(bis|racc|dir|var)\b)?/i);
  if (!m) return '';
  if (/^RA?$/i.test(m[1]) && m[2] === '32') return 'SS675';   // Raccordo Viterbo-Terni
  const p = m[1].toUpperCase() === 'R' ? 'RA' : m[1].toUpperCase();
  return p + m[2] + (m[3] || m[4] || '').toLowerCase();
}
function mergeIT(old, items, now) {
  const by = new Map(), oldest = Math.min(...items.map(i => i.pub));
  const id = i => i.title + '|' + i.text;
  const prev = new Map((old || []).map(i => [id(i), i]));
  for (const i of items) { const q = prev.get(id(i)); by.set(id(i), { ...i, first: Math.min(i.pub, q ? q.first : i.pub), seen: now }); }
  for (const [k, i] of prev) {
    if (by.has(k) || i.pub >= oldest) continue;             // nog in de feed, of ingetrokken
    const en = timesIT(i.text).en;
    if (en ? en > now && now - i.seen < 24 * 3600e3 : now - i.pub < 2 * 3600e3) by.set(k, i);
  }
  return [...by.values()];
}

// ---------- tijden in de tekst ----------
const MAANDEN = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const MND = '(' + MAANDEN.join('|') + ')';
const TIJD = new RegExp('\\s*\\bdalle (\\d\\d):(\\d\\d)(?: del (\\d{1,2}))?(?: ' + MND + ')?(?: (\\d{4}))?(?: alle (\\d\\d):(\\d\\d) del (\\d{1,2}) ' + MND + ' (\\d{4}))?(?=\\s|$)|\\s*\\bfino alle (\\d\\d):(\\d\\d) del (\\d{1,2}) ' + MND + ' (\\d{4})');
function timesIT(text) {
  const m = String(text).match(TIJD);
  if (!m) return { st: null, en: null, rest: text };
  const mo = s => MAANDEN.indexOf(s) + 1;
  let st = null, en = null;
  if (m[11]) en = mo(m[14]) ? romeUTC(+m[15], mo(m[14]), +m[13], +m[11], +m[12]) : null;
  else {
    if (m[6] && mo(m[9])) en = romeUTC(+m[10], mo(m[9]), +m[8], +m[6], +m[7]);
    const d = +(m[3] || m[8]), mm = mo(m[4]) || mo(m[9]), y = +(m[5] || m[10]);
    if (d && mm && y) st = romeUTC(y, mm, d, +m[1], +m[2]);
    // "dalle 23:00 del 31 alle 05:00 del 1 gennaio": begin in de vorige maand
    if (st && en && st > en) { const q = mm === 1 ? [y - 1, 12] : [y, mm - 1]; st = m[3] && !mo(m[4]) ? romeUTC(q[0], q[1], d, +m[1], +m[2]) : st - 864e5; }
  }
  return { st, en, rest: text.replace(m[0], ' ').replace(/\s+/g, ' ').trim() };
}

// ---------- plaatsen ----------
const STOP = new Set(['svincolo', 'allacciamento', 'incrocio', 'barriera', 'casello', 'bivio', 'nodo', 'interconnessione', 'autostrada', 'raccordo', 'diramazione', 'uscita', 'stazione', 'innesto', 'ingresso', 'di', 'del', 'della', 'delle', 'dei', 'da', 'la', 'il', 'lo', 'le', 'e', 'a', 'in', 'area', 'servizio', 'ads']);
const ABBR = { s: 'san', st: 'san', santo: 'san', santa: 'san', sant: 'san', staz: 'stazione', loc: 'localita', c: 'castel' };
const tokIT = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(x => ABBR[x] || x).filter(x => x && !STOP.has(x));
function makeGeoIT(g) {
  const roads = {}, jun = {}, grid = {};
  for (const k in g.roads) {
    const o = [], v = g.roads[k];
    for (let i = 0, a = 0, b = 0; i < v.length; i += 2) { a += v[i]; b += v[i + 1]; o.push([a / 1000, b / 1000]); }
    roads[k] = o;
  }
  for (const k in g.jun) jun[k] = g.jun[k].map(j => ({ n: j[0], t: tokIT(j[0]), p: [j[1], j[2]], svc: /\b(area|ads|autogrill)\b/i.test(j[0]) }));
  const places = {};
  for (const [n, la, lo, big] of g.places) { const t = tokIT(n); if (t.length) (places[t.join(' ')] = places[t.join(' ')] || []).push({ n, p: [la, lo], big }); }
  return { roads, jun, places, grid };
}
const nearestIT = (pts, p) => { let b = null, d = Infinity; for (const q of pts || []) { const e = distIT(p, q); if (e < d) { d = e; b = q; } } return b ? { p: b, d } : null; };
// wegsleutel die in geo.json staat (SS80racc bestaat soms alleen als SS80)
function roadKeyIT(road, geo) {
  if (geo.roads[road]) return road;
  const base = (road.match(/^[A-Z]+\d+/) || [''])[0];
  return geo.roads[base] ? base : '';
}
// alle kandidaten voor één plaatsaanduiding op één weg, beste eerst
function findIT(label, key, geo) {
  const pts = geo.roads[key], c = [];
  if (!pts) return c;
  // delen: "Allacciamento Milano-Tangenziale Est", "Incrocio Tortona - SS10 Padana Inferiore"
  const parts = [label, ...String(label).split(/\s+-\s*|\s*\/\s*|\s*-\s+|\s*;\s*/)].map(tokIT).filter(t => t.length);
  const full = parts[0] || [];
  for (const j of geo.jun[key] || []) {
    if (j.svc) continue;
    let best = 0;
    for (const a of parts) for (const b of [j.t, ...j.n.split(/\s*[-/;]\s*/).map(tokIT)]) {
      if (!b.length || !b.some(x => /[a-z]{3}/.test(x))) continue;
      const hit = a.filter(x => b.includes(x)).length;
      if (hit === a.length && hit === b.length) best = Math.max(best, 100 + 5 * hit);
      else if (hit && hit === Math.min(a.length, b.length) && a.concat(b).filter(x => !['nord', 'sud', 'est', 'ovest'].includes(x)).length) {
        const extra = Math.max(a.length, b.length) - hit;
        if (a.filter(x => b.includes(x)).some(x => x.length > 3 && !['nord', 'est', 'ovest', 'milano', 'bologna', 'napoli', 'roma', 'tangenziale'].includes(x))) best = Math.max(best, 70 + 5 * hit - 5 * extra);
      }
    }
    if (best) c.push({ p: j.p, s: best });
  }
  // knooppunt met een andere weg: "Allacciamento A7 Milano-Genova", "SS10 Padana Inferiore"
  for (const m of String(label).matchAll(/\b(A|SS|RA)\s?0*(\d{1,3})\s?(bis|ter|dir|var|racc)?\b/gi)) {
    const k2 = roadKeyIT(m[1].toUpperCase() + m[2] + (m[3] || '').toLowerCase(), geo);
    if (!k2 || k2 === key) continue;
    let b = null, d = 900;
    for (const p of geo.roads[k2]) { const q = nearestIT(pts, p); if (q && q.d < d) { d = q.d; b = q.p; } }
    if (b) c.push({ p: b, s: 85 });
  }
  // plaats langs de weg
  const names = [];
  for (const a of parts) for (let n = Math.min(a.length, 4); n > 0; n--) for (let i = 0; i + n <= a.length; i++) names.push([a.slice(i, i + n).join(' '), n, a.length, a === full]);
  for (const [n, len, tot] of names) if (len > 1 || n.length > 3) for (const q of geo.places[n] || []) {
    const r = nearestIT(pts, q.p);
    if (r && r.d < (q.big ? 7000 : 4500)) c.push({ p: r.p, s: 60 + 5 * len - 6 * (tot - len) + (q.big ? 3 : 0) - r.d / 500 });
  }
  return c.sort((a, b) => b.s - a.s).slice(0, 8);
}
// kortste pad over de punten van één weg (de punten staan los, buren liggen < 3 km uit elkaar)
function pathIT(key, a, b, geo) {
  const lim = distIT(a, b), all = geo.roads[key] || [];
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const pts = [a, b, ...all.filter(p => distIT(p, mid) < lim * 0.75 + 4000)];
  const D = pts.map(() => Infinity), prev = [], done = [];
  D[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < pts.length; i++) if (!done[i] && D[i] < Infinity && (u < 0 || D[i] < D[u])) u = i;
    if (u < 0) return null;
    if (u === 1) break;
    done[u] = true;
    for (let i = 0; i < pts.length; i++) if (!done[i]) { const e = distIT(pts[u], pts[i]); if (e < 4000 && D[u] + e * e / 1000 + 1 < D[i]) { D[i] = D[u] + e * e / 1000 + 1; prev[i] = u; } }
  }
  const o = [];
  for (let i = 1; i !== undefined; i = prev[i]) o.unshift(pts[i]);
  return o;
}
const lenIT = l => l.slice(1).reduce((s, p, i) => s + distIT(l[i], p), 0);
// punt op d meter langs een lijn
function alongIT(l, d) {
  for (let i = 1; i < l.length; i++) { const e = distIT(l[i - 1], l[i]); if (d <= e && e) { const f = d / e; return { i, p: [l[i - 1][0] + (l[i][0] - l[i - 1][0]) * f, l[i - 1][1] + (l[i][1] - l[i - 1][1]) * f] }; } d -= e; }
  return { i: l.length, p: l[l.length - 1] };
}
const KIND = '(?:Svincolo|Allacciamento|Incrocio|Barriera|Casello|Bivio|Nodo|Interconnessione|Innesto|Inizio|Fine|Confine|Uscita|Stazione|Galleria|Area|Diramazione)';
// "7,942 km dopo Incrocio Maratea" -> {off: 7942, rel: 'dopo', name: 'Incrocio Maratea'}
function pointIT(s) {
  const m = s.match(/^([\d.,]+) (km|m) (dopo|prima di) (.+)$/);
  return m ? { off: parseFloat(m[1].replace(/\.(?=\d{3})/g, '').replace(',', '.')) * (m[2] === 'km' ? 1000 : 1), rel: m[3], name: m[4].trim() } : { off: 0, rel: '', name: s.trim() };
}
function whereIT(rest, road, geo) {
  let s = rest, dir = '', from = '';
  let m = s.match(/ provenendo da (.+)$/); if (m) { from = m[1].trim(); s = s.slice(0, m.index); }
  m = s.match(/ in direzione (.+)$/); if (m) { dir = m[1].trim(); s = s.slice(0, m.index); }
  const key = roadKeyIT(road, geo);
  const short = n => n.replace(/^(Svincolo|Allacciamento|Incrocio|Interconnessione|Nodo)\s+/i, '').replace(/\s*-\s*Allacciamento.*$/, '').trim();
  let A = null, B = null, phrase = s;
  m = s.match(new RegExp('^(.*?) tra ((?:[\\d.,]+ k?m (?:dopo|prima di) )?.+?) e ((?:[\\d.,]+ k?m (?:dopo|prima di) )?' + KIND + '\\b.*)$')) || s.match(/^(.*?) tra (.+?) e (.+)$/);
  if (m) { phrase = m[1]; A = pointIT(m[2]); B = pointIT(m[3]); }
  else {
    m = s.match(new RegExp('^(.*?) a ((?:[\\d.,]+ k?m (?:dopo|prima di) )?' + KIND + '\\b.*)$')) || s.match(/^(.*?) (?:a|al km|presso) ([A-Z\d].*)$/);
    if (m) { phrase = m[1]; A = pointIT(m[2]); }
  }
  const w = { phrase: phrase.trim(), dir, from, name: '', p: null, line: null, len: 0 };
  if (!A) return w;
  w.name = [short(A.name), B && short(B.name)].filter(Boolean).join(' – ') + (dir ? ` (→ ${short(dir)})` : '');
  if (!key) return w;
  const ca = findIT(A.name, key, geo), cb = B ? findIT(B.name, key, geo) : [];
  if (ca.length && cb.length) {
    // beste paar: hoge scores, en niet onnodig ver uit elkaar (dezelfde plaatsnaam bestaat vaker)
    let best = null;
    for (const a of ca) for (const b of cb) { const d = distIT(a.p, b.p), v = a.s + b.s - d / 2000 - (d < 150 && A.name !== B.name ? 15 : 0); if (!best || v > best.v) best = { v, a: a.p, b: b.p, d }; }
    if (best.d >= 150 && best.d < 150000) {
      let l = pathIT(key, best.a, best.b, geo);
      if (l) {
        const L = lenIT(l);
        const d0 = A.rel === 'dopo' ? A.off : 0, d1 = L - (B.rel === 'prima di' ? B.off : 0);
        if (d0 < d1 && d0 < L) { const x = alongIT(l, d0), y = alongIT(l, Math.max(d1, d0)); l = [x.p, ...l.slice(x.i, y.i), y.p]; }
        w.line = l; w.len = lenIT(l); w.p = alongIT(l, w.len / 2).p;
        return w;
      }
    }
    w.p = best.a;
  } else if (ca.length || cb.length) w.p = (ca[0] || cb[0]).p;
  return w;
}

// ---------- soort melding ----------
const CAUSE = [[/lavori|manutenzione|cantiere/, 'Wegwerkzaamheden'], [/incidente|tamponamento/, 'Ongeval'], [/neve/, 'Sneeuw'], [/ghiaccio/, 'Gladheid'], [/incendio|fumo/, 'Brand op of bij de weg'], [/veicolo.*(avaria|fermo)|mezzo pesante.*avaria/, 'Gestrand voertuig'],
  [/perdita di carico/, 'Verloren lading'], [/frana|smottamento|caduta massi/, 'Aardverschuiving'], [/allagamento|esondazione|alluvione/, 'Overstroming'], [/materiali|ostacol|alber/, 'Voorwerpen op de weg'], [/animali/, 'Dieren op de weg'], [/nebbia|foschia/, 'Mist'], [/chiusura invernale/, 'Winterafsluiting']];
const causeIT = s => { const m = CAUSE.find(c => c[0].test(s)); return m ? m[1] : ''; };
function kindIT(phrase) {
  const s = phrase.toLowerCase(), i = s.indexOf(' causa '), a = i < 0 ? s : s.slice(0, i), cause = causeIT(i < 0 ? '' : s.slice(i));
  const lorry = /mezzi pesanti|veicoli pesanti|autocarri|autotreni|autoarticolati|massa superiore|\btir\b|7,5 ?t/.test(a);
  const night = /notturn/.test(a) ? "Alleen 's nachts" : '';
  const inc = (t, sub) => ({ g: 'inc', t, sub: sub || '', cause: cause === sub ? '' : cause, lorry: false });
  const dicht = (sub, slip) => ({ g: 'inc', t: 'Afsluiting', sub, cause: cause || causeIT(a), com: night, lorry, slip: !!slip });
  if (/\b(riapert|termin|risolt|rimoss|regolare)/.test(a)) return null;
  if (/altezza/.test(a) && /limit|diviet|superiore/.test(a)) return { ...dicht('Hoogtebeperking'), lorry: true };
  if (lorry && /diviet|limit|chius|vietat|interdett/.test(a)) return dicht('Gewichtsbeperking');
  if (/chius|interdett|blocco della circolazione/.test(a) && !/parzialmente apert/.test(a)) {
    if (/corsia|corsie/.test(a)) return /emergenza/.test(a) ? null : dicht('Rijstrook dicht');
    if (/rampa|uscita|entrata|svincolo|nodo|casello|stazione|ingresso/.test(a)) return dicht('Op- of afrit dicht', true);
    if (/area di|parcheggio/.test(a)) return null;
    if (/galleria|traforo|tunnel/.test(a)) return dicht('Tunnel dicht');
    return dicht(/carreggiata/.test(a) ? 'Rijbaan dicht' : 'Weg dicht');
  }
  if (/riduzione di carreggiata|restringimento|senso unico alternato|corsia ridotta/.test(a)) return dicht('Rijstrook dicht');
  if (/\bcod[ae]\b|traffico (bloccato|fermo)|traffico rallentato|rallentament|traffico congestionato/.test(a)) {
    const km = a.match(/(\d+(?:,\d+)?) ?km/);
    return { g: 'file', ty: /bloccato|fermo/.test(a) ? 'Stilstaand verkeer' : /\bcod[ae]\b/.test(a) ? 'File' : 'Langzaam rijdend verkeer', km: km ? parseFloat(km[1].replace(',', '.')) : 0, cause };
  }
  if (/contromano/.test(a)) return inc('Obstakel op de weg', 'Spookrijder');
  if (/incident|tamponamento/.test(a)) return inc('Ongeval');
  if (/veicol\S* .*(avaria|fermo)|mezzo .*(avaria|fermo)|veicolo fermo/.test(a)) return inc('Gestrand voertuig');
  if (/perdita di carico/.test(a)) return inc('Obstakel op de weg', 'Verloren lading');
  if (/animali/.test(a)) return inc('Obstakel op de weg', 'Dieren op de weg');
  if (/pedoni|persone sulla/.test(a)) return inc('Obstakel op de weg', 'Personen op de weg');
  if (/incendio/.test(a)) return inc('Obstakel op de weg', 'Brand op of bij de weg');
  if (/frana|smottamento|caduta massi/.test(a)) return inc('Obstakel op de weg', 'Aardverschuiving');
  if (/allagament|esondazione/.test(a)) return inc('Obstakel op de weg', 'Overstroming');
  if (/materiali|ostacol|alber[oi]|oggett|detriti/.test(a)) return inc('Obstakel op de weg', 'Voorwerpen op de weg');
  return null; // mist, strooiwagens, personeel op de weg, druk verkeer enz.
}

function eventsIT(items, geo, now) {
  const files = [], inc = [], stats = { items: items.length, skipped: 0, planned: 0, noLocation: 0, missed: [], other: {} };
  const seen = new Set();
  for (const it of items) {
    const t = timesIT(it.text);
    if (t.en && t.en <= now) { stats.skipped++; continue; }
    if (t.st && t.st > now + 5 * 60000) { stats.planned++; continue; }
    const w = whereIT(t.rest, it.road, geo), k = kindIT(w.phrase);
    if (!k) { stats.skipped++; const q = w.phrase.toLowerCase().slice(0, 40); stats.other[q] = (stats.other[q] || 0) + 1; continue; }
    if (!w.p) { stats.noLocation++; if (stats.missed.length < 40) stats.missed.push(it.title + ': ' + it.text); continue; }
    const st = isoIT(Math.min(t.st || Infinity, it.first || it.pub)), P = p => [r4(p[0]), r4(p[1])];
    const id = [it.title, w.name, k.g, k.sub || k.ty || k.t].join('|');
    if (seen.has(id)) continue;
    seen.add(id);
    const line = w.line && w.line.map(P);
    if (k.g === 'file') {
      const len = k.km * 1000;
      files.push({ cc: 'IT', road: it.road, name: w.name, delay: len ? Math.round(len * (3.6 / 20 - 3.6 / 80)) : 0, est: true, ...(len ? {} : { nd: true }), len,
        cs: null, ty: k.ty, trend: '', st, ...(k.cause ? { cause: k.cause } : {}), segs: [{ h: k.ty !== 'Langzaam rijdend verkeer', p: line || [P(w.p), P(w.p)] }] });
    } else inc.push({ cc: 'IT', t: k.t, sub: k.sub, cause: k.cause || '', com: k.com || '', lorry: !!k.lorry, st, en: isoIT(t.en), p: P(w.p), line: k.t === 'Afsluiting' ? line : null, road: it.road, name: w.name, both: false, slip: !!k.slip });
  }
  files.sort((a, b) => b.delay - a.delay);
  return { files, inc, stats };
}

// ---------- vrachtwagenparkings ----------
// rows: regels uit de Excel-lijst (kolomletter -> tekst): C naam, D ligging, J aantal plaatsen, N bewaking.
// Alleen parkings waarvan we de plek kunnen vinden: verzorgingsplaats met dezelfde naam op die snelweg, anders de gemeente langs die snelweg.
const LETTERLIJK = [[/autostrada del sole|autosole|milano\s*\/\s*bologna|milano bologna/i, 'A1'], [/G\.?R\.?A\.?\s*-/i, 'A90'], [/roma-? ?fiumicino/i, 'A91'], [/bologna bari/i, 'A14'], [/parma\s*\/\s*la spezia/i, 'A15'], [/milano\s*\/\s*(brescia|venezia|torino)|torino\s*\/\s*milano|venezia\s*\/\s*trieste|trieste\s*\/\s*venezia/i, 'A4'],
  [/milano\s*\/\s*genova/i, 'A7'], [/piacenza\s*\/\s*torino|torino\s*\/\s*alessandria/i, 'A21'], [/savona\s*\/\s*torino/i, 'A6'], [/aosta\s*\/\s*torino/i, 'A5'], [/bologna\s*\/\s*padova/i, 'A13'], [/santhi.\s*\/\s*ivrea|ivrea\s*\/\s*santhi/i, 'A4']];
function parkingsIT(rows, geo) {
  const list = [], missed = [];
  // A22 (Brennero km 0 - Modena km 313): de lijst noemt bijna altijd de kilometer, die rekenen we uit langs de weg
  const a22 = pathIT('A22', nearestIT(geo.roads.A22, [47.007, 11.507]).p, nearestIT(geo.roads.A22, [44.665, 10.86]).p, geo), L22 = a22 ? lenIT(a22) : 0;
  const all = [];
  for (const k in geo.jun) if (k[0] === 'A' || k.startsWith('RA')) for (const j of geo.jun[k]) if (j.svc) all.push({ ...j, k });
  for (const r of rows) {
    const c = x => String(r[x] || '').replace(/\s+/g, ' ').trim();
    const pl = parseInt(c('J'), 10);
    if (!pl || c('C') === 'Nome') continue;
    const D = c('D'), hit = LETTERLIJK.find(l => l[0].test(D));
    const m = D.match(/(?:^|Autostrada |Uscita )A\s?\/?\s?(\d{1,2})\b/);
    let road = m ? 'A' + m[1] : hit ? hit[1] : '';
    if (road === 'A3' && /\((SA|PZ|CS|CZ|RC|VV)\)/.test(D)) road = 'A2';   // A3 Salerno-Reggio Calabria heet nu A2
    if (/mestre/i.test(D)) road = 'A57';
    const nt = tokIT(c('C').replace(/^\W*area di (servizio|sosta)\W*/i, '')), dirs = ['nord', 'sud', 'est', 'ovest', 'interna', 'esterna'];
    const core = nt.filter(x => !dirs.includes(x)), dw = nt.find(x => dirs.includes(x));
    let p = null;
    const km = road === 'A22' && L22 ? D.match(/km\.? ?(\d{1,3}(?:[.,]\d+)?)/i) : null;
    if (km) p = alongIT(a22, Math.min(parseFloat(km[1].replace(',', '.')) / 313, 1) * L22).p;
    if (!p && core.length) {
      const q = all.filter(j => (!road || j.k === road) && core.every(x => j.t.includes(x)));
      const one = q.find(j => dw && j.t.includes(dw)) || q[0];
      if (one && (road || q.every(j => distIT(j.p, one.p) < 3000))) { p = one.p; road = road || one.k; }
    }
    if (!p && road && geo.roads[road]) {
      const q = D.match(/\d{4,5} (.+?)(?: - .*| – .*)? ?\(/), names = q ? [q[1], ...q[1].split(/[-/]| di /)] : [];
      for (const n of names.length ? names : [core.join(' ')]) { const f = findIT(n, road, geo)[0]; if (f && f.s > 50) { p = f.p; break; } }
    }
    if (!p) { missed.push(c('C') + ' | ' + D); continue; }
    const name = c('C').replace(/^area di (servizio|sosta)\s*-?\s*/i, '').replace(/([A-ZÀ-Ú])([A-ZÀ-Ú']+)/g, (x, a, b) => a + b.toLowerCase());
    list.push({ cc: 'IT', id: 'it' + list.length, name, road: road || '', pl, vl: 0, guarded: c('N') === 'SI', p: [r4(p[0]), r4(p[1])] });
  }
  return { list, missed };
}

// ---------- rijverbod ----------
// Vrachtwagens > 7,5 t (toegestane maximummassa) buiten de bebouwde kom, volgens het jaarlijkse besluit van het ministerie (MIT).
// NIEUW JAAR? Het besluit komt halverwege december ("calendario divieti di circolazione mezzi pesanti", mit.gov.it).
// 2027: DM 282 van 11 december 2026, bijlage A. Alle zondagen: 09-22, juni t/m september 07-22. Hieronder de overige dagen.
const BAN_DAYS = {
  2026: { '12-25': [9, 22], '12-26': [9, 22] },  // laatste week van DM 325 van 12 december 2025
  2027: {
    '01-01': [9, 22], '01-06': [9, 22], '03-26': [14, 22], '03-27': [9, 16], '03-29': [9, 22], '03-30': [9, 14],
    '05-01': [9, 22], '05-29': [9, 14], '06-02': [7, 22], '07-10': [8, 14], '07-17': [8, 16], '07-23': [16, 22], '07-24': [8, 16], '07-30': [16, 22], '07-31': [8, 16],
    '08-06': [16, 22], '08-07': [8, 22], '08-13': [16, 22], '08-14': [8, 22], '08-21': [8, 16], '08-28': [8, 16],
    '10-02': [9, 14], '10-04': [9, 22], '10-30': [9, 14], '11-01': [9, 22], '12-04': [9, 14], '12-08': [9, 22], '12-23': [16, 22], '12-25': [9, 22]
  }
};
function banDaysIT(y) {
  const out = [], ex = BAN_DAYS[y];
  if (!ex) return out;
  for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 864e5) {
    const d = new Date(t), m = d.getUTCMonth() + 1, k = d.toISOString().slice(5, 10);
    const h = ex[k] || (d.getUTCDay() === 0 ? [m >= 6 && m <= 9 ? 7 : 9, 22] : null);
    if (h) out.push({ st: romeUTC(y, m, d.getUTCDate(), h[0]), en: romeUTC(y, m, d.getUTCDate(), h[1]) });
  }
  return out;
}
function banIT(now) {
  const per = Object.keys(BAN_DAYS).flatMap(y => banDaysIT(+y)), f = p => p && { k: '', st: isoIT(p.st), en: isoIT(p.en) };
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: f(per.find(p => p.st > now)), last: isoIT(per[per.length - 1].en) };
}

if (typeof module !== 'undefined') module.exports = { parseIT, mergeIT, timesIT, makeGeoIT, whereIT, kindIT, eventsIT, parkingsIT, banIT, banDaysIT, roadIT };
