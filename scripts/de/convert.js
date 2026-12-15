// Zet de gegevens van de Autobahn API (Die Autobahn GmbH des Bundes) om naar dezelfde vorm als data-nl.json.
// Werkt in Node en in de browser: computeDE({warning: [...], closure: [...]}, nowMs)
// Soorten krijgen dezelfde (Nederlandse) namen als bij NDW, zodat de vertalingen in site/i18n.js ze herkennen.
// Vaste Duitse onderdelen worden apart gezet zodat de site ze kan vertalen (site/meldingen.js):
//   ev   = korte meldingen ("Fahrstreifen gesperrt", "Lkw beteiligt"), work = soort werk (Nederlandse sleutel),
//   maxw = maximale breedte, proj = naam van het project (blijft Duits), det = toelichting/omleiding (blijft Duits).
// Tijdvakken en "Von ... nach ..."-routebeschrijvingen gaan eruit: die staan al in st/en en in de naam.
function computeDE(R, now) {
  now = now || Date.now();
  const r4 = x => Math.round(x * 1e4) / 1e4;
  const dist = (a, b) => { const dx = (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, dy = (a[0] - b[0]) * 110540; return Math.hypot(dx, dy); };
  const simp = (pts, n) => { if (pts.length <= n) return pts; const out = []; for (let i = 0; i < n; i++) out.push(pts[Math.round(i * (pts.length - 1) / (n - 1))]); return out; };
  const line = it => ((it.geometry && it.geometry.coordinates) || []).map(c => [+c[1], +c[0]]).filter(p => isFinite(p[0]) && isFinite(p[1]));
  const lenOf = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; };
  const P = p => [r4(p[0]), r4(p[1])];
  const point = it => it.coordinate ? [+it.coordinate.lat, +it.coordinate.long] : null;
  const roadOf = t => (String(t || '').match(/^\s*(A\s?\d+[a-z]?)/) || [])[1]?.replace(/\s/g, '') || '';
  const nameOf = it => {
    const t = String(it.title || '').replace(/^\s*A\s?\d+[a-z]?\s*\|\s*/, '').trim();
    const s = String(it.subtitle || '').trim().replace(/\s*->\s*/g, ' → ');
    return s ? (/^\(.*\)$/.test(s) ? `${t} ${s}` : `${t} (${s})`) : t;
  };
  const desc = it => (it.description || []).map(s => String(s).trim());
  // "Beginn: 18.12.26 um 22:00 Uhr" (Duitse tijd) -> ISO-tijd in UTC
  function berlin(d, m, y, hh, mm) {
    const utcGuess = Date.UTC(y, m - 1, d, hh - 1, mm);
    // zomertijd (CEST) van laatste zondag maart 01:00 UTC tot laatste zondag oktober 01:00 UTC
    const lastSun = mon => { const t = new Date(Date.UTC(y, mon + 1, 0)); return Date.UTC(y, mon, t.getUTCDate() - t.getUTCDay(), 1); };
    const dst = utcGuess - 3600000 >= lastSun(2) && utcGuess - 3600000 < lastSun(9);
    return new Date(utcGuess - (dst ? 3600000 : 0)).toISOString().replace('.000', '');
  }
  function when(lines, word) {
    for (const l of lines) {
      const m = l.match(new RegExp('^' + word + ':\\s*(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2,4})(?:\\s*um\\s*(\\d{1,2}):(\\d{2}))?'));
      if (m) { let y = +m[3]; if (y < 100) y += 2000; return berlin(+m[1], +m[2], y, +(m[4] || 0), +(m[5] || 0)); }
    }
    return '';
  }
  // tijdvakken als "14.12.26 von 09:00 bis 16:00 Uhr" of "16.12.26 22:00 bis zum 17.12.26 05:00 Uhr"
  function windows(lines) {
    const out = [], y = v => (+v < 100 ? 2000 + +v : +v);
    const D = '(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2,4})', T = '(\\d{1,2}):(\\d{2})';
    const a = new RegExp(D + '\\s+von\\s+' + T + '\\s+bis\\s+' + T, 'g');
    const b = new RegExp(D + ',?\\s+' + T + '(?:\\s*Uhr)?\\s+bis\\s+(?:zum\\s+)?' + D + ',?\\s+' + T, 'g');
    for (const l of lines) {
      if (/^(Beginn|Ende)/.test(l)) continue;
      let m;
      while ((m = a.exec(l))) {
        const st = berlin(+m[1], +m[2], y(m[3]), +m[4], +m[5]);
        let en = berlin(+m[1], +m[2], y(m[3]), +m[6], +m[7]);
        if (en <= st) en = new Date(Date.parse(en) + 86400000).toISOString().replace('.000', '');
        out.push([st, en]);
      }
      while ((m = b.exec(l))) out.push([berlin(+m[1], +m[2], y(m[3]), +m[4], +m[5]), berlin(+m[6], +m[7], y(m[8]), +m[9], +m[10])]);
    }
    return out;
  }
  const startOf = it => { const s = String(it.startTimestamp || ''); const d = Date.parse(s); return isFinite(d) ? new Date(d).toISOString().replace('.000', '') : when(desc(it), 'Beginn'); };
  // regels als "- Unfall" onder "Ereignismeldung:"
  const events = lines => lines.filter(l => /^- /.test(l)).map(l => l.slice(2).trim());
  const LORRY = /\b(Lkw|LKW|Schwerlast|Schwerverkehr|Gesamtgewicht|Fahrzeuge über \d)/;

  // soort werk herkennen aan woorden in de projectnaam; de sleutel is Nederlands en wordt op de site vertaald
  const WORK = [
    [/Unfallfolgen|Schutzplankenrep/i, 'Herstel na ongeval'],
    [/Grünpflege|Gehölz|Mäharbeit/i, 'Groenonderhoud'],
    [/Schutzeinrichtung|Anprallschutz|Schutzplanke/i, 'Werk aan vangrails'],
    [/Lärmschutz/i, 'Bouw geluidsscherm'],
    [/\bGST\b|Schwertransport|Windpark|\bWP\b/, 'Exceptioneel transport'],
    [/Tunnel/i, 'Werk aan tunnel'],
    [/(Ersatz)?neubau.*(Brücke|BW\b|Bauwerk|Querung)|(Brücke|BW\b|Bauwerk).*(Ersatz)?neubau|Brückenersatzneubau|Brückenneubau/i, 'Nieuwbouw brug'],
    [/Brücke|Rheinbr|\bBW\b|Bauwerk/i, 'Werk aan brug'],
    [/6-str|8-str|streifig|Ausbau|Erweiterung|Verbreiterung|Seitenstreifen/i, 'Verbreding van de weg'],
    [/Umbau|Neubau/i, 'Ombouw van de weg'],
    [/Asphalt|Flickstelle|Reparatur|Deckensanierung|Fahrbahnschäden/i, 'Reparatie wegdek'],
    [/Fahrbahn(erneuerung|sanierung|instandsetzung|erhaltung|decke)|der Fahrbahn|FBE|grundhaft|Grunderneuerung|Grundern|Erneuerung|Sanierung|Erhaltung|Instandsetzung/i, 'Wegdek vernieuwen'],
    [/Wartung|Arbeiten/i, 'Werkzaamheden']
  ];
  const workOf = t => (WORK.find(([re]) => re.test(t)) || [])[1] || '';
  // regels die alleen de plek of het tijdvak beschrijven (staat al in naam en tijden)
  const ROUTE = /^(Von |Auffahrt |Abfahrt |Ausfahrt |Zufahrtsstraße|Zufahrt |A\s?\d+[a-z]?:|A\s?\d+[a-z]? [^,]+ - [^,]+, zwischen )/;
  const WIN = /^\d{1,2}\.\d{1,2}\.\d{2,4}[ ,]+(von )?\d{1,2}:\d{2}/;
  // maximale breedte ("Verbot für Fahrzeuge über 2,10m bzw. 2,40m tatsächliche Breite"): kleinste waarde
  const widthOf = t => {
    const z = (t.match(/.{0,80}Breite/) || [])[0];
    const v = z ? [...z.matchAll(/(\d,\d{1,2})\s?m\b/g)].map(m => m[1]) : [];
    return v.sort((a, b) => parseFloat(a.replace(',', '.')) - parseFloat(b.replace(',', '.')))[0] || '';
  };

  const files = [], inc = [];
  for (const it of R.warning || []) {
    const lines = desc(it), ev = events(lines), pts = line(it), p = point(it) || pts[0];
    if (!p) continue;
    const road = roadOf(it.title) || it._road || '', name = nameOf(it), st = startOf(it);
    const delayMin = +it.delayTimeValue || +((lines.join(' ').match(/Reisezeitverlust:\s*(\d+)/) || [])[1]) || 0;
    const stand = ev.includes('Im Stillstand') || it.abnormalTrafficType === 'QUEUING_TRAFFIC';
    const slow = ev.includes('Stockender Verkehr') || /SLOW|HEAVY/.test(it.abnormalTrafficType || '');
    if (delayMin >= 1 && (stand || slow || it.abnormalTrafficType) && pts.length > 1) {
      const cs = +((lines.join(' ').match(/Durchschnittsgeschwindigkeit:\s*(\d+)/) || [])[1]) || null;
      const trend = /zunehmend/.test(lines.join(' ')) ? 'up' : /abnehmend/.test(lines.join(' ')) ? 'down' : '';
      files.push({ cc: 'DE', road, name, delay: delayMin * 60, len: Math.round(lenOf(pts)), cs, ty: stand ? 'Stilstaand verkeer' : 'Langzaam rijdend verkeer', trend, st,
        segs: [{ h: stand, p: simp(pts, 40).map(P) }] });
    }
    const txt = ev.join(' ') + ' ' + lines.join(' ');
    let t = '';
    if (/Unfall/.test(txt)) t = 'Ongeval';
    else if (/Panne|liegengeblieben|defektes Fahrzeug/i.test(txt)) t = 'Gestrand voertuig';
    else if (/Ladung|Gegenst|Hindernis/i.test(txt)) t = 'Obstakel op de weg';
    else if (/gesperrt/.test(txt)) t = 'Afsluiting';
    if (!t) continue;
    const evs = ev.filter(e => !/^(Reisezeitverlust|Durchschnittsgeschwindigkeit|Im Stillstand|Stockender Verkehr|Unfall)/.test(e));
    inc.push({ cc: 'DE', t, sub: t === 'Afsluiting' ? 'Rijstrook dicht' : '', cause: '', com: '', ev: evs, lorry: false, st, en: '', p: P(p),
      line: t === 'Afsluiting' && pts.length > 1 ? simp(pts, 40).map(P) : null, road, name, slip: false });
  }
  for (const it of R.closure || []) {
    if (it.future === true || it.future === 'true') continue;
    const lines = desc(it), pts = line(it), p = point(it) || pts[0];
    if (!p) continue;
    let st = when(lines, 'Beginn') || startOf(it), en = when(lines, 'Ende');
    if (st && Date.parse(st) > now) continue;
    if (en && Date.parse(en) < now) continue;
    // losse tijdvakken (nachtafsluitingen e.d.): alleen tonen als het nu in een tijdvak valt
    const win = windows(lines);
    if (win.length) {
      const cur = win.find(([a, b]) => Date.parse(a) <= now && now < Date.parse(b));
      if (!cur) continue;
      [st, en] = cur;
    }
    const type = String(it.display_type || '');
    const load = (type.match(/^CLOSURE_LOAD_VZ_(\d+)(?:_(\d+))?/) || []);
    const lorry = !!load[0] || LORRY.test(lines.join(' ') + ' ' + (it.title || ''));
    const slip = type === 'CLOSURE_ENTRY_EXIT';
    const lanes = ((it.impact && it.impact.symbols) || []).filter(s => !/^(SEPARATE|BORDER_|BREAKDOWN)/.test(s));
    const sub = slip ? 'Weg dicht' : lanes.length && lanes.every(s => s === 'CLOSED') ? 'Rijbaan dicht' : lanes.some(s => s === 'CLOSED') ? 'Rijstrook dicht' : 'Afsluiting';
    // laatste regel met inhoud = omschrijving van de maatregel
    const rest = lines.filter(l => l && !/^(Zeitraum|Beginn|Ende|\(Ende|Länge|Die Baustelle)/.test(l) && !/^A\s?\d+[a-z]?:/.test(l) && !/^(Abfahrt|Auffahrt) (von|auf) der/.test(l));
    const max = load[0] ? `max. ${load[2] ? load[1] + ',' + load[2] : load[1]} t` : '';
    // bij op- en afritten is de titel de naam van het project; de afrit zelf staat in de ondertitel
    const ramp = lines.map(l => (l.match(/(?:Abfahrt von der|Auffahrt auf die) A\s?\d+[a-z]?:\s*(.+?)(?:\s+nach\s+|\s+A\s?\d+[a-z]?\s+-|$)/) || [])[1]).find(Boolean);
    const name = (slip ? (ramp || String(it.subtitle || '').trim()) : nameOf(it)).replace(/\s+nach\s+A\s?\d+[a-z]?$/, '').replace(/\s*->\s*/g, ' → ');
    if (slip && !rest.includes(String(it.title || '').trim())) rest.push(String(it.title || '').trim());
    // rest opsplitsen: routebeschrijvingen en tijdvakken eruit, gewichtsbeperking = toelichting, de rest = projectnaam
    let det = '', inDet = false;
    const proj = [];
    for (const l of rest) {
      if (WIN.test(l) || ROUTE.test(l) || /^A\s?\d+[a-z]?\s*\|/.test(l)) continue;
      if (inDet) { det = (det + ' ' + l).trim(); continue; }
      const g = l.match(/^Gewichtsbeschränkung\b[^A-Za-zÄÖÜäöü]*(?:max\.?\s*[\d,]+\s*t)?\s*(?:bis\s+(\d{1,2})\.(\d{1,2})\.(\d{2,4}))?\s*(.*)$/);
      if (g) {
        det = g[4].trim(); inDet = true;
        if (g[3] && !en) { const y = +g[3] < 100 ? 2000 + +g[3] : +g[3]; en = berlin(+g[1], +g[2], y, 23, 59); }
        continue;
      }
      if (!proj.includes(l)) proj.push(l);
    }
    const projTxt = proj.join(' · ').replace(/\s+/g, ' ').trim();
    const all = lines.join(' ');
    inc.push({ cc: 'DE', t: 'Afsluiting', sub: max ? 'Gewichtsbeperking' : sub, cause: max, com: '', work: workOf(projTxt) || (det ? '' : workOf(all)), proj: projTxt.slice(0, 200),
      det: det.slice(0, 600), maxw: widthOf(all), lorry, st, en, p: P(p),
      line: pts.length > 1 ? simp(pts, 40).map(P) : null, road: roadOf(it.title) || roadOf(lines.find(l => /^A\s?\d/.test(l))) || it._road || '', name, slip });
  }
  // zelfde melding twee keer (bijv. dezelfde afsluiting onder twee wegen) eruit
  const seen = new Set();
  const dedup = arr => arr.filter(x => { const k = [x.t || 'file', x.p ? x.p.join() : x.segs[0].p[0].join(), x.st].join('|'); if (seen.has(k)) return false; seen.add(k); return true; });
  const outFiles = dedup(files).sort((a, b) => b.delay - a.delay);
  return { gen: new Date(now).toISOString().replace(/\.\d+Z$/, 'Z'), files: outFiles, inc: dedup(inc), stats: { warning: (R.warning || []).length, closure: (R.closure || []).length } };
}
if (typeof module !== 'undefined') module.exports = { computeDE };
