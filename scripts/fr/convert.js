// Frankrijk: zet de open DATEX II 2.2-meldingen van Bison Futé (DIR, nationale wegen ZONDER tol) om naar
// dezelfde vorm als de andere landen. Tolsnelwegen (Vinci, APRR, Sanef, ...) zitten er NIET in: daar is geen open data van.
// Werkt in Node en in de browser (geen require nodig).
//
// splitSituations(xml)      -> [{id, version, xml}] (werkt voor het uurbestand content.xml én de losse updatebestanden)
// isEnded(sitXml)           -> true als alle records <end>true</end> hebben (de melding is afgelopen)
// computeFR(sitXmls, nowMs) -> {gen, files, inc, stats}
// banFR(nowMs)              -> {now, next}: rijverbod vrachtwagens > 7,5 t (weekend, feestdagen, extra zaterdagen)
//
// - Elke melding heeft wegnummer (linkName, bv. "N136" of "A7"), plaatsnaam (townName) en coördinaten (begin/eind of één punt).
// - Files (AbnormalTraffic) hebben alleen een lengte (queueLength), geen vertraging. De vertraging is een schatting:
//   file-lengte rijden met 20 km/u in plaats van 100 km/u (est: true, zoals bij Vlaanderen).
// - Soorten krijgen dezelfde (Nederlandse) namen als bij NDW, zodat site/i18n.js ze vertaalt.

// elementen los van de namespace-prefix (het uurbestand gebruikt ns2:, de losse updates geen prefix)
const allTags = (b, tag) => [...b.matchAll(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b([^>]*)>([\\s\\S]*?)</(?:[\\w-]+:)?' + tag + '>', 'g'))].map(m => ({ attr: m[1], body: m[2] }));
const oneTag = (b, tag) => { const m = b.match(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?' + tag + '>')); return m ? m[1].trim() : ''; };

function splitSituations(xml) {
  const out = [];
  for (const m of xml.matchAll(/<(?:[\w-]+:)?situation\s([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?situation>/g)) {
    const id = (m[1].match(/\bid="([^"]+)"/) || [])[1];
    if (!id) continue;
    out.push({ id, version: +((m[1].match(/\bversion="(\d+)"/) || [])[1] || 0), xml: m[0] });
  }
  return out;
}

function isEnded(sit) {
  const recs = allTags(sit, 'situationRecord');
  return recs.length > 0 && recs.every(r => /<(?:[\w-]+:)?end>true</.test(r.body));
}

function computeFR(sits, now) {
  now = now || Date.now();
  const r4 = x => Math.round(x * 1e4) / 1e4;
  const P = p => [r4(p[0]), r4(p[1])];
  const dist = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
  const iso = s => { const d = Date.parse(s || ''); return isFinite(d) ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
  const typeOf = attr => ((attr.match(/xsi:type="(?:[\w-]+:)?(\w+)"/) || [])[1] || '');
  const all = allTags, one = oneTag;

  // een punt met naam: {p:[lat,lon], town, road}
  function point(b) {
    const la = +one(b, 'latitude'), lo = +one(b, 'longitude');
    if (!isFinite(la) || !isFinite(lo) || !la || !lo) return null;
    const names = {};
    for (const n of all(b, 'name')) {
      const k = one(n.body, 'tpegOtherPointDescriptorType'), v = one(one(n.body, 'descriptor'), 'value');
      if (k && v && !names[k]) names[k] = v;
    }
    return { p: [la, lo], town: names.townName || '', road: names.linkName || '' };
  }
  // ligging van een record: lijst van 1 (punt) of 2 (van -> naar) punten
  function where(rec) {
    const g = all(rec, 'groupOfLocations')[0];
    if (!g) return null;
    const pts = [];
    const lin = all(g.body, 'tpegLinearLocation')[0];
    if (lin) {
      const f = all(lin.body, 'from')[0], t = all(lin.body, 'to')[0];
      for (const x of [f, t]) { const q = x && point(x.body); if (q) pts.push(q); }
    }
    if (!pts.length) { const q = point(g.body); if (q) pts.push(q); }
    // alleen Frankrijk (vasteland en Corsica)
    const ok = pts.filter(q => q.p[0] > 41 && q.p[0] < 51.6 && q.p[1] > -5.6 && q.p[1] < 10);
    return ok.length ? ok : null;
  }
  // wegnummer netjes: "N0020" -> "N20", "A 7" -> "A7"
  const road = s => { const m = String(s || '').replace(/\s+/g, '').match(/^([ANME])0*(\d+[A-Z]?)$/i); return m ? m[1].toUpperCase() + m[2] : ''; };
  const roadOf = pts => pts.map(q => road(q.road)).find(Boolean) || '';
  const nameOf = pts => {
    const a = pts[0].town, b = pts[pts.length - 1].town;
    return a && b && a !== b ? `${a} → ${b}` : a || b || '';
  };
  const lineOf = pts => pts.length > 1 && dist(pts[0].p, pts[1].p) > 30 && dist(pts[0].p, pts[1].p) < 30000 ? pts.map(q => P(q.p)) : null;
  const midOf = pts => pts.length > 1 && dist(pts[0].p, pts[1].p) < 30000 ? [(pts[0].p[0] + pts[1].p[0]) / 2, (pts[0].p[1] + pts[1].p[1]) / 2] : pts[0].p;
  // richting in gewone taal ("De Lyon vers Marseille") staat soms in een opmerking; de rest (DIR/district) laten we weg
  const dirOf = rec => {
    for (const c of all(rec, 'generalPublicComment')) {
      const v = one(one(c.body, 'comment'), 'value');
      if (/^(De |Vers |Sens )/i.test(v) && v.length < 80) return v;
    }
    return '';
  };

  // geldt de melding nu?
  function active(rec) {
    if (/<(?:[\w-]+:)?end>true</.test(rec)) return false;
    const st = one(rec, 'validityStatus');
    if (st === 'suspended' || st === 'planned') return false;
    const a = Date.parse(one(rec, 'overallStartTime')), b = Date.parse(one(rec, 'overallEndTime'));
    if (isFinite(a) && a > now) return false;
    if (isFinite(b) && b < now) return false;
    return true;
  }
  const LORRY = /<(?:[\w-]+:)?vehicleType>(lorry|heavyGoodsVehicle|articulatedVehicle)</;

  const files = [], inc = [];
  const stats = { situations: 0, records: 0, skipped: 0, noLocation: 0 };
  for (const sitXml of sits) {
    stats.situations++;
    const recs = all(sitXml, 'situationRecord').map(r => ({ type: typeOf(r.attr), b: r.body }));
    stats.records += recs.length;
    const live = recs.filter(r => active(r.b));
    if (!live.length) { stats.skipped++; continue; }
    const startOf = r => iso(one(r.b, 'overallStartTime')) || iso(one(r.b, 'situationRecordCreationTime'));
    const st = live.map(startOf).filter(Boolean).sort()[0] || '';
    const en = live.map(r => iso(one(r.b, 'overallEndTime'))).filter(Boolean).sort().pop() || '';
    const works = recs.some(r => /MaintenanceWorks|ConstructionWorks|Roadworks/.test(r.type));
    const firstWhere = () => live.map(r => where(r.b)).find(Boolean);

    // files
    for (const r of live.filter(r => r.type === 'AbnormalTraffic')) {
      const pts = where(r.b); if (!pts) { stats.noLocation++; continue; }
      const kind = one(r.b, 'abnormalTrafficType');
      const len = +one(r.b, 'queueLength') || (pts.length > 1 ? Math.round(dist(pts[0].p, pts[1].p)) : 0);
      if (len < 300) continue;
      const stand = kind === 'stationaryTraffic';
      const line = pts.length > 1 ? pts.map(q => P(q.p)) : [P(pts[0].p), P(pts[0].p)];
      files.push({ cc: 'FR', road: roadOf(pts), name: nameOf(pts), delay: Math.round(len * (3.6 / 20 - 3.6 / 100)), est: true, len,
        cs: null, ty: stand ? 'Stilstaand verkeer' : 'Langzaam rijdend verkeer', trend: '', st: startOf(r),
        segs: [{ h: stand || kind === 'queuingTraffic', p: line }] });
    }

    // ongeval, pech, obstakel
    const ev = live.find(r => /^(Accident|VehicleObstruction|AnimalPresenceObstruction|GeneralObstruction|EnvironmentalObstruction|InfrastructureDamageObstruction)$/.test(r.type));
    if (ev) {
      const pts = where(ev.b) || firstWhere();
      if (pts) {
        const t = ev.type === 'Accident' ? 'Ongeval' : ev.type === 'VehicleObstruction' ? 'Gestrand voertuig' : 'Obstakel op de weg';
        inc.push({ cc: 'FR', t, sub: '', cause: '', com: dirOf(ev.b), lorry: false, st, en: '', p: P(midOf(pts)), line: null, road: roadOf(pts), name: nameOf(pts), slip: false });
      } else stats.noLocation++;
    }

    // afsluitingen (ook van rijstroken bij werken) en gewichtsbeperkingen
    const cl = live.filter(r => r.type === 'RoadOrCarriagewayOrLaneManagement')
      .map(r => ({ r, k: one(r.b, 'roadOrCarriagewayOrLaneManagementType'), open: one(r.b, 'numberOfOperationalLanes') }))
      .filter(x => /^(roadClosed|carriagewayClosures|laneClosures|singleAlternateLineTraffic|doNotUseSpecifiedLanesOrCarriageways|closedPermanentlyForTheWinter|weightRestrictionInOperation)$/.test(x.k));
    if (cl.length) {
      const rank = x => x.k === 'roadClosed' || x.k === 'closedPermanentlyForTheWinter' ? 3 : x.k === 'carriagewayClosures' || x.open === '0' ? 2 : x.k === 'weightRestrictionInOperation' ? 0 : 1;
      const top = cl.slice().sort((a, b) => rank(b) - rank(a))[0];
      const pts = where(top.r.b) || firstWhere();
      if (pts) {
        const weight = top.k === 'weightRestrictionInOperation';
        const gw = +(one(sitXml, 'grossVehicleWeight') || 0);
        const lorry = weight || LORRY.test(top.r.b);
        const sub = weight ? 'Gewichtsbeperking' : ['', 'Rijstrook dicht', 'Rijbaan dicht', 'Weg dicht'][rank(top)];
        inc.push({ cc: 'FR', t: 'Afsluiting', sub, cause: works ? 'Wegwerkzaamheden' : '', com: dirOf(top.r.b), lorry,
          ev: weight && gw ? [`> ${String(gw).replace(/\.0$/, '')} t`] : undefined, st, en, p: P(midOf(pts)),
          line: lineOf(pts), road: roadOf(pts), name: nameOf(pts), slip: false });
      } else stats.noLocation++;
    }
  }
  return { gen: new Date(now).toISOString().replace(/\.\d+Z$/, 'Z'), files: files.sort((a, b) => b.delay - a.delay), inc, stats };
}

// ---------- rijverbod vrachtwagens > 7,5 t ----------
// Vast (arrêté du 16 avril 2021): elk weekend za 22:00 - zo 22:00, en rond feestdagen van 22:00 de avond ervoor tot 22:00 op de feestdag.
// Extra zaterdagen komen elk jaar uit een nieuw besluit (eind december in het Journal officiel). NIEUW JAAR? Zet de data hieronder.
const EXTRA = {
  // 2026: arrêté du 26 décembre 2025. Zomer: heel Frankrijk 07:00-19:00. Winter: alleen bepaalde wegen in Auvergne-Rhône-Alpes 07:00-18:00.
  summer: ['2026-07-11', '2026-07-18', '2026-07-25', '2026-08-01', '2026-08-08'],
  winterARA: ['2026-02-07', '2026-02-14', '2026-02-21', '2026-02-28', '2026-03-07']
};
// Franse wettijd -> UTC (Frankrijk: CET/CEST, zelfde regels als de rest van de EU)
function parisUTC(y, m, d, h) {
  const lastSun = mo => { const x = new Date(Date.UTC(y, mo, 31)); return 31 - x.getUTCDay(); };
  const t = Date.UTC(y, m - 1, d, h);
  const summer = t >= Date.UTC(y, 2, lastSun(2), 1 + 1) && t < Date.UTC(y, 9, lastSun(9), 1 + 2);
  return t - (summer ? 2 : 1) * 3600000;
}
function holidaysFR(y) {
  // Pasen (Gregoriaans, anonieme methode)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const em = Math.floor((h + l - 7 * m + 114) / 31), ed = ((h + l - 7 * m + 114) % 31) + 1;
  const easter = Date.UTC(y, em - 1, ed), plus = n => new Date(easter + n * 864e5);
  const fix = (mo, da) => new Date(Date.UTC(y, mo - 1, da));
  return [fix(1, 1), plus(1), fix(5, 1), fix(5, 8), plus(39), plus(50), fix(7, 14), fix(8, 15), fix(11, 1), fix(11, 11), fix(12, 25)];
}
function banPeriods(now) {
  const y0 = new Date(now).getUTCFullYear(), per = [];
  for (const y of [y0 - 1, y0, y0 + 1]) {
    // weekenden
    for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 864e5) {
      const d = new Date(t);
      if (d.getUTCDay() === 6) per.push({ k: 'we', st: parisUTC(y, d.getUTCMonth() + 1, d.getUTCDate(), 22), en: parisUTC(y, d.getUTCMonth() + 1, d.getUTCDate() + 1, 22) });
    }
    for (const d of holidaysFR(y)) per.push({ k: 'we', st: parisUTC(y, d.getUTCMonth() + 1, d.getUTCDate() - 1, 22), en: parisUTC(y, d.getUTCMonth() + 1, d.getUTCDate(), 22) });
  }
  for (const [k, list, h0, h1] of [['summer', EXTRA.summer, 7, 19], ['ara', EXTRA.winterARA, 7, 18]]) for (const s of list) {
    const [y, m, d] = s.split('-').map(Number);
    per.push({ k, st: parisUTC(y, m, d, h0), en: parisUTC(y, m, d, h1) });
  }
  // aaneensluitende verboden van dezelfde soort samenvoegen (bv. zaterdag + maandag feestdag)
  per.sort((a, b) => a.st - b.st);
  const out = [];
  for (const p of per) { const q = out.filter(x => x.k === p.k).pop(); if (q && p.st <= q.en) q.en = Math.max(q.en, p.en); else out.push({ ...p }); }
  return out.sort((a, b) => a.st - b.st);
}
function banFR(now) {
  now = now || Date.now();
  const isoT = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
  const per = banPeriods(now);
  const cur = per.filter(p => p.st <= now && p.en > now);
  const nxt = per.find(p => p.st > now);
  const f = p => p && { k: p.k, st: isoT(p.st), en: isoT(p.en) };
  return { now: cur.map(f), next: f(nxt) };
}

if (typeof module !== 'undefined') module.exports = { computeFR, splitSituations, isEnded, banFR, banPeriods, holidaysFR };
