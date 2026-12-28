// Slowakije: rijverbod voor vrachtwagens > 7,5 t, en > 3,5 t met aanhanger, op snelwegen (D), wegen voor motorvoertuigen en hoofdwegen (cesty I. triedy).
// Bron: wet 8/2009 Z. z., § 39 lid 1 en 2, met de tijden die sinds 1 september 2026 gelden (wijziging 131/2026 Z. z.):
//   zondag en de laatste van meerdere rustdagen achter elkaar: 6-22 uur; één losse rustdag na een werkdag: 6-22 uur;
//   de eerste van meerdere rustdagen: 9-19 uur; zaterdag na een werkdag, van 1 juli t/m 31 augustus: 9-19 uur.
//   Voor de dagen ertussen (bv. 25 december) noemt de wet geen verbod; vakbladen lezen het ook zo.
// Rustdagen: wet 241/1993 Z. z., § 2 (ook elke zondag). Géén rustdag zijn 1 september, 28 oktober en 17 november.
// 8 mei en 15 september waren alleen in 2026 geen rustdag (§ 4b).
// Alles wordt uitgerekend; er hoeft geen jaarlijkse kalender bijgewerkt te worden, alleen bij nieuwe regels.
//
// banSK(nowMs) -> {now: [{k, st, en}], next}     k = 'hol' (feestdag), 'sun' (zondag) of 'sum' (zaterdag in de zomer)
const HOUR = 3600e3, DAY = 24 * HOUR;
const isoSK = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');

// dag (UTC-middernacht) + uur in Slowaakse tijd -> UTC in ms
function bratislavaUTC(day, h) {
  const y = new Date(day).getUTCFullYear(), lastSun = mo => Date.UTC(y, mo, 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay()), t = day + h * HOUR;
  return t - (t >= lastSun(2) + 2 * HOUR && t < lastSun(9) + 3 * HOUR ? 2 : 1) * HOUR;
}
function easterSK(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
function holidaysSK(y) {
  const e = easterSK(y), fixed = [[1, 1], [1, 6], [5, 1], [7, 5], [8, 29], [11, 1], [12, 24], [12, 25], [12, 26]];
  if (y !== 2026) fixed.push([5, 8], [9, 15]);
  return new Set([...fixed.map(([m, d]) => Date.UTC(y, m - 1, d)), e - 2 * DAY, e + DAY]);
}
function banDaysSK(y) {
  const hol = new Set([...holidaysSK(y - 1), ...holidaysSK(y), ...holidaysSK(y + 1)]), out = [];
  const wd = d => new Date(d).getUTCDay(), rest = d => hol.has(d) || wd(d) === 0;
  for (let d = Date.UTC(y, 0, 1); d < Date.UTC(y + 1, 0, 1); d += DAY) {
    const mo = new Date(d).getUTCMonth(), before = rest(d - DAY), after = rest(d + DAY);
    let per = null;
    if (wd(d) === 0 || (rest(d) && !after)) per = [6, 22];           // zondag, laatste of enige rustdag
    else if (rest(d) && !before) per = [9, 19];                      // eerste van meerdere rustdagen
    else if (!rest(d) && wd(d) === 6 && (mo === 6 || mo === 7) && !before) per = [9, 19];
    if (per) out.push({ k: hol.has(d) ? 'hol' : wd(d) === 0 ? 'sun' : 'sum', st: bratislavaUTC(d, per[0]), en: bratislavaUTC(d, per[1]) });
  }
  return out;
}
function banSK(now) {
  const y = new Date(now).getUTCFullYear(), per = [...banDaysSK(y), ...banDaysSK(y + 1)], f = p => ({ k: p.k, st: isoSK(p.st), en: isoSK(p.en) });
  const next = per.find(p => p.st > now);
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: next ? f(next) : null };
}

if (typeof module !== 'undefined') module.exports = { banSK, banDaysSK, holidaysSK };
