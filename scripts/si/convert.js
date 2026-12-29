// Slovenië: rijverbod voor vrachtwagens en combinaties > 7,5 t op de snelwegen (A), autowegen (H) en de hoofdwegen uit de lijst (35 trajecten).
// Bron: Odredba o omejitvi prometa na cestah v Republiki Sloveniji (Uradni list RS 75/2011, laatst gewijzigd 67/2025), art. 2 en 4:
//   zon- en feestdagen (dela prosti dnevi): 8-22 uur; Goede Vrijdag: 14-22 uur;
//   toeristenseizoen (laatste weekend van juni t/m eerste weekend van september): zaterdag 8-13 uur,
//   en op de wegen naar de kust en naar Jelšane (art. 4 lid 1 punt 11-14 en 22) zaterdag 6-16 uur.
//   Een weekend telt als zaterdag én zondag in die maand vallen; zo rekenden promet.si (29-6 t/m 8-9-2024) en 24ur.com (28-6 t/m 7-9-2025) het ook.
// Vrije dagen: de lijst op promet.si. Feestdagen waarop gewoon gewerkt wordt (8 juni, 17 augustus, 15 september, 23 september en 23 november) staan daar niet bij.
// Alles wordt uitgerekend; er hoeft geen jaarlijkse kalender bijgewerkt te worden, alleen bij nieuwe regels.
//
// banSI(nowMs) -> {now: [{k, st, en}], next: [{k, st, en}]}     next = de eerstvolgende periode(n) die dag
// k = 'hol' (feestdag), 'sun' (zondag), 'gf' (Goede Vrijdag), 'sat' (zaterdag in het seizoen) of 'sea' (idem, wegen naar de kust en Jelšane)
const HOUR = 3600e3, DAY = 24 * HOUR;
const isoSI = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');

// dag (UTC-middernacht) + uur in Sloveense tijd -> UTC in ms
function ljubljanaUTC(day, h) {
  const y = new Date(day).getUTCFullYear(), lastSun = mo => Date.UTC(y, mo, 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay()), t = day + h * HOUR;
  return t - (t >= lastSun(2) + 2 * HOUR && t < lastSun(9) + 3 * HOUR ? 2 : 1) * HOUR;
}
function easterSI(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
function holidaysSI(y) {
  const fixed = [[1, 1], [1, 2], [2, 8], [4, 27], [5, 1], [5, 2], [6, 25], [8, 15], [10, 31], [11, 1], [12, 25], [12, 26]];
  return new Set([...fixed.map(([m, d]) => Date.UTC(y, m - 1, d)), easterSI(y) + DAY]);   // Pasen en Pinksteren zelf zijn zondagen
}
function banDaysSI(y) {
  const hol = holidaysSI(y), goodFriday = easterSI(y) - 2 * DAY, out = [], wd = d => new Date(d).getUTCDay();
  let first = Date.UTC(y, 5, 30); while (wd(first) !== 0) first -= DAY; first -= DAY;     // zaterdag van het laatste hele weekend van juni
  let last = Date.UTC(y, 8, 1); while (wd(last) !== 6) last += DAY;                       // zaterdag van het eerste hele weekend van september
  for (let d = Date.UTC(y, 0, 1); d < Date.UTC(y + 1, 0, 1); d += DAY) {
    const add = (k, a, b) => out.push({ k, st: ljubljanaUTC(d, a), en: ljubljanaUTC(d, b) }), rest = hol.has(d) || wd(d) === 0;
    if (wd(d) === 6 && d >= first && d <= last) { add('sea', 6, 16); if (!rest) add('sat', 8, 13); }
    if (rest) add(hol.has(d) ? 'hol' : 'sun', 8, 22);
    else if (d === goodFriday) add('gf', 14, 22);
  }
  return out;
}
function banSI(now) {
  const y = new Date(now).getUTCFullYear(), per = [...banDaysSI(y), ...banDaysSI(y + 1)], f = p => ({ k: p.k, st: isoSI(p.st), en: isoSI(p.en) });
  const next = per.filter(p => p.st > now);
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: next.filter(p => p.st - next[0].st < 12 * HOUR).map(f) };
}

if (typeof module !== 'undefined') module.exports = { banSI, banDaysSI, holidaysSI };
