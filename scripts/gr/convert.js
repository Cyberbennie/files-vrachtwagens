// Griekenland: zet de open gegevens van data.nap.gov.gr om naar dezelfde vorm als de andere landen.
//
// trafficGR(xml, punten, now)  -> {files, stats}   files op de ring van Athene (A6, A62, A65) uit de meetpunten van Attiki Odos, elke minuut
// messagesGR(csv, a3, now)     -> {inc, stats}     meldingen op de borden boven de A1, A3 (E65) en A5 van Hellastron, ongeveer elk kwartier
// banGR(now)                   -> {now, next}      rijverboden boven 3,5 t
//
// - Files: Attiki Odos geeft snelheid en bezetting per meetpunt, geen files. Minuutcijfers springen, dus een file telt pas als minstens
//   twee meetpunten naast elkaar hoogstens 45 km/u meten én de lus minstens 15% van de tijd bezet is. Snelheid 0 = geen auto gemeten.
//   Vertraging = extra tijd ten opzichte van 80 km/u (trekker met oplegger), dus een schatting (est: true).
// - Borden: de plek is die van het bord; wat er aan de hand is, ligt vaak een paar km verder (staat in de tekst). Wensen en tips
//   ("Goed nieuwjaar", "Houd afstand") laten we weg: alleen teksten die we herkennen (SOORT) worden een melding.
// - PERIODES: het ministerie stelt de rijverboden per jaar vast. Het besluit voor 2026 (Δ30/Δ5α/27316/2026, ΦΕΚ B' 912 van 18-2-2026) loopt
//   tot en met 6-1-2027. Het besluit voor 2027 is op 2-1-2027 nog niet gevonden: daarna hier aanvullen. De tijden van 2026 staan als tekst in site/i18n.js.
const HOUR = 3600e3;
// [dag, van, tot, richting] in Griekse tijd; out = de grote steden uit, in = terug
const PERIODES = [
  ['2027-01-01', 16, 22, 'out'],
  ['2027-01-03', 15, 21, 'in'],
  ['2027-01-06', 15, 21, 'in'],
];
const isoGR = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
const r4GR = x => Math.round(x * 1e4) / 1e4;

// dag + uur in Griekse tijd -> UTC in ms (zomertijd van de laatste zondag van maart tot de laatste van oktober)
function athensUTC(dag, h) {
  const d = Date.parse(dag), y = new Date(d).getUTCFullYear(), lastSun = mo => Date.UTC(y, mo, 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay()), t = d + h * HOUR;
  return t - (t >= lastSun(2) + 3 * HOUR && t < lastSun(9) + 4 * HOUR ? 3 : 2) * HOUR;
}
function banGR(now, periodes = PERIODES) {
  const per = periodes.map(([d, a, b, k]) => ({ k, st: athensUTC(d, a), en: athensUTC(d, b) })).sort((a, b) => a.st - b.st), f = p => ({ k: p.k, st: isoGR(p.st), en: isoGR(p.en) });
  const next = per.find(p => p.st > now);
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: next ? f(next) : null };
}

const SLOW_GR = 45, OCC_GR = 15, FREE_GR = 80, GAP_GR = 2;
function trafficGR(xml, punten, now) {
  now = now || Date.now();
  const meas = new Map(), stats = { sites: punten.vds.length, used: 0, newest: 0 }, files = [], by = {};
  for (const m of String(xml).matchAll(/<vdsData ([^>]*)\/?>/g)) {
    const a = Object.fromEntries([...m[1].matchAll(/(\w+)="([^"]*)"/g)].map(x => [x[1], x[2]])), d = /^(\d{4}-\d\d-\d\d)T(\d\d):(\d\d)/.exec(a.timestamp || '');
    if (!d) continue;
    const t = athensUTC(d[1], +d[2] + d[3] / 60);
    if (t > now + 5 * 60e3 || now - t > 15 * 60e3) continue;
    meas.set(+a.unitID, { v: +a.speed, occ: +a.occupancy, t });
  }
  for (const [id, baan, km, lat, lon, kn] of punten.vds) {
    const m = meas.get(id);
    if (!m) continue;
    stats.newest = Math.max(stats.newest, m.t);
    if (!(m.v > 0)) continue;
    stats.used++;
    (by[baan] = by[baan] || []).push({ km, p: [r4GR(lat), r4GR(lon)], kn, ...m });
  }
  for (const [baan, l] of Object.entries(by)) {
    const [road, to] = punten.baan[baan], runs = [];
    l.sort((a, b) => a.km - b.km);
    let run = [];
    for (const q of l) {
      const slow = q.v <= SLOW_GR && q.occ >= OCC_GR;
      if (run.length && (!slow || q.km - run[run.length - 1].km > GAP_GR)) { runs.push(run); run = []; }
      if (slow) run.push(q);
    }
    runs.push(run);
    for (const r of runs) {
      if (r.length < 2) continue;
      if (to === 'Elefsina') r.reverse(); // de kilometers lopen op richting het vliegveld
      let len = 0, delay = 0;
      for (let i = 1; i < r.length; i++) { const d = Math.abs(r[i].km - r[i - 1].km), v = (r[i].v + r[i - 1].v) / 2; len += d; delay += d * 3600 * (1 / v - 1 / FREE_GR); }
      if (len < 0.3 || delay < 30) continue;
      const cs = Math.round(r.reduce((s, x) => s + x.v, 0) / r.length), a = r[0].kn, b = r[r.length - 1].kn;
      files.push({ cc: 'GR', road, name: (a === b ? a : a + ' – ' + b) + (to ? ' → ' + to : ''), delay: Math.round(delay), est: true, len: Math.round(len * 1000), cs, ty: cs < 15 ? 'Stilstaand verkeer' : 'Langzaam rijdend verkeer', trend: '',
        st: isoGR(Math.max(...r.map(x => x.t))), segs: [{ h: cs < 20, p: r.map(x => x.p) }] });
    }
  }
  return { files: files.sort((a, b) => b.delay - a.delay), stats };
}

// Latijnse letters die op Griekse lijken (ΑΚΙΝΗΤΟΠΟΙΗMENO), accenten en leestekens gelijktrekken; spaties eromheen, zodat ' ΕΡΓΑ ' een heel woord is
const LOOK = { A: 'Α', B: 'Β', E: 'Ε', Z: 'Ζ', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ', N: 'Ν', O: 'Ο', P: 'Ρ', T: 'Τ', Y: 'Υ', X: 'Χ' };
function normGR(s) {
  s = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  // per woord: alleen als er ook Griekse letters in staan; een Engels woord blijft Engels
  s = s.replace(/[A-ZΑ-Ω]+/g, w => /[Α-Ω]/.test(w) && /[A-Z]/.test(w) ? w.replace(/[A-Z]/g, c => LOOK[c] || c) : w);
  return ' ' + s.replace(/Λ\. ?Ε\. ?Α\.?/g, 'ΛΕΑ').replace(/[.,!:;\s]+/g, ' ').trim() + ' ';
}
const DAG = 24, MAAND = 30 * 24;
// [herkennen, soort, onderwerp, hoeveel uur oud mag de tekst zijn]
const SOORT = [
  [/ ΑΤΥΧΗΜΑ/, 'Ongeval', '', DAG],
  [/ΑΚΙΝΗΤΟΠΟΙΗΜΕΝΟ ΦΟΡΤΗΓΟ/, 'Gestrand voertuig', 'Vrachtwagen met pech', DAG],
  [/ΑΚΙΝΗΤΟΠΟΙΗΜΕΝ/, 'Gestrand voertuig', 'Voertuig met pech', DAG],
  [/ ΖΩ(?:Ο|Α) /, 'Obstakel op de weg', 'Dieren op de weg', DAG],
  [/ (?:ΕΜΠΟΔΙ|ΑΝΤΙΚΕΙΜΕΝ)/, 'Obstakel op de weg', 'Voorwerpen op de weg', DAG],
  [/^(?!.*ΚΙΝΔΥΝΟΣ).* ΠΥΡΚΑΓΙΑ /, 'Obstakel op de weg', 'Brand op of bij de weg', DAG],
  [/ ΔΙΑΚΟΠΗ ΚΥΚΛΟΦΟΡΙΑΣ | ΚΛΕΙΣΤ(?:ΟΣ|Η) (?:Ο |Η )?(?:ΔΡΟΜΟΣ|ΟΔΟΣ|ΑΥΤΟΚΙΝΗΤΟΔΡΟΜΟΣ) | (?:ΔΡΟΜΟΣ|ΟΔΟΣ|ΑΥΤΟΚΙΝΗΤΟΔΡΟΜΟΣ) ΚΛΕΙΣΤ(?:ΟΣ|Η) /, 'Afsluiting', 'Weg dicht', MAAND],
  [/ ΠΑΡΑΚΑΜΨΗ (?:\S+ )?ΛΩΡΙΔ| ΚΙΝΗΣΗ ΣΕ (?:ΜΙΑ|ΔΥΟ|\d) ΛΩΡΙΔ| ΚΛΕΙΣΤ(?:Η|ΕΣ) (?:\S+ ){0,2}ΛΩΡΙΔ| ΛΩΡΙΔ(?:Α|ΕΣ) (?:\S+ )?ΚΛΕΙΣΤ/, 'Afsluiting', 'Rijstrook dicht', MAAND],
  [/ ΕΡΓ(?:Α|ΩΝ|ΑΣΙΕΣ|ΑΣΙΩΝ) /, 'Afsluiting', 'Wegwerkzaamheden', MAAND],
  [/ (?:ΟΥΡΑ|ΟΥΡΕΣ|ΑΥΞΗΜΕΝΗ ΚΙΝΗΣΗ|ΚΥΚΛΟΦΟΡΙΑΚΗ ΣΥΜΦΟΡΗΣΗ|ΚΑΘΥΣΤΕΡΗΣ\S*) /, 'File / stilstaand verkeer', 'Langzaam rijdend verkeer', 6],
  [/ ΑΛΥΣΙΔ\S* /, 'Obstakel op de weg', 'Sneeuwkettingen verplicht', DAG, / ΥΠΟΧΡΕΩΤΙΚ/],
  [/ (?:ΧΙΟΝΙ?|ΧΙΟΝΟΠΤΩΣ\S*|ΧΙΟΝΟΠΤΩΣΗ) /, 'Obstakel op de weg', 'Sneeuw', DAG],
  [/ (?:ΠΑΓΕΤΟΣ|ΠΑΓΟΣ|ΟΛΙΣΘΗΡ\S*) /, 'Obstakel op de weg', 'Gladheid', DAG],
  [/ ΟΜΙΧΛΗ /, 'Obstakel op de weg', 'Mist', DAG],
  [/ (?:ΑΝΕΜΟΙ|ΑΝΕΜΟΣ) /, 'Obstakel op de weg', 'Harde wind', DAG],
];
const ROAD_GR = { 1: 'A1', 5: 'A5' }, TO_GR = { ΑΘΗΝΑ: 'Athens', ΘΕΣΣΑΛΟΝΙΚΗ: 'Thessaloniki', ΙΩΑΝΝΙΝΑ: 'Ioannina', ΑΝΤΙΡΡΙΟ: 'Antirrio' }, UP_GR = ['Thessaloniki', 'Ioannina', 'Egnatia'];
const stampGR = s => { const m = /(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)/.exec(s || ''); return m ? athensUTC(`${m[1]}-${m[2]}-${m[3]}`, +m[4] + m[5] / 60) : NaN; };
const dayGR = t => new Date(t).toLocaleDateString('sv', { timeZone: 'Europe/Athens' });

// plek op de A3 uit de kilometer: tussen de twee dichtstbijzijnde bekende punten
function spotA3(a3, km) {
  for (let i = 1; i < a3.length; i++) {
    const [k0, la0, lo0] = a3[i - 1], [k1, la1, lo1] = a3[i];
    if (km >= k0 && km <= k1) { const f = (km - k0) / (k1 - k0); return [r4GR(la0 + f * (la1 - la0)), r4GR(lo0 + f * (lo1 - lo0))]; }
  }
  return null;
}

// een tekst van het bord -> {t, sub, ...} of null
function textGR(lines, posted, now) {
  const s = normGR(lines.join(' ')), age = (now - posted) / HOUR;
  if (/ ΚΥΚΛΟΦΟΡΙΑΣ .*ΦΟΡΤΗΓ| ΦΟΡΤΗΓ.* ΑΠΑΓΟΡΕΥ/.test(s) && / ΑΠΑΓΟΡΕΥ/.test(s) && !/ΠΡΟΣΠΕΡΑΣ/.test(s)) {
    // het rijverbod van een dag; blijft soms nog dagen op het bord staan
    const u = /(\d\d?):(\d\d) ?- ?(\d\d?):(\d\d)/.exec(lines.join(' '));
    if (dayGR(posted) !== dayGR(now) || (u && now >= athensUTC(dayGR(now), +u[3] + u[4] / 60))) return null;
    return { t: 'Afsluiting', sub: 'Verboden voor vrachtwagens', lorry: true };
  }
  if (/ (?:ΟΔΗΓΩ|ΜΗΝ ΟΔΗΓΕΙΤΕ|ΤΗΡΩ|ΤΗΡΕΙΤΕ) /.test(s)) return null; // rijtips
  for (const [re, t, sub, max, ook] of SOORT) if (re.test(s) && (!ook || ook.test(s))) return age > max ? null : { t, sub, lorry: false };
  return null;
}

function messagesGR(csv, a3, now) {
  now = now || Date.now();
  const rows = String(csv).replace(/^\uFEFF/, '').split(/\r?\n/).filter(Boolean).map(l => l.split(';')), last = {}, inc = [], stats = { signs: 0, newest: 0, unknown: [] };
  // het bestand heeft de laatste twee standen: per beheerder alleen de nieuwste
  for (const r of rows) { const t = stampGR(r[1]); if (t <= now + 10 * 60e3) last[r[0]] = Math.max(last[r[0]] || 0, t); }
  for (const r of rows) {
    const t = stampGR(r[1]), posted = stampGR(r[3]);
    if (t !== last[r[0]] || now - t > 90 * 60e3 || !posted || /\.old$/i.test(r[2])) continue;
    stats.signs++; stats.newest = Math.max(stats.newest, t);
    let road, to, km, p;
    const e65 = /-([ΕΛEL])\((\d+(?:\.\d+)?)\)/.exec(r[2]);
    if (/Ε65|E65/.test(r[0]) && e65) { road = 'A3'; to = /[ΕE]/.test(e65[1]) ? 'Egnatia' : 'Lamia'; km = +e65[2]; p = spotA3(a3, km); }
    else {
      road = ROAD_GR[(/[AΑ](\d)\s*$/.exec(r[21] || '') || [])[1]]; to = TO_GR[normGR(r[22]).trim()] || '';
      const m = /^(\d+)\+(\d+)/.exec(r[20] || ''); km = m ? +m[1] + m[2] / 1000 : null;
      p = [r[23], r[24]].map(x => r4GR(parseFloat(String(x || '').replace(/[<>]/g, ''))));
    }
    if (!road || !p || !(p[0] > 34.5 && p[0] < 42 && p[1] > 19 && p[1] < 29)) continue;
    // twee teksten om en om; de tweede is meestal dezelfde in het Engels en gaat dan mee als uitleg
    const a = r.slice(4, 8).map(x => x.trim()).filter(Boolean), b = r.slice(12, 16).map(x => x.trim()).filter(Boolean), eng = b.length && !/[Α-Ω]{4,}/.test(normGR(b.join(' ')));
    for (const [lines, extra] of eng ? [[a, b]] : [[a, []], [b, []]]) {
      if (!lines.length) continue;
      const hit = textGR(lines, posted, now);
      if (!hit) { if (!/ΚΑΛΗ ΧΡΟΝΙΑ|ΤΑΞΙΔΙΑ|ΑΠΟΣΤΑΣ|ΟΔΗΓ|ΠΛΗΡΩΜΗΣ|ΣΗΜΑΝΣΗ|DISTANCE|ΑΠΑΓΟΡΕΥ.*ΦΟΡΤΗΓ/.test(normGR(lines.join(' ')))) stats.unknown.push(lines.join(' ')); continue; }
      const s = normGR(lines.join(' ')), n = / ΣΕ (\d+) ?ΧΛΜ /.exec(s), det = lines.join(' ') + (extra.length ? ' / ' + extra.join(' ') : '');
      const at = km == null ? null : km + (n ? +n[1] : 0) * (UP_GR.includes(to) ? 1 : -1);
      // dezelfde gebeurtenis staat op meer borden: het bord dat er het dichtst bij staat blijft
      const old = inc.findIndex(o => o.road === road && o.to === to && o.sub === hit.sub && (o.det === det || (o.at != null && at != null && Math.abs(o.at - at) <= 3)));
      const rec = { cc: 'GR', road, name: [km == null ? '' : 'km ' + Math.round(km), to].filter(Boolean).join(' → '), ...hit, cause: '', com: '', st: isoGR(posted), en: '', p, line: null, both: false, slip: false,
        ev: /ΛΕΑ (?:ΕΙΝΑΙ )?ΚΛΕΙΣΤΗ|ΚΛΕΙΣΤΗ (?:Η )?ΛΕΑ/.test(s) ? ['Vluchtstrook dicht'] : [], det, to, at, n: n ? +n[1] : 0 };
      if (old < 0) inc.push(rec); else if (rec.n < inc[old].n) inc[old] = rec;
    }
  }
  return { inc: inc.map(({ to, at, n, ...x }) => x), stats };
}

if (typeof module !== 'undefined') module.exports = { trafficGR, messagesGR, banGR, athensUTC, normGR, textGR, PERIODES };
