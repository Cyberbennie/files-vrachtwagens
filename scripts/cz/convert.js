// Tsjechië: rijverbod voor vrachtwagens > 7,5 t, en > 3,5 t met aanhanger, op snelwegen (D) en hoofdwegen (silnice I. třídy).
// Bron: wet 361/2000 Sb., § 43 lid 1:
//   a) zondagen en andere rustdagen 13-22 uur; b) zaterdag 7-13 uur en c) vrijdag 17-21 uur, allebei van 1 juli t/m 31 augustus.
// Rustdagen: wet 245/2000 Sb., § 1 t/m 3 (alle staatsfeestdagen en overige feestdagen, ook 24 december en Goede Vrijdag).
// Alles wordt uitgerekend; er hoeft geen jaarlijkse kalender bijgewerkt te worden, alleen bij nieuwe regels.
//
// banCZ(nowMs) -> {now: [{k, st, en}], next}     k = 'hol' (feestdag), 'sun' (zondag) of 'sum' (vrijdag/zaterdag in de zomer)
const HOUR = 3600e3, DAY = 24 * HOUR;
const isoCZ = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');

// dag (UTC-middernacht) + uur in Tsjechische tijd -> UTC in ms
function pragueUTC(day, h) {
  const y = new Date(day).getUTCFullYear(), lastSun = mo => Date.UTC(y, mo, 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay()), t = day + h * HOUR;
  return t - (t >= lastSun(2) + 2 * HOUR && t < lastSun(9) + 3 * HOUR ? 2 : 1) * HOUR;
}
function easterCZ(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
function holidaysCZ(y) {
  const e = easterCZ(y), fixed = [[1, 1], [5, 1], [5, 8], [7, 5], [7, 6], [9, 28], [10, 28], [11, 17], [12, 24], [12, 25], [12, 26]];
  return new Set([...fixed.map(([m, d]) => Date.UTC(y, m - 1, d)), e - 2 * DAY, e + DAY]);
}
function banDaysCZ(y) {
  const hol = holidaysCZ(y), out = [];
  for (let d = Date.UTC(y, 0, 1); d < Date.UTC(y + 1, 0, 1); d += DAY) {
    const wd = new Date(d).getUTCDay(), mo = new Date(d).getUTCMonth(), summer = mo === 6 || mo === 7, h = hol.has(d), per = [];
    if (wd === 6 && summer) per.push([7, 13]);
    if (h || wd === 0) per.push([13, 22]);
    else if (wd === 5 && summer) per.push([17, 21]);      // op een feestdag valt dit al binnen 13-22 uur
    if (!per.length) continue;
    // een feestdag op een zomerse zaterdag: 7-13 en 13-22 sluiten op elkaar aan
    out.push({ k: h ? 'hol' : wd === 0 ? 'sun' : 'sum', st: pragueUTC(d, per[0][0]), en: pragueUTC(d, per[per.length - 1][1]) });
  }
  return out;
}
function banCZ(now) {
  const y = new Date(now).getUTCFullYear(), per = [...banDaysCZ(y), ...banDaysCZ(y + 1)], f = p => ({ k: p.k, st: isoCZ(p.st), en: isoCZ(p.en) });
  const next = per.find(p => p.st > now);
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: next ? f(next) : null };
}

if (typeof module !== 'undefined') module.exports = { banCZ, banDaysCZ, holidaysCZ };
