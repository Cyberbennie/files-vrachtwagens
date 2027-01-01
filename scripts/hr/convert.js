// Kroatië: rijverboden voor vrachtwagens boven 7,5 t (en voertuigen of combinaties langer dan 14 m). Er is geen verbod in het hele land en niet op snelwegen.
// Bron: Naredba o ograničenju prometa na cestama (ministerie, april 2009, nr. 1440), gelezen op
//   https://www.hak.hr/info/korisne-informacije/zabrane-za-teretna-vozila/ en vergeleken met de HAK-kalender 2026 (zie test.js).
//   KUST = de D8 en andere wegen uit punt I (lijst in site/i18n.js, hr.roads):
//     15 juni t/m 15 september zaterdag 4-14 en zondag 12-23;
//     Goede Vrijdag en de dag voor een feestdag 15-23, feestdag 14-23;
//     feestdag op vrijdag of zaterdag: ook zondag 12-23; feestdag op zondag of maandag: de vrijdag ervoor 15-23 (in plaats van de dag ervoor).
//     Pasen volgens de kalender: vrijdag en zaterdag 15-23, zondag en maandag 14-23.
//     Op een feestdag in een zomerweekend geldt in de kalender op zaterdag alleen 14-23; op zondag houden wij de langste tijd (12-23) aan.
//   D2 Varaždin - Dubrava Križovljanska (punt III): elke zondag 6-22.
// Feestdagen: Zakon o blagdanima (NN 110/2019), art. 1. Er is geen jaarlijkse kalender nodig, alleen bij nieuwe regels aanpassen.
//
// banHR(nowMs) -> {now: [{r, k, st, en}], next: [{r, k, st, en}]}
// r = 'KUST' of 'D2'; k = 'hol' (feestdag), 'eve' (voor een feestdag), 'we' (zondag na een feestdag), 'su' (zomerweekend), 'd2' (elke zondag)
// next = per weg de eerstvolgende periode
const HOUR = 3600e3, DAY = 24 * HOUR;
const isoHR = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');

// dag (UTC-middernacht) + uur in Kroatische tijd -> UTC in ms
function zagrebUTC(day, h) {
  const y = new Date(day).getUTCFullYear(), lastSun = mo => Date.UTC(y, mo, 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay()), t = day + h * HOUR;
  return t - (t >= lastSun(2) + 2 * HOUR && t < lastSun(9) + 3 * HOUR ? 2 : 1) * HOUR;
}
// westers Pasen (Meeus)
function easterHR(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - c % 4) % 7, n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
function holidaysHR(y) {
  const fixed = [[1, 1], [1, 6], [5, 1], [5, 30], [6, 22], [8, 5], [8, 15], [11, 1], [11, 18], [12, 25], [12, 26]], e = easterHR(y);
  return new Set([...fixed.map(([m, d]) => Date.UTC(y, m - 1, d)), e, e + DAY, e + 60 * DAY]);
}
function banDaysHR(y) {
  const hol = new Set([...holidaysHR(y - 1), ...holidaysHR(y), ...holidaysHR(y + 1)]), e = easterHR(y), out = [];
  const wd = d => new Date(d).getUTCDay();
  for (let d = Date.UTC(y, 0, 1); d < Date.UTC(y + 1, 0, 1); d += DAY) {
    const w = wd(d), c = [], summer = d >= Date.UTC(y, 5, 15) && d <= Date.UTC(y, 8, 15);
    if (hol.has(d)) c.push([14, 23, 'hol']);
    else if (d === e - 2 * DAY || d === e - DAY) c.push([15, 23, 'eve']);
    else if ((hol.has(d + DAY) && w !== 6 && w !== 0) || (w === 5 && (hol.has(d + 2 * DAY) || hol.has(d + 3 * DAY)))) c.push([15, 23, 'eve']);
    if (w === 0 && (hol.has(d - DAY) || hol.has(d - 2 * DAY))) c.push([12, 23, 'we']);
    if (summer && w === 6 && !hol.has(d)) c.push([4, 14, 'su']);
    if (summer && w === 0) c.push([12, 23, 'su']);
    if (c.length) {
      const [a, b, k] = c.sort((p, q) => p[0] - q[0])[0];   // gelden er twee regels, dan de langste
      out.push({ r: 'KUST', k, st: zagrebUTC(d, a), en: zagrebUTC(d, b) });
    }
    if (w === 0) out.push({ r: 'D2', k: 'd2', st: zagrebUTC(d, 6), en: zagrebUTC(d, 22) });
  }
  return out;
}
function banHR(now) {
  const y = new Date(now).getUTCFullYear(), per = [...banDaysHR(y), ...banDaysHR(y + 1)], f = p => ({ r: p.r, k: p.k, st: isoHR(p.st), en: isoHR(p.en) });
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: ['KUST', 'D2'].map(r => per.find(p => p.r === r && p.st > now)).filter(Boolean).sort((a, b) => a.st - b.st).map(f) };
}

if (typeof module !== 'undefined') module.exports = { banHR, banDaysHR, holidaysHR, easterHR };
