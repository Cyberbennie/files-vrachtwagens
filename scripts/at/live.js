// Oostenrijk, live: zet de DATEX II 2.3-feeds van ASFINAG (contentportal.asfinag.at, CC BY 4.0 ASFINAG) om naar
// dezelfde vorm als de andere landen. Alleen het net van ASFINAG: autosnelwegen (A) en autowegen (S), geen lagere wegen.
// Werkt in Node en in de browser (geen require nodig).
//
// computeLive(xmlOngepland, xmlGepland, nowMs) -> {files, inc, stats}
// parkingsAT(xmlParkings)                     -> [{cc, id, name, road, pl, vl, guarded, p}]
// parkingStatusAT(xmlDynamic)                 -> {id: {free, occ, full, closed, t}}  (live bezetting vrachtwagenplaatsen)
//
// - Elke melding heeft een wegnummer (roadNumber), een richting ("Salzburg Richtung Villach", locationName),
//   begin- en eindpunt (linearByCoordinates) en een Duitse omschrijving (generalPublicComment) met de afritten.
// - Files (AbnormalTraffic): vertraging uit de feed als die er is (delayTimeValue, seconden); anders een schatting
//   uit de lengte (20 km/u in plaats van 100 km/u, est: true, zoals bij Vlaanderen en Frankrijk).
// - Soorten krijgen dezelfde (Nederlandse) namen als bij NDW, zodat site/i18n.js ze vertaalt.

const allTags = (b, tag) => [...b.matchAll(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b([^>]*)>([\\s\\S]*?)</(?:[\\w-]+:)?' + tag + '>', 'g'))].map(m => ({ attr: m[1], body: m[2] }));
const oneTag = (b, tag) => { const m = b.match(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b[^>]*>([\\s\\S]*?)</(?:[\\w-]+:)?' + tag + '>')); return m ? m[1].trim() : ''; };
const unxml = s => String(s || '').replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
// tekst in het Duits (de-at), anders de eerste
const textOf = b => { const v = allTags(b, 'value'); const de = v.find(x => /lang="de/.test(x.attr)); return unxml((de || v[0] || { body: '' }).body); };

function computeLive(xmlU, xmlP, now) {
  now = now || Date.now();
  const r4 = x => Math.round(x * 1e4) / 1e4;
  const P = p => [r4(p[0]), r4(p[1])];
  const dist = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
  const iso = s => { const d = Date.parse(s || ''); return isFinite(d) ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
  const typeOf = attr => ((attr.match(/:type="(?:[\w-]+:)?(\w+)"/) || [])[1] || '');
  const all = allTags, one = oneTag;
  const inAT = p => p[0] > 46.3 && p[0] < 49.1 && p[1] > 9.4 && p[1] < 17.2;
  const pt = b => { const la = +one(b, 'latitude'), lo = +one(b, 'longitude'); return isFinite(la) && isFinite(lo) && la && lo ? [la, lo] : null; };

  // ligging van een record: {pts: [begin, eind] of [punt], road, dir, len}
  function where(rec) {
    const g = all(rec, 'groupOfLocations')[0];
    if (!g) return null;
    let pts = [];
    const lin = one(g.body, 'linearByCoordinates');
    if (lin) for (const k of ['start', 'end']) { const q = pt(one(lin, k)); if (q) pts.push(q); }
    if (!pts.length) { const q = pt(one(g.body, 'locationForDisplay')); if (q) pts.push(q); }
    pts = pts.filter(inAT);
    if (!pts.length) return null;
    const roadRaw = one(one(g.body, 'roadInfo'), 'roadNumber') || one(g.body, 'roadNumber');
    const m = String(roadRaw).replace(/\s+/g, '').match(/^([AS])0*(\d+)$/i);
    const road = m ? m[1].toUpperCase() + m[2] : '';
    const dir = textOf(one(one(g.body, 'locationInfo'), 'locationName'));
    const a = +one(one(g.body, 'fromPoint'), 'distanceAlong'), b = +one(one(g.body, 'toPoint'), 'distanceAlong');
    const len = isFinite(a) && isFinite(b) && a !== b ? Math.abs(b - a) : pts.length > 1 ? Math.round(dist(pts[0], pts[1])) : 0;
    return { pts, road, dir, len };
  }
  // "zwischen Spittal Ost (km 147.0) und Paternion-Feistritz (km 159.6)" -> "Spittal Ost → Paternion-Feistritz"
  function between(com) {
    const m = com.match(/zwischen (.+?) und (.+?)(?:,|$)/);
    if (m) return `${m[1].replace(/\s*\(km [\d.,]+\)/, '')} → ${m[2].replace(/\s*\(km [\d.,]+\)/, '')}`;
    const n = com.match(/(?:bei|im Bereich|nach|vor) ([^,]+?)(?:,|$)/);
    return n ? n[1].replace(/\s*\(km [\d.,]+\)/, '') : '';
  }
  // de omschrijving is "A2 Süd Autobahn, Graz Richtung Klagenfurt, Rastplatz - Herzogberg Nord, Rampensperre ..."
  const parts = com => com.split(/,\s*/);
  const roadFromCom = com => { const m = com.match(/^([AS])\s?0*(\d+)\b/); return m ? m[1] + m[2] : ''; };
  const dirFromCom = com => { const x = parts(com)[1] || ''; return /Richtung|beide/.test(x) ? x : ''; };
  // plaatsnaam uit een stuk tekst: stoppen waar de omschrijving begint ("Die Höchstgeschwindigkeit ...", "Verkehr wird ...",
  // "ist der linke ...", "veränderte ...", "gesperrt"); kleine woordjes in namen ("Bruck an der Mur", "Ende der A11") blijven staan
  const SMALL = /^(an|der|am|im|bei|ob|a\.d\.|i\.T\.|in|und)$/;
  const STOP = /^(Die|Der|Das|Verkehr|Fahrstreifen|Gegenverkehr|Höchstgeschwindigkeit|Sperre|Totalsperre|Baustelle)$/;
  function cutName(x) {
    const tk = String(x).split(',')[0].replace(/\s*\(km [\d.,]+\)/g, '').replace(/\b(Halb)?[Aa]nschlussstelle\s+/g, '').trim().split(/\s+/);
    const out = [];
    for (let i = 0; i < tk.length; i++) {
      const t = tk[i];
      if (STOP.test(t)) break;
      if (/^[a-zäöüß0-9]/.test(t) && !(SMALL.test(t) && /^[A-ZÄÖÜ]/.test(tk[i + 1] || ''))) break;
      out.push(t);
    }
    return out.join(' ').replace(/\s*[-/]$/, '').trim();
  }
  // geplande werken: "A2 Süd Autobahn: In Fahrtrichtung von Arnoldstein nach Wien zwischen Anschlussstelle Ilz-Fürstenfeld und
  // Anschlussstelle Riegersdorf Die Höchstgeschwindigkeit ..." of "... nach Innsbruck bei Anschlussstelle Brenner Nord Auffahrtsrampe gesperrt"
  function plannedName(com) {
    const m = com.match(/In Fahrtrichtung von (.+?) nach (.+?) (zwischen|bei) (.+)/);
    if (!m) return null;
    const dir = `${m[1]} Richtung ${m[2]}`;
    let place;
    if (m[3] === 'zwischen') { const ab = m[4].split(/ und /); place = [cutName(ab[0]), cutName(ab.slice(1).join(' und '))].filter(Boolean).join(' → '); }
    else place = cutName(m[4]);
    return { place, dir };
  }
  const nameOf = (w, com) => {
    const pl = plannedName(com);
    if (pl) { const dir = w.dir || pl.dir; return [pl.place, dir ? `(${dir})` : ''].filter(Boolean).join(' ') || dir; }
    let b = between(com);
    if (!b) { const x = parts(com)[2] || ''; if (x && !/aufgrund|gesperrt|Stau|Unfall/.test(x) && x.length < 80) b = x.replace(/\s*\(km [\d.,]+\)/, ''); }
    const dir = w.dir || dirFromCom(com);
    return [b, dir ? `(${dir})` : ''].filter(Boolean).join(' ') || dir;
  };
  const lineOf = w => w.pts.length > 1 && dist(w.pts[0], w.pts[1]) > 30 && dist(w.pts[0], w.pts[1]) < 40000 ? w.pts.map(P) : null;
  const midOf = w => w.pts.length > 1 && dist(w.pts[0], w.pts[1]) < 40000 ? [(w.pts[0][0] + w.pts[1][0]) / 2, (w.pts[0][1] + w.pts[1][1]) / 2] : w.pts[0];

  function active(rec) {
    const st = one(rec, 'validityStatus');
    if (st === 'suspended' || st === 'planned') return false;
    const a = Date.parse(one(rec, 'overallStartTime')), b = Date.parse(one(rec, 'overallEndTime'));
    if (isFinite(a) && a > now) return false;
    if (isFinite(b) && b < now) return false;
    return true;
  }
  const LORRY = /<(?:[\w-]+:)?vehicleType>(lorry|heavyGoodsVehicle|articulatedVehicle|largeGoodsVehicle)</;
  const LORRY_TXT = /\b(Lkw|LKW|Schwerverkehr|Lastkraftwagen|Fahrzeuge über [\d,]+ ?t)/;

  const files = [], inc = [];
  const stats = { situations: 0, records: 0, skipped: 0, noLocation: 0, types: {} };
  const seen = new Set();
  for (const [xml, planned] of [[xmlU, false], [xmlP, true]]) {
    if (!xml) continue;
    for (const s of xml.matchAll(/<(?:[\w-]+:)?situation\s([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?situation>/g)) {
      const sitId = (s[1].match(/\bid="([^"]+)"/) || [])[1] || '';
      if (sitId && seen.has(sitId)) continue;   // staat in beide feeds: één keer tonen
      seen.add(sitId);
      stats.situations++;
      const recs = all(s[2], 'situationRecord').map(r => ({ type: typeOf(r.attr), b: r.body }));
      stats.records += recs.length;
      for (const r of recs) stats.types[r.type] = (stats.types[r.type] || 0) + 1;
      const live = recs.filter(r => active(r.b));
      if (!live.length) { stats.skipped++; continue; }
      const startOf = r => iso(one(r.b, 'overallStartTime')) || iso(one(r.b, 'situationRecordCreationTime'));
      const st = live.map(startOf).filter(Boolean).sort()[0] || '';
      const en = live.map(r => iso(one(r.b, 'overallEndTime'))).filter(Boolean).sort().pop() || '';
      const com = live.map(r => textOf(one(r.b, 'generalPublicComment'))).find(Boolean) || '';
      const works = planned || recs.some(r => /MaintenanceWorks|ConstructionWorks|Roadworks/.test(r.type));
      const firstWhere = () => live.map(r => where(r.b)).find(Boolean);
      const ramp = /Rampensperre|Auffahrtsrampe gesperrt|Abfahrtsrampe gesperrt|Auffahrt gesperrt|Abfahrt gesperrt|(Auffahrtsrampe|Abfahrtsrampe).*alle Fahrstreifen gesperrt/.test(com);
      const fix = w => { if (w && !w.road) w.road = roadFromCom(com); return w; };

      // files
      for (const r of live.filter(r => r.type === 'AbnormalTraffic')) {
        const w = fix(where(r.b)); if (!w) { stats.noLocation++; continue; }
        const kind = one(r.b, 'abnormalTrafficType');
        const len = +one(r.b, 'queueLength') || w.len;
        const dly = +one(r.b, 'delayTimeValue') || 0;
        if (len < 300 && dly < 60) continue;
        const stand = kind === 'stationaryTraffic';
        files.push({ cc: 'AT', road: w.road, name: nameOf(w, com), delay: dly ? Math.round(dly) : Math.round(len * (3.6 / 20 - 3.6 / 100)), est: !dly, len,
          cs: null, ty: stand ? 'Stilstaand verkeer' : kind === 'slowTraffic' ? 'Langzaam rijdend verkeer' : 'File', trend: '', st: startOf(r),
          segs: [{ h: stand || kind === 'queuingTraffic', p: lineOf(w) || [P(w.pts[0]), P(w.pts[0])] }] });
      }

      // ongeval, pech, obstakel, spookrijder
      const ev = live.find(r => /^(Accident|VehicleObstruction|AnimalPresenceObstruction|GeneralObstruction|EnvironmentalObstruction|InfrastructureDamageObstruction)$/.test(r.type));
      if (ev) {
        const w = fix(where(ev.b) || firstWhere());
        if (w) {
          const vo = one(ev.b, 'vehicleObstructionType');
          const t = ev.type === 'Accident' ? 'Ongeval' : ev.type === 'VehicleObstruction' && vo !== 'vehicleOnWrongCarriageway' ? 'Gestrand voertuig' : 'Obstakel op de weg';
          inc.push({ cc: 'AT', t, sub: vo === 'vehicleOnWrongCarriageway' ? 'Spookrijder' : '', cause: '', com: '', det: com, lorry: false, st, en: '',
            p: P(midOf(w)), line: null, road: w.road, name: nameOf(w, com), slip: false });
        } else stats.noLocation++;
      }

      // afsluitingen (ook rijstroken bij werken) en beperkingen voor vrachtwagens
      const cl = live.filter(r => r.type === 'RoadOrCarriagewayOrLaneManagement' || r.type === 'GeneralNetworkManagement')
        .map(r => ({ r, k: one(r.b, 'roadOrCarriagewayOrLaneManagementType') || one(r.b, 'generalNetworkManagementType'), open: one(r.b, 'numberOfOperationalLanes') }))
        .filter(x => /^(roadClosed|carriagewayClosures|laneClosures|singleAlternateLineTraffic|doNotUseSpecifiedLanesOrCarriageways|closedPermanentlyForTheWinter|weightRestrictionInOperation|rampClosures|exitClosed|entryClosed|useOfSpecifiedLanesOrCarriagewaysAllowed|narrowLanes)$/.test(x.k)
          || (x.r.type === 'GeneralNetworkManagement' && (LORRY.test(x.r.b) || LORRY_TXT.test(com))));
      // alleen de vluchtstrook (Pannenstreifen) dicht: geen afsluiting voor het verkeer
      const shoulderOnly = /Pannenstreifen gesperrt/.test(com) && !/Fahrstreifen|Fahrbahn|Totalsperre|Rampensperre|Tunnel|gesperrt[^,]*Richtung/.test(com.replace(/Pannenstreifen gesperrt/, ''));
      if (cl.length && !shoulderOnly) {
        const rank = x => x.k === 'roadClosed' || x.k === 'closedPermanentlyForTheWinter' ? 3 : x.k === 'carriagewayClosures' || x.open === '0' ? 2
          : /rampClosures|exitClosed|entryClosed/.test(x.k) ? 1.5 : x.k === 'weightRestrictionInOperation' ? 0 : 1;
        const top = cl.slice().sort((a, b) => rank(b) - rank(a))[0];
        const w = fix(where(top.r.b) || firstWhere());
        if (w) {
          const weight = top.k === 'weightRestrictionInOperation';
          const lorry = weight || LORRY.test(top.r.b) || (LORRY_TXT.test(com) && rank(top) < 3 && /(Lkw|LKW|Schwerverkehr)[^,]*(gesperrt|Fahrverbot|verboten)|Fahrverbot für (Lkw|LKW)/.test(com));
          const r = ramp ? 1.5 : rank(top);
          const sub = weight ? 'Gewichtsbeperking' : r === 1.5 ? 'Op- of afrit dicht' : ['', 'Rijstrook dicht', 'Rijbaan dicht', 'Weg dicht'][Math.floor(r)] || 'Rijstrook dicht';
          inc.push({ cc: 'AT', t: 'Afsluiting', sub, cause: works ? 'Wegwerkzaamheden' : '', com: '', det: com, lorry, st, en,
            p: P(midOf(w)), line: lineOf(w), road: w.road, name: nameOf(w, com), both: false, slip: r === 1.5 });
        } else stats.noLocation++;
      }
    }
  }
  // dezelfde file kan in twee meldingen staan (bv. ongeval op de hoofdrijbaan en op de oprit ernaast, met hetzelfde stuk weg):
  // één keer tonen, liefst met de naam "A → B"
  files.sort((a, b) => b.delay - a.delay || (/→/.test(b.name) - /→/.test(a.name)));
  const fk = new Set(), uniq = [];
  for (const f of files) {
    const k = f.road + '|' + JSON.stringify(f.segs.map(x => x.p)) + '|' + f.delay;
    if (fk.has(k)) { stats.dupFiles = (stats.dupFiles || 0) + 1; continue; }
    fk.add(k); uniq.push(f);
  }
  return { files: uniq, inc, stats };
}

// vrachtwagenparkings van ASFINAG (ParkingTablePublication): alleen plekken met plaatsen voor vrachtwagens
function parkingsAT(xml) {
  const out = [];
  for (const m of String(xml || '').matchAll(/<(?:[\w-]+:)?parkingRecord\s([^>]*)>([\s\S]*?)<\/(?:[\w-]+:)?parkingRecord>/g)) {
    const b = m[2];
    const spaces = {};
    for (const g of allTags(b, 'groupOfParkingSpaces')) {
      const v = oneTag(g.body, 'vehicleType'), n = +oneTag(g.body, 'parkingNumberOfSpaces') || 0;
      if (v) spaces[v] = (spaces[v] || 0) + n;
    }
    if (!spaces.lorry) continue;
    const q = oneTag(oneTag(b, 'parkingLocation'), 'locationForDisplay');
    const la = +oneTag(q, 'latitude'), lo = +oneTag(q, 'longitude');
    if (!la || !lo) continue;
    const dest = textOf(oneTag(oneTag(b, 'primaryRoad'), 'roadDestination'));
    const name = textOf(oneTag(b, 'parkingName'));
    const road = (String(oneTag(b, 'roadNumber')).match(/^([AS])0*(\d+)$/) || []).slice(1).join('');
    out.push({ cc: 'AT', id: (m[1].match(/\bid="([^"]+)"/) || [])[1] || '', name: dest && !/abseits|beide Richtungen/.test(dest) ? `${name} (→ ${dest})` : name, road, pl: spaces.lorry, vl: spaces.car || 0, guarded: false,
      p: [Math.round(la * 1e4) / 1e4, Math.round(lo * 1e4) / 1e4] });
  }
  return out;
}

// tabblad "dynamic": per parking vrije en bezette plaatsen (geteld voor vrachtwagens: vrij + bezet = aantal lorry-plaatsen)
function parkingStatusAT(xml) {
  const out = {};
  for (const r of allTags(String(xml || ''), 'parkingRecordStatus')) {
    const id = (r.body.match(/parkingRecordReference\b[^>]*\bid="([^"]+)"/) || [])[1];
    if (!id) continue;
    const free = oneTag(r.body, 'parkingNumberOfVacantSpaces'), occ = oneTag(r.body, 'parkingNumberOfOccupiedSpaces');
    const t = Date.parse(oneTag(r.body, 'parkingStatusOriginTime'));
    out[id] = { free: free === '' ? null : +free, occ: occ === '' ? null : +occ, full: oneTag(r.body, 'parkingSiteStatus') === 'full',
      closed: /closed/.test(oneTag(r.body, 'parkingSiteOpeningStatus')), t: isFinite(t) ? new Date(t).toISOString().replace(/\.\d+Z$/, 'Z') : '' };
  }
  return out;
}

if (typeof module !== 'undefined') module.exports = { computeLive, parkingsAT, parkingStatusAT };
