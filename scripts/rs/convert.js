// Servië: meldingen van wegbeheerder Putevi Srbije (werk, afsluitingen, aardverschuivingen, verboden voor vrachtwagens) omzetten naar data-rs.json.
// Bron: het tekstbestand achter hun kaart https://www.putevi-srbije.rs/stanje/mapa_radova_1.html. Per regel, met tabs: plek, titel ("RADOVI: 28.12.2026. ..."), tekst.
// De bron meldt geen files en geen ongevallen. Voorwaarde op hun site: bij gebruik de bron noemen ("Putevi Srbije" d.o.o.).
//
// itemsRS(tekst) -> [{x, y, title, text}]     buildRS(items, wegen, nowMs) -> {inc, stats}     wegen = wegen.json (maak-wegen.py)
const DAY = 864e5;
// plek op het plaatje van de bron -> [lat, lon]; zo berekend dat meldingen op de weg met hun nummer vallen (uitleg in maak-wegen.py)
const RASTER = { lat: [4.1099705e-6, 5.8584044e-4, 46.274761], lon: [8.1555586e-4, -4.7384278e-6, 18.407327] };
const placeRS = (x, y) => [RASTER.lat, RASTER.lon].map(([a, b, c]) => +(a * x + b * y + c).toFixed(5));

// in de bron staan Cyrillische letters die er precies zo uitzien als Latijnse ("rаdovi" met een Cyrillische a)
const LOOK = Object.fromEntries([...'аеорсхјкАЕОРСХЈКМТНВ'].map((c, i) => [c, 'aeopcxjkAEOPCXJKMTHB'[i]]));
const tidy = s => s.replace(/[\u0400-\u04ff]/g, c => LOOK[c] || c).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[^\S\n]+/g, ' ').replace(/\s*\n\s*/g, '\n').trim();

function itemsRS(txt) {
  const out = [], lines = txt.replace(/^\uFEFF/, '').split(/\r?\n/);
  if (!/^point\ttitle\tdescription/.test(lines[0])) throw new Error('onbekende opbouw van het bestand');
  for (const l of lines.slice(1)) {
    const c = l.split('\t'), [y, x] = (c[0] || '').split(',').map(Number);
    if (c.length > 2 && isFinite(x) && isFinite(y)) out.push({ x, y, title: tidy(c[1]).replace(/\n/g, ' '), text: tidy(c[2]) });
  }
  return out;
}

// dag in Servië (zelfde tijd als Nederland) -> ISO; end = het einde van die dag
function dayRS([, d, m, y], end) {
  const t = Date.UTC(+y, m - 1, +d + (end ? 1 : 0)), last = mo => Date.UTC(+y, mo, 31 - new Date(Date.UTC(+y, mo, 31)).getUTCDay());
  return new Date(t - (t > last(2) && t <= last(9) ? 2 : 1) * 36e5).toISOString().replace('.000', '');
}
const DATE = '(\\d{1,2})\\.\\s?(\\d{1,2})\\.\\s?(20\\d\\d)';

// "I A reda broj 1" -> A1, "I M reda broj 7" -> M7 (autoweg), "I B reda broj 21" -> 21, "II A reda broj 130" -> 130
const ROAD = /\b(II?)\s?([ABM])?[\s-]*(?:reda?\b)?\s*(?:broj)?\s*(\d{1,3})\b/;
function roadRS(s) {
  const m = s.match(ROAD);
  return m ? { road: (m[1] === 'I' && /[AM]/.test(m[2] || '') ? m[2] : '') + m[3], main: m[1] === 'I', end: m.index + m[0].length } : null;
}

// dichtstbijzijnde punt op de weg met dit nummer, als die binnen 3,5 km ligt
function snapRS(p, lines) {
  const k = Math.cos(p[0] * Math.PI / 180), R = 111320;
  let best = null, bd = 3500;
  for (const l of lines || []) for (let i = 0; i + 3 < l.length; i += 2) {
    const [ay, ax, by, bx] = [l[i] / 1e4, l[i + 1] / 1e4, l[i + 2] / 1e4, l[i + 3] / 1e4], dx = (bx - ax) * k, dy = by - ay;
    const f = Math.max(0, Math.min(1, (((p[1] - ax) * k) * dx + (p[0] - ay) * dy) / (dx * dx + dy * dy || 1))), q = [ay + f * (by - ay), ax + f * (bx - ax)];
    const d = Math.hypot((q[1] - p[1]) * k, q[0] - p[0]) * R;
    if (d < bd) { bd = d; best = q.map(v => +v.toFixed(5)); }
  }
  return best;
}

// vaste beleefdheidszinnen weg, en niet langer dan nodig
function detRS(s) {
  const t = s.split('\n').flatMap(l => l.split(/(?<=[a-zčćšđž)]\.) ?(?=[A-ZČĆŠĐŽ])/)).filter(z => z.trim() && !/^(?:Molimo|Radovi (?:će biti|su) obezbeđeni|Most će biti obezbeđen|Javnost će biti)/i.test(z.trim())).join(' ').trim();
  return t.length > 700 ? t.slice(0, 700).replace(/\s\S*$/, '') + ' …' : t;
}

function buildRS(items, roads, now) {
  const inc = [], stats = { items: items.length, skipped: 0, unknown: [] };
  for (const { x, y, title, text } of items) {
    const m = title.match(/^([A-ZČĆŠĐŽ/ ]+):\s*/), type = m ? m[1].trim() : '', t0 = title.slice(m ? m[0].length : 0), d0 = t0.match(new RegExp('^' + DATE + '\\.?\\s*'));
    const head = t0.slice(d0 ? d0[0].length : 0), from = text.match(new RegExp('^Od ' + DATE, 'i')), ends = [...text.matchAll(new RegExp('\\bdo ' + DATE, 'gi'))].map(e => dayRS(e, true)).sort();
    const st = from ? dayRS(from) : d0 ? dayRS(d0) : '', en = ends.pop() || '';
    // nog niet begonnen, al voorbij, of een bericht dat een weg juist open gaat
    if (Date.parse(st) > now || Date.parse(en) <= now || /PUŠTANJE U SAOBRAĆAJ/i.test(head)) { stats.skipped++; continue; }
    const inHead = roadRS(head), p = placeRS(x, y);
    // staat het nummer alleen in de tekst, dan kan het ook van een omleiding zijn: alleen gebruiken als de plek erop ligt
    const r0 = inHead || roadRS(text), snap = r0 && snapRS(p, roads[r0.road]), r = inHead || snap ? r0 : null;
    // de rest van de titel na het wegnummer is de plaats: "Kosjerić - Kaona"
    const name = (inHead ? head.slice(inHead.end) : head.split(',').pop()).replace(/^Izmena režima saobraćaja (?:na|u) /i, '').replace(/^\s*i\s+II?\s?[AB]\s.*?broj \d+/, '').replace(/^[\s,–-]*(?:na )?(?:deonic[aie]|delu)?\s*/i, '').replace(/\s*[,(]?\s*(?:GP|granični prelaz) /i, ' ').replace(/\s+/g, ' ').replace(/^[\s,–-]+|[\s,–-]+$/g, '');
    const o = { cc: 'RS', road: r ? r.road : '', name: name.length > 90 ? name.slice(0, 90).replace(/\s\S*$/, '') + ' …' : name, t: 'Afsluiting', sub: '', cause: '', com: '', lorry: false, st, en, p: snap || p, line: null,
      both: false, slip: false, ev: [], ...(r && r.main ? {} : { hw: false }), det: detRS(text) };
    const turns = /naizmeničn/i.test(text), slide = /klizišt|odron/i.test(title + text), lights = /semafor|svetlosn/i.test(text);
    if (type === 'ZABRANE') {
      const w = (head + '\n' + text).match(/(?:preko|već[ae]\s+od|prelazi)\s+(\d{1,2}(?:,\d)?)\s?t(?:on|\b)/i);
      Object.assign(o, { lorry: true, sub: w ? 'Gewichtsbeperking' : /zabran|obustav/i.test(head + text) ? 'Verboden voor vrachtwagens' : 'Verkeersmelding', ev: w ? [`max. ${w[1]} t`] : [] });
    } else if (type === 'OBUSTAVE') {
      // met om en om rijden kun je er toch langs (tijdelijke omleiding naast de brug)
      o.sub = turns ? 'Wegwerkzaamheden' : /u smeru/i.test(head) ? 'Rijbaan dicht' : 'Weg dicht';
      if (!turns) o.cause = slide ? 'Aardverschuiving' : /\brad(?:ov|ova)/i.test(text) ? 'Wegwerkzaamheden' : '';
    } else if (type.startsWith('ODRONI')) Object.assign(o, { t: 'Obstakel op de weg', cause: 'Aardverschuiving' });
    else if (type === 'RADOVI') o.sub = 'Wegwerkzaamheden';
    else { Object.assign(o, { t: 'Obstakel op de weg', sub: 'Verkeersmelding' }); stats.unknown.push(type || title.slice(0, 40)); }
    if (!o.lorry && turns) o.ev.push('Om en om rijden');
    if (!o.lorry && lights) o.ev.push('Tijdelijk verkeerslicht');
    if (!o.lorry && /zaustavn[aeu] (?:saobraćajn[aeu] )?trak/i.test(text)) o.ev.push('Vluchtstrook dicht');
    inc.push(o);
  }
  return { inc, stats };
}

module.exports = { itemsRS, buildRS, placeRS, roadRS };
