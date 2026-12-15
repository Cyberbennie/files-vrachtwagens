// Oostenrijk: er is (nog) GEEN open live bron zonder account. De verkeersmeldingen van ASFINAG (snelwegen) en EVIS.AT
// (ook andere wegen) vragen een aanmelding of een contract. Wat hier wel in zit, komt uit de wet en uit openbare kalenders:
// - ban: rijverbod voor vrachtwagens in heel Oostenrijk (StVO § 42): za 15:00-24:00, zo en feestdagen 00:00-22:00,
//   en elke nacht 22:00-05:00 (nachtrijverbod, staat als vaste tekst op de site)
// - dose: doseerdagen (Blockabfertigung) bij Kufstein-Nord, A12 richting zuiden, vanaf 05:00 (kalender Land Tirol)
// - inc: op de kaart (tabblad Vrachtwagen) de doseerplek Kufstein-Nord als er binnen 7 dagen gedoseerd wordt,
//   en altijd de Luegbrücke (A13 Brenner) met een verwijzing naar de rijverbod-kalender van ASFINAG
// computeAT(nowMs) -> {gen, static: true, files: [], inc, ban, dose}

// Doseerdagen Kufstein-Nord. NIEUW JAAR? Land Tirol publiceert de kalender (meestal augustus voor het 1e kwartaal,
// begin december voor het hele jaar): https://www.tirol.gv.at/verkehr/verkehrs-und-seilbahnrecht/lkw-dosierung/
// Er komen soms extra (onaangekondigde) doseringen bij, bv. na ongevallen; die staan hier niet in.
const DOSE = [
  // 2027: Dosierkalender 2027 van Land Tirol (persbericht 3 december 2026), 36 dagen
  '2027-01-07', '2027-01-11', '2027-01-18', '2027-01-25', '2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22',
  '2027-03-01', '2027-03-08', '2027-03-15', '2027-05-03', '2027-05-07', '2027-05-18', '2027-05-19', '2027-05-20',
  '2027-05-24', '2027-05-28', '2027-05-31', '2027-06-03', '2027-07-05', '2027-07-12', '2027-07-19', '2027-07-26',
  '2027-09-06', '2027-09-13', '2027-09-20', '2027-09-27', '2027-10-05', '2027-10-25', '2027-10-27', '2027-11-02',
  '2027-11-10', '2027-11-17', '2027-11-24', '2027-12-09'
];
const KUFSTEIN = [47.5965, 12.1756];  // aansluiting Kufstein-Nord, A12 (OpenStreetMap)
const LUEG = [47.0280, 11.4905];      // Luegbrücke, A13 Brenner Autobahn (OpenStreetMap)

// Oostenrijkse wettijd -> UTC (CET/CEST, zelfde regels als de rest van de EU)
function viennaUTC(y, m, d, h) {
  const lastSun = mo => { const x = new Date(Date.UTC(y, mo, 31)); return 31 - x.getUTCDay(); };
  const t = Date.UTC(y, m - 1, d, h);
  const summer = t >= Date.UTC(y, 2, lastSun(2), 1 + 1) && t < Date.UTC(y, 9, lastSun(9), 1 + 2);
  return t - (summer ? 2 : 1) * 3600000;
}
// wettelijke feestdagen (Karfreitag telt als werkdag)
function holidaysAT(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const em = Math.floor((h + l - 7 * m + 114) / 31), ed = ((h + l - 7 * m + 114) % 31) + 1;
  const easter = Date.UTC(y, em - 1, ed), plus = n => new Date(easter + n * 864e5);
  const fix = (mo, da) => new Date(Date.UTC(y, mo - 1, da));
  return [fix(1, 1), fix(1, 6), plus(1), fix(5, 1), plus(39), plus(50), plus(60), fix(8, 15), fix(10, 26), fix(11, 1), fix(12, 8), fix(12, 25), fix(12, 26)];
}
// weekend- en feestdagverbod (zonder het nachtrijverbod, dat elke nacht geldt)
function banPeriods(now) {
  const y0 = new Date(now).getUTCFullYear(), per = [];
  for (const y of [y0 - 1, y0, y0 + 1]) {
    for (let t = Date.UTC(y, 0, 1); t < Date.UTC(y + 1, 0, 1); t += 864e5) {
      const d = new Date(t), mo = d.getUTCMonth() + 1, da = d.getUTCDate();
      if (d.getUTCDay() === 6) per.push({ k: 'we', st: viennaUTC(y, mo, da, 15), en: viennaUTC(y, mo, da, 24) });
      if (d.getUTCDay() === 0) per.push({ k: 'we', st: viennaUTC(y, mo, da, 0), en: viennaUTC(y, mo, da, 22) });
    }
    for (const d of holidaysAT(y)) per.push({ k: 'hol', st: viennaUTC(y, d.getUTCMonth() + 1, d.getUTCDate(), 0), en: viennaUTC(y, d.getUTCMonth() + 1, d.getUTCDate(), 22) });
  }
  // aaneensluitende of overlappende stukken samenvoegen (za 15-24 + zo 0-22; feestdag op maandag na het weekend blijft apart:
  // daartussen zit het nachtrijverbod, niet het weekendverbod)
  per.sort((a, b) => a.st - b.st);
  const out = [];
  for (const p of per) { const q = out[out.length - 1]; if (q && p.st <= q.en) { q.en = Math.max(q.en, p.en); if (p.k === 'hol') q.k = 'hol'; } else out.push({ ...p }); }
  return out;
}
const isoT = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
function banAT(now) {
  now = now || Date.now();
  const per = banPeriods(now);
  const cur = per.filter(p => p.st <= now && p.en > now);
  const nxt = per.find(p => p.st > now);
  const f = p => p && { k: p.k, st: isoT(p.st), en: isoT(p.en) };
  return { now: cur.map(f), next: f(nxt) };
}
// eerstvolgende doseerdag (vandaag telt mee tot 12:00; doseren begint om 05:00 en duurt gemiddeld ruim 4 uur)
function nextDose(now) {
  now = now || Date.now();
  for (const s of DOSE) {
    const [y, m, d] = s.split('-').map(Number);
    if (viennaUTC(y, m, d, 12) > now) return { st: isoT(viennaUTC(y, m, d, 5)), today: viennaUTC(y, m, d, 0) <= now };
  }
  return null;
}
function computeAT(now) {
  now = now || Date.now();
  const r4 = x => Math.round(x * 1e4) / 1e4;
  const P = p => [r4(p[0]), r4(p[1])];
  const dose = nextDose(now);
  const inc = [];
  if (dose && Date.parse(dose.st) - now < 7 * 864e5)
    inc.push({ cc: 'AT', t: 'Afsluiting', sub: 'Doseren vrachtwagens', cause: '', com: '', lorry: true, info: 'dose', st: dose.st, en: '',
      p: P(KUFSTEIN), road: 'A12', name: 'Kufstein-Nord → Innsbruck', both: false, slip: false });
  inc.push({ cc: 'AT', t: 'Afsluiting', sub: 'Extra rijverboden mogelijk', cause: '', com: '', lorry: true, info: 'lueg', st: '', en: '',
    p: P(LUEG), road: 'A13', name: 'Luegbrücke (Brenner)', both: true, slip: false });
  return { gen: isoT(now), static: true, files: [], inc, ban: banAT(now), dose, stats: { doseDays: DOSE.length, lastDose: DOSE[DOSE.length - 1] } };
}
if (typeof module !== 'undefined') module.exports = { computeAT, banAT, banPeriods, holidaysAT, nextDose, DOSE };
