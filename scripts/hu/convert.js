// Hongarije: rijverbod voor vrachtwagens en combinaties > 7,5 t op alle openbare wegen.
// Bron: 190/2008. (VII. 29.) Korm. rendelet, 2. §, zoals gewijzigd door 766/2026. (XII. 23.) (geldt sinds 24-12-2026):
//   zon- en feestdagen: 6-22 uur; 1 juli t/m 31 augustus ook zaterdag 15-22 uur (als die zaterdag geen werkdag is);
//   4 november t/m 1 maart: niet voor internationaal vervoer met minstens Euro 6 (w: true).
// Tot 24-12-2026 begon het verbod al om 22 uur op de avond ervoor en was Euro 3 genoeg; veel sites (ook wko.at) noemen dat nog.
// Feestdagen: Mt. (wet I van 2012) 102. §, plus 24 december (gemeld door MKFE en NiT Hungary voor 2026).
// Nakijken: elk jaar of er een zaterdag in juli of augustus als werkdag is aangewezen (voor 2027 niet gevonden). De minister kan het verbod
// tijdelijk opschorten of tot twee dagen verlengen, en bij hittealarm 3 geldt het niet; dat zit er niet in.
//
// banHU(nowMs) -> {now: [{k, st, en, w}], next: [{k, st, en, w}]}     next = de eerstvolgende periode
// k = 'hol' (feestdag), 'sun' (zondag) of 'sat' (zaterdag in juli en augustus)
const HOUR = 3600e3, DAY = 24 * HOUR;
const isoHU = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');

// dag (UTC-middernacht) + uur in Hongaarse tijd -> UTC in ms
function budapestUTC(day, h) {
  const y = new Date(day).getUTCFullYear(), lastSun = mo => Date.UTC(y, mo, 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay()), t = day + h * HOUR;
  return t - (t >= lastSun(2) + 2 * HOUR && t < lastSun(9) + 3 * HOUR ? 2 : 1) * HOUR;
}
function easterHU(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
function holidaysHU(y) {
  const fixed = [[1, 1], [3, 15], [5, 1], [8, 20], [10, 23], [11, 1], [12, 24], [12, 25], [12, 26]], e = easterHU(y);
  return new Set([...fixed.map(([m, d]) => Date.UTC(y, m - 1, d)), e - 2 * DAY, e + DAY, e + 50 * DAY]);   // Goede Vrijdag, paas- en pinkstermaandag; Pasen en Pinksteren zelf zijn zondagen
}
function banDaysHU(y) {
  const hol = holidaysHU(y), out = [];
  for (let d = Date.UTC(y, 0, 1); d < Date.UTC(y + 1, 0, 1); d += DAY) {
    const wd = new Date(d).getUTCDay(), mo = new Date(d).getUTCMonth(), w = d >= Date.UTC(y, 10, 4) || d <= Date.UTC(y, 2, 1);
    const add = (k, a) => out.push({ k, st: budapestUTC(d, a), en: budapestUTC(d, 22), w });
    if (hol.has(d) || wd === 0) add(hol.has(d) ? 'hol' : 'sun', 6);
    else if (wd === 6 && (mo === 6 || mo === 7)) add('sat', 15);
  }
  return out;
}
function banHU(now) {
  const y = new Date(now).getUTCFullYear(), per = [...banDaysHU(y), ...banDaysHU(y + 1)], f = p => ({ k: p.k, st: isoHU(p.st), en: isoHU(p.en), w: p.w });
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: per.filter(p => p.st > now).slice(0, 1).map(f) };
}

if (typeof module !== 'undefined') module.exports = { banHU, banDaysHU, holidaysHU };
