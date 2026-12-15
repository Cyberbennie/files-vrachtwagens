// Zet de DATEX II v3-feed van het Verkeerscentrum Vlaanderen om naar dezelfde vorm als data-nl.json.
// computeBE(xml, geo, nowMs) -> {gen, files, inc, stats}
// - De feed geeft coördinaten in Belgische Lambert 72 (EPSG:31370); die zetten we om naar WGS84.
// - De feed noemt geen wegnummer en geen plaats. Wegnummer = dichtstbijzijnde AWV-referentiepunt (wegen-vl.js),
//   anders de grote weg uit geo.json; plaats = dichtstbijzijnde gemeente/deelgemeente uit geo.json (zie maak-geo.js).
// - Files hebben alleen een lengte (queueLength), geen vertraging. De vertraging is een schatting:
//   file-lengte rijden met 20 km/u in plaats van 100 km/u. Daarom krijgen ze est: true.
// - Soorten krijgen dezelfde (Nederlandse) namen als bij NDW, zodat site/i18n.js ze vertaalt.

// Belgische Lambert 72 -> WGS84 (Lambert conform kegel op Hayford 1924, daarna 7-parameter Helmert BD72 -> WGS84)
function lambert72(x, y) {
  const a = 6378388, f = 1 / 297, e2 = 2 * f - f * f, e = Math.sqrt(e2);
  const rad = d => d * Math.PI / 180;
  const p1 = rad(49 + 50 / 60 + 0.00204 / 3600), p2 = rad(51 + 10 / 60 + 0.00204 / 3600);
  const lon0 = rad(4 + 22 / 60 + 2.952 / 3600), x0 = 150000.013, y0 = 5400088.438;
  const m = p => Math.cos(p) / Math.sqrt(1 - e2 * Math.sin(p) ** 2);
  const t = p => Math.tan(Math.PI / 4 - p / 2) / ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2);
  const n = (Math.log(m(p1)) - Math.log(m(p2))) / (Math.log(t(p1)) - Math.log(t(p2)));
  const F = m(p1) / (n * t(p1) ** n);
  const r0 = 0; // breedte van de oorsprong is 90 graden
  const dx = x - x0, dy = y0 - y + r0;
  const r = Math.sign(n) * Math.hypot(dx, dy), th = Math.atan2(dx, dy);
  const tt = (r / (a * F)) ** (1 / n);
  let lat = Math.PI / 2 - 2 * Math.atan(tt);
  for (let i = 0; i < 8; i++) lat = Math.PI / 2 - 2 * Math.atan(tt * ((1 - e * Math.sin(lat)) / (1 + e * Math.sin(lat))) ** (e / 2));
  const lon = th / n + lon0;
  // geocentrisch op Hayford, Helmert (EPSG:15929; rotaties als coordinate frame), terug naar WGS84
  const N = a / Math.sqrt(1 - e2 * Math.sin(lat) ** 2);
  const X = N * Math.cos(lat) * Math.cos(lon), Y = N * Math.cos(lat) * Math.sin(lon), Z = N * (1 - e2) * Math.sin(lat);
  const s = 1 - 1.2747e-6, sec = Math.PI / 180 / 3600;
  const rx = 0.3366 * sec, ry = -0.457 * sec, rz = 1.8422 * sec;
  const X2 = -106.8686 + s * (X - rz * Y + ry * Z), Y2 = 52.2978 + s * (rz * X + Y - rx * Z), Z2 = -103.7239 + s * (-ry * X + rx * Y + Z);
  const A = 6378137, F2 = 1 / 298.257223563, E2 = 2 * F2 - F2 * F2;
  const pp = Math.hypot(X2, Y2);
  let la = Math.atan2(Z2, pp * (1 - E2));
  for (let i = 0; i < 6; i++) { const NN = A / Math.sqrt(1 - E2 * Math.sin(la) ** 2); la = Math.atan2(Z2 + E2 * NN * Math.sin(la), pp); }
  return [la * 180 / Math.PI, Math.atan2(Y2, X2) * 180 / Math.PI];
}

function computeBE(xml, geo, now) {
  now = now || Date.now();
  const r4 = x => Math.round(x * 1e4) / 1e4;
  const P = p => [r4(p[0]), r4(p[1])];
  const dist = (a, b) => Math.hypot((a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, (a[0] - b[0]) * 110540);
  const simp = (pts, n) => { if (pts.length <= n) return pts; const out = []; for (let i = 0; i < n; i++) out.push(pts[Math.round(i * (pts.length - 1) / (n - 1))]); return out; };
  const lenOf = pts => { let s = 0; for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]); return s; };
  const iso = s => { const d = Date.parse(s || ''); return isFinite(d) ? new Date(d).toISOString().replace(/\.\d+Z$/, 'Z') : ''; };
  // elementen los van de namespace-prefix (ns2:, ns3:, ... kan per versie verschillen)
  const all = (b, tag) => [...b.matchAll(new RegExp('<(?:[\\w-]+:)?' + tag + '\\b([^>]*)>([\\s\\S]*?)</(?:[\\w-]+:)?' + tag + '>', 'g'))].map(m => ({ attr: m[1], body: m[2] }));
  const one = (b, tag) => { const x = all(b, tag)[0]; return x ? x.body.trim() : ''; };
  const typeOf = attr => ((attr.match(/xsi:type="(?:[\w-]+:)?(\w+)"/) || [])[1] || '');

  // --- opzoeken van wegnummer en plaats ---
  const wegen = (geo && geo.wegen) || [], plaatsen = (geo && geo.plaatsen) || [];
  // Wegnummer: bij voorkeur uit de referentiepunten van AWV (paaltjes om de ~100 m langs alle genummerde
  // wegen in Vlaanderen, zie wegen-vl.js). Zonder die gegevens: de grove kaart in geo.json (alleen grote wegen).
  const refIdx = geo && geo.ref;
  function nearestRef(p) {
    let best = '', bd = 120;
    const gy = Math.floor(p[0] * 100), gx = Math.floor(p[1] * 100);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      for (const [la, lo, ref] of refIdx.get((gy + dy) * 100000 + gx + dx) || []) {
        const d = dist(p, [la, lo]); if (d < bd) { bd = d; best = ref; }
      }
    }
    return best;
  }
  function nearestNE(p) {
    let best = '', bd = 800;
    for (const [ref, wp] of wegen) for (const q of wp) {
      if (Math.abs(q[0] - p[0]) > 0.01 || Math.abs(q[1] - p[1]) > 0.015) continue;
      const d = dist(p, q); if (d < bd) { bd = d; best = ref; }
    }
    return best;
  }
  function roadOf(pts) {
    // stemming over hooguit 15 punten van de melding
    const votes = {};
    for (const p of simp(pts, 15)) {
      const best = refIdx ? nearestRef(p) : nearestNE(p);
      if (best) votes[best] = (votes[best] || 0) + 1;
    }
    const top = Object.entries(votes).sort((a, b) => b[1] - a[1])[0];
    return top && top[1] * 2 >= Math.min(15, pts.length) ? top[0] : '';
  }
  function placeOf(p) {
    let best = '', bd = Infinity;
    for (const [name, la, lo] of plaatsen) { if (Math.abs(la - p[0]) > 0.1 || Math.abs(lo - p[1]) > 0.15) continue; const d = dist(p, [la, lo]); if (d < bd) { bd = d; best = name; } }
    return best;
  }
  function nameOf(pts) {
    const a = placeOf(pts[0]), b = placeOf(pts[pts.length - 1]);
    return a && b && a !== b ? `${a} → ${b}` : a || b ? `bij ${a || b}` : '';
  }

  function where(rec) {
    const loc = all(rec, 'locationReference')[0];
    if (!loc) return null;
    const pts = [];
    const pl = one(loc.body, 'posList');
    if (pl) { const n = pl.split(/\s+/).map(Number); for (let i = 0; i + 1 < n.length; i += 2) if (isFinite(n[i]) && isFinite(n[i + 1])) pts.push(lambert72(n[i], n[i + 1])); }
    if (!pts.length) {
      const la = +one(loc.body, 'latitude'), lo = +one(loc.body, 'longitude');
      if (isFinite(la) && isFinite(lo) && la && lo) pts.push(Math.abs(la) > 90 ? lambert72(lo, la) : [la, lo]);
    }
    // alleen punten in en rond België
    const ok = pts.filter(p => p[0] > 49.3 && p[0] < 51.7 && p[1] > 2.3 && p[1] < 6.6);
    return ok.length ? ok : null;
  }
  // geldt de melding nu?
  function active(rec) {
    const st = one(rec, 'validityStatus');
    if (st === 'suspended' || st === 'planned') return false;
    const a = Date.parse(one(rec, 'overallStartTime')), b = Date.parse(one(rec, 'overallEndTime'));
    if (st !== 'active') { if (isFinite(a) && a > now) return false; if (isFinite(b) && b < now) return false; }
    return true;
  }
  const LORRY = /<(?:[\w-]+:)?vehicleType>(lorry|heavyGoodsVehicle|articulatedVehicle|trailer)</;

  const files = [], inc = [];
  const stats = { situations: 0, records: 0, skipped: 0, noLocation: 0 };
  for (const sit of all(xml, 'situation')) {
    stats.situations++;
    const recs = all(sit.body, 'situationRecord').map(r => ({ type: typeOf(r.attr), b: r.body }));
    stats.records += recs.length;
    const live = recs.filter(r => active(r.b));
    if (!live.length) { stats.skipped++; continue; }
    const startOf = r => iso(one(r.b, 'overallStartTime')) || iso(one(r.b, 'situationRecordCreationTime'));
    const st = live.map(startOf).filter(Boolean).sort()[0] || '';
    const en = live.map(r => iso(one(r.b, 'overallEndTime'))).filter(Boolean).sort().pop() || '';
    const works = recs.some(r => /MaintenanceWorks|ConstructionWorks|Roadworks/.test(r.type));
    const lorry = LORRY.test(sit.body);

    // files
    for (const r of live.filter(r => r.type === 'AbnormalTraffic')) {
      const pts = where(r.b); if (!pts) { stats.noLocation++; continue; }
      const kind = one(r.b, 'abnormalTrafficType');
      const len = +one(r.b, 'queueLength') || Math.round(lenOf(pts));
      if (len < 300) continue;
      const stand = kind === 'stationaryTraffic';
      files.push({ cc: 'BE', road: roadOf(pts), name: nameOf(pts), delay: Math.round(len * (3.6 / 20 - 3.6 / 100)), est: true, len,
        cs: null, ty: stand ? 'Stilstaand verkeer' : 'Langzaam rijdend verkeer', trend: '', st: startOf(r),
        segs: [{ h: stand || kind === 'queuingTraffic', p: simp(pts, 40).map(P) }] });
    }

    // ongeval, pech, obstakel
    const ev = live.find(r => /^(Accident|VehicleObstruction|AnimalPresenceObstruction|GeneralObstruction|EnvironmentalObstruction|InfrastructureDamageObstruction)$/.test(r.type));
    if (ev) {
      const pts = where(ev.b) || live.map(r => where(r.b)).find(Boolean);
      if (pts) {
        const t = ev.type === 'Accident' ? 'Ongeval' : ev.type === 'VehicleObstruction' ? 'Gestrand voertuig' : 'Obstakel op de weg';
        const p = pts[Math.floor(pts.length / 2)];
        inc.push({ cc: 'BE', t, sub: '', cause: '', com: '', lorry: false, st, en: '', p: P(p), line: null, road: roadOf(pts), name: nameOf(pts), slip: false });
      } else stats.noLocation++;
    }

    // afsluitingen (ook van rijstroken bij werken)
    const cl = live.filter(r => r.type === 'RoadOrCarriagewayOrLaneManagement')
      .map(r => ({ r, k: one(r.b, 'roadOrCarriagewayOrLaneManagementType'), open: one(r.b, 'numberOfOperationalLanes') }))
      .filter(x => /^(roadClosed|carriagewayClosures|laneClosures|doNotUseSpecifiedLanesOrCarriageways|closedPermanentlyForTheWinter)$/.test(x.k));
    if (cl.length) {
      const rank = x => x.k === 'roadClosed' || x.k === 'closedPermanentlyForTheWinter' ? 3 : x.k === 'carriagewayClosures' || x.open === '0' ? 2 : 1;
      const top = cl.sort((a, b) => rank(b) - rank(a))[0];
      const pts = where(top.r.b) || live.map(r => where(r.b)).find(Boolean);
      if (pts) {
        const sub = ['', 'Rijstrook dicht', 'Rijbaan dicht', 'Weg dicht'][rank(top)];
        const p = pts[Math.floor(pts.length / 2)];
        inc.push({ cc: 'BE', t: 'Afsluiting', sub, cause: works ? 'Wegwerkzaamheden' : '', com: '', lorry, st, en, p: P(p),
          line: pts.length > 1 ? simp(pts, 40).map(P) : null, road: roadOf(pts), name: nameOf(pts), slip: false });
      } else stats.noLocation++;
    }
  }
  const gen = iso(one(xml, 'publicationTime')) || new Date(now).toISOString();
  return { gen: gen.replace(/\.\d+Z$/, 'Z'), files: files.sort((a, b) => b.delay - a.delay), inc, stats };
}
if (typeof module !== 'undefined') module.exports = { computeBE, lambert72 };
