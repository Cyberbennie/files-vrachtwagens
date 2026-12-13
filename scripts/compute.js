// Rekent uit NDW-bestanden (DATEX II v3) de actuele files en meldingen.
// Werkt zowel in Node als in de browser: compute({meas, conf, actueel, afsl}, nowMs)
function compute(T, now) {
  now = now || Date.now();
  const r4 = x => Math.round(x * 1e4) / 1e4;
  const P = p => [r4(p[0]), r4(p[1])];
  function dist(a, b) { const dx = (a[1] - b[1]) * Math.cos(a[0] * Math.PI / 180) * 111320, dy = (a[0] - b[0]) * 110540; return Math.hypot(dx, dy); }
  function simp(pts, n) { if (pts.length <= n) return pts; const out = []; for (let i = 0; i < n; i++) out.push(pts[Math.round(i * (pts.length - 1) / (n - 1))]); return out; }
  function road(name) { const m = name.match(/(?:^|[^A-Za-z0-9])([AN])\s?0*(\d{1,3})(?![0-9])/); return m ? m[1] + m[2] : ""; }
  function dens(pts) { const out = [pts[0]]; for (let i = 1; i < pts.length; i++) { const d = dist(pts[i - 1], pts[i]); const n = Math.max(1, Math.floor(d / 50)); for (let k = 1; k <= n; k++) out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k / n, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k / n]); } return out; }
  const unesc = s => s.replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

  // 1. meetlocaties (configuratie)
  const sites = {};
  let m;
  const re = /<roa:measurementSite id="([^"]+)"[\s\S]*?<\/roa:measurementSite>/g;
  while ((m = re.exec(T.conf))) {
    const b = m[0];
    const name = unesc((b.match(/measurementSiteName><com:values><com:value lang="nl">([^<]*)/) || [])[1] || "");
    let len = 0; for (const x of b.matchAll(/lengthAffected>([\d.]+)/g)) len += +x[1];
    const pts = []; for (const x of b.matchAll(/posList>([^<]+)</g)) { const n = x[1].trim().split(/\s+/).map(Number); for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]); }
    sites[m[1]] = { name, len, pts };
  }
  // 2. reistijden
  const meas = {};
  const re2 = /measurementSiteReference targetClass="roa:MeasurementSite" id="([^"]+)"[\s\S]*?<\/roa:siteMeasurements>/g;
  while ((m = re2.exec(T.meas))) {
    const b = m[0];
    const tt = b.match(/<roa:travelTime [^>]*><roa:duration>([-\d.]+)/);
    const ref = b.match(/<roa:normallyExpectedTravelTime [^>]*><roa:duration>([-\d.]+)/);
    if (tt && ref) meas[m[1]] = [+tt[1], +ref[1]];
  }
  // 3. trage trajecten, overlap eruit, aaneensluitende samenvoegen
  const cand = [];
  for (const id in meas) {
    const s = sites[id]; if (!s || s.pts.length < 2 || s.len < 50 || s.len > 3000) continue;
    const [t, r] = meas[id]; if (!(t > 0 && r > 0)) continue;
    if (t > 1.5 * r && t - r >= 15) cand.push({ s, t, r, ns: s.len / r * 3.6, cs: s.len / t * 3.6 });
  }
  cand.sort((a, b) => a.s.len - b.s.len);
  const g = {}; const K = p => Math.round(p[0] * 2000) + "," + Math.round(p[1] * 1300);
  const slow = [];
  for (const c of cand) {
    const dp = dens(c.s.pts); let hit = 0;
    for (const p of dp) { const [a, b] = K(p).split(",").map(Number); let h = false; for (let da = -1; da <= 1 && !h; da++) for (let db = -1; db <= 1 && !h; db++) for (const q of (g[(a + da) + "," + (b + db)] || [])) if (dist(p, q) < 25) { h = true; break; } if (h) hit++; }
    if (hit / dp.length > 0.5) continue;
    slow.push(c); for (const p of dp) (g[K(p)] ||= []).push(p);
  }
  const par = slow.map((_, i) => i); const f = i => par[i] === i ? i : (par[i] = f(par[i]));
  const grid = {}; const key = p => Math.round(p[0] * 200) + "," + Math.round(p[1] * 130);
  const ends = o => [o.s.pts[0], o.s.pts[o.s.pts.length - 1]];
  slow.forEach((o, i) => { for (const p of ends(o)) (grid[key(p)] ||= []).push([i, p]); });
  slow.forEach((o, i) => { for (const p of ends(o)) { const [a, b] = key(p).split(",").map(Number); for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) for (const [j, q] of (grid[(a + da) + "," + (b + db)] || [])) if (j !== i && dist(p, q) < 150) par[f(i)] = f(j); } });
  const cl = {}; slow.forEach((o, i) => (cl[f(i)] ||= []).push(o));
  const files = [];
  for (const k in cl) {
    const segs = cl[k];
    const delay = segs.reduce((a, o) => a + o.t - o.r, 0), len = segs.reduce((a, o) => a + o.s.len, 0);
    if (delay < 60 || len < 300) continue;
    const named = segs.slice().sort((a, b) => b.s.len - a.s.len);
    let rd = ""; for (const o of named) { rd = road(o.s.name); if (rd) break; }
    files.push({ road: rd, name: named[0].s.name, delay: Math.round(delay), len: Math.round(len),
      ns: Math.round(len / segs.reduce((a, o) => a + o.r, 0) * 3.6), cs: Math.round(len / segs.reduce((a, o) => a + o.t, 0) * 3.6), n: segs.length,
      segs: segs.map(o => ({ c: Math.round(o.cs), n: Math.round(o.ns), p: simp(o.s.pts, 6).map(P) })) });
  }
  files.sort((a, b) => b.delay - a.delay);

  // 4. meldingen
  const ig = {}; for (const id in sites) { const s = sites[id]; const rd = road(s.name); if (!rd || !s.pts.length) continue; const p = s.pts[0]; (ig[Math.round(p[0] * 50) + "," + Math.round(p[1] * 30)] ||= []).push([rd, p]); }
  function near(p) { let best = null, bd = 1500; const a = Math.round(p[0] * 50), b = Math.round(p[1] * 30); for (let da = -1; da <= 1; da++) for (let db = -1; db <= 1; db++) for (const e of (ig[(a + da) + "," + (b + db)] || [])) { const d = dist(p, e[1]); if (d < bd) { bd = d; best = e; } } return best ? best[0] : ""; }
  // wegnummer: stem over punten langs de lijn (een begin- of eindpunt ligt vaak op een knooppunt)
  function roadFor(p, line) {
    const pts = line && line.length > 1 ? line : [p];
    const votes = {};
    pts.forEach((q, i) => { const r = near(q); if (r) votes[r] = (votes[r] || 0) + ((i === 0 || i === pts.length - 1) ? 0.5 : 1); });
    let best = "", bv = 0; for (const r in votes) if (votes[r] > bv) { bv = votes[r]; best = r; }
    return best;
  }
  const NL = { Accident: "Ongeval", VehicleObstruction: "Gestrand voertuig", AbnormalTraffic: "File / stilstaand verkeer", GeneralObstruction: "Obstakel op de weg", RoadOrCarriagewayOrLaneManagement: "Afsluiting" };
  const SUB = { roadClosed: "Weg dicht", carriagewayClosures: "Rijbaan dicht", laneClosures: "Rijstrook dicht", brokenDownVehicle: "Pechgeval", stationaryTraffic: "Stilstaand verkeer", queuingTraffic: "Langzaam rijdend verkeer" };
  const CAUSE = { roadMaintenance: "Wegwerkzaamheden", accident: "Ongeval" };
  function parseRecs(txt, onlyLorry) {
    const out = [];
    for (const mm of txt.matchAll(/<sit:situationRecord xsi:type="sit:([A-Za-z]+)" id="([^"]+)"[\s\S]*?<\/sit:situationRecord>/g)) {
      const b = mm[0], type = mm[1];
      const lorry = /vehicleType>lorry</.test(b);
      if (onlyLorry && !lorry) continue;
      const sub = (b.match(/<sit:(?:roadOrCarriagewayOrLaneManagementType|vehicleObstructionType|abnormalTrafficType|accidentType)>([^<]+)/) || [])[1] || "";
      const keep = ["Accident", "VehicleObstruction", "AbnormalTraffic", "GeneralObstruction"].includes(type) || (type === "RoadOrCarriagewayOrLaneManagement" && ["roadClosed", "carriagewayClosures"].includes(sub)) || lorry;
      if (!keep) continue;
      const st = (b.match(/overallStartTime>([^<]+)/) || [])[1], en = (b.match(/overallEndTime>([^<]+)/) || [])[1];
      if (st && Date.parse(st) > now) continue;
      if (en && Date.parse(en) < now) continue;
      let p = null, line = null;
      const pc = b.match(/<loc:latitude>([-\d.]+)<\/loc:latitude><loc:longitude>([-\d.]+)/);
      if (pc) p = [+pc[1], +pc[2]];
      const pl = b.match(/posList>([^<]+)</); if (pl) { const n = pl[1].trim().split(/\s+/).map(Number); const pts = []; for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]); line = simp(pts, 8).map(P); if (!p) p = pts[0]; }
      if (!p) continue;
      const cause = (b.match(/causeType>([^<]+)/) || [])[1] || "";
      const cdesc = unesc((b.match(/causeDescription><com:values><com:value lang="nl">([^<]+)/) || [])[1] || "");
      const com = unesc((b.match(/generalPublicComment><sit:comment><com:values><com:value lang="nl">([^<]+)/) || [])[1] || "");
      const carriage = (b.match(/<loc:carriageway>([a-zA-Z]+)<\/loc:carriageway>/) || [])[1] || "";
      out.push({ t: NL[type] || type, sub: SUB[sub] || "", cause: cdesc || CAUSE[cause] || "", com, lorry, st: st || "", en: en || "", p: P(p),
        line: (type === "RoadOrCarriagewayOrLaneManagement" || lorry) ? line : null, road: roadFor(p, line), slip: !!carriage && carriage !== "mainCarriageway" });
    }
    return out;
  }
  let inc = parseRecs(T.actueel, false).concat(parseRecs(T.afsl, true));
  // dubbele meldingen (zelfde melding in twee bestanden) eruit
  const seen = new Set();
  inc = inc.filter(x => { const k = [x.t, x.sub, x.st, x.p[0], x.p[1]].join("|"); if (seen.has(k)) return false; seen.add(k); return true; });
  // zelfde afsluiting in beide richtingen samenvoegen tot een melding
  const used = new Set();
  for (let i = 0; i < inc.length; i++) {
    const a = inc[i]; if (used.has(i) || !a.line || a.line.length < 2) continue;
    for (let j = i + 1; j < inc.length; j++) {
      const b = inc[j]; if (used.has(j) || !b.line || b.line.length < 2) continue;
      if (a.t !== b.t || a.sub !== b.sub || a.lorry !== b.lorry || a.cause !== b.cause || a.com !== b.com) continue;
      const a0 = a.line[0], a1 = a.line[a.line.length - 1], b0 = b.line[0], b1 = b.line[b.line.length - 1];
      if (dist(a0, b1) < 800 && dist(a1, b0) < 800) {
        used.add(j); a.both = true;
        if (!a.road && b.road) a.road = b.road;
        if (b.st && (!a.st || b.st < a.st)) a.st = b.st;
        break;
      }
    }
  }
  inc = inc.filter((_, i) => !used.has(i));
  const gen = (T.meas.match(/publicationTime>([^<]+)/) || [])[1] || new Date(now).toISOString();
  return { gen, files, inc, stats: { sites: Object.keys(sites).length, meas: Object.keys(meas).length } };
}
if (typeof module !== "undefined") module.exports = { compute };
