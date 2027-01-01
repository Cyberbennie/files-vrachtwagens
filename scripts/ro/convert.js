// Roemenië: rijverboden voor vrachtwagens boven 7,5 t (DN1: vanaf 7,5 t). Er is geen verbod in het hele land, alleen op deze wegen.
// Bron 1: Ordin 1249/132/2018 (ministeries MT en MAI), bijlage 1, zoals gewijzigd door 248/57/2022; tabel gelezen op euload.com (legis.511) en voor
//   juli en augustus vergeleken met trans.info (2022) en het CNAIR-bericht over 14-17 augustus 2026:
//   DN7 Pitești-Veștem: feestdagen 6-22, dag ervoor 18-22 (hele jaar); juli en augustus vrijdag 18-22, zaterdag en zondag 6-22.
//   A2 București-Constanța: 1 april t/m 30 september feestdagen 6-22, dag ervoor 16-22; juli en augustus naar Constanța vrijdag 12-22 en
//     zaterdag 6-22, naar București zondag 6-22 en maandag 12-22.
//   DN39 Agigea-Mangalia: 1 april t/m 30 september feestdagen 6-22, dag ervoor 16-22; juli en augustus vrijdag t/m zondag 6-22.
//     (CNAIR noemde voor vrijdag 14 augustus 2026, de dag voor een feestdag, 16-22. Wij houden de ruimere tijd uit het besluit aan.)
//   DN22C Murfatlar-Cernavodă, alleen die kant op: juli en augustus zondag 6-22.
//   Dagen die de regering vrij geeft tussen een feestdag en een weekend tellen als feestdag (art. 2 lid 2): zie BRUG.
// Bron 2: Ordin 647/127/2016, bijlage 1 (DN1, hele jaar; tijden zoals in economica.net van 30-11-2026):
//   Otopeni-Ploiești: maandag t/m donderdag 6-22, vrijdag t/m zondag de hele dag;
//   Ploiești-Brașov: idem, maar op vrijdag en zaterdag vrij van 1 tot 5 uur.
// Feestdagen: Codul muncii art. 139.
// ELK JAAR IN DECEMBER NAKIJKEN: BRUG, de vrije dagen die de regering vaststelt (2027: HG 1060/2026). Zonder die dagen klopt de rest gewoon.
//
// banRO(nowMs) -> {now: [{r, k, st, en}], next: [{r, k, st, en}], dn1: {now: [...], next: [...]}}
// r = weg (sleutel, zie RO_ROADS in site/app.js); k = 'hol' (feestdag), 'br' (brugdag), 'eve' (dag voor een feestdag), 'wk' (zomerweekend) of '' (DN1)
// next = alles wat binnen 12 uur na de eerstvolgende periode begint; dn1 staat apart, omdat dat verbod bijna altijd geldt
const HOUR = 3600e3, DAY = 24 * HOUR;
const isoRO = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');
const BRUG = { 2027: [[1, 8], [5, 31], [11, 29]] };

// dag (UTC-middernacht) + uur in Roemeense tijd -> UTC in ms
function bucharestUTC(day, h) {
  const y = new Date(day).getUTCFullYear(), lastSun = mo => Date.UTC(y, mo, 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay()), t = day + h * HOUR;
  return t - (t >= lastSun(2) + 3 * HOUR && t < lastSun(9) + 4 * HOUR ? 3 : 2) * HOUR;
}
// orthodox Pasen (juliaanse kalender + 13 dagen, goed van 1900 tot 2100)
function easterRO(y) {
  const d = (19 * (y % 19) + 15) % 30, e = (2 * (y % 4) + 4 * (y % 7) - d + 34) % 7, n = d + e + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1) + 13 * DAY;
}
function holidaysRO(y) {
  const fixed = [[1, 1], [1, 2], [1, 6], [1, 7], [1, 24], [5, 1], [6, 1], [8, 15], [11, 30], [12, 1], [12, 25], [12, 26]], e = easterRO(y);
  return new Set([...fixed.map(([m, d]) => Date.UTC(y, m - 1, d)), e - 2 * DAY, e, e + DAY, e + 49 * DAY, e + 50 * DAY]);
}
// weekend: per weekdag (0 = zondag) het uur waarop het verbod in juli en augustus begint; het eindigt altijd om 22 uur
const ROADS = {
  A2C: { eve: 16, season: true, wk: { 5: 12, 6: 6 } },
  A2B: { eve: 16, season: true, wk: { 0: 6, 1: 12 } },
  DN7: { eve: 18, season: false, wk: { 5: 18, 6: 6, 0: 6 } },
  DN39: { eve: 16, season: true, wk: { 5: 6, 6: 6, 0: 6 } },
  DN22C: { wk: { 0: 6 } },
};
function banDaysRO(y) {
  const hol = new Set([...holidaysRO(y), Date.UTC(y + 1, 0, 1)]), br = new Set((BRUG[y] || []).map(([m, d]) => Date.UTC(y, m - 1, d))), out = [];
  for (let d = Date.UTC(y, 0, 1); d < Date.UTC(y + 1, 0, 1); d += DAY) {
    const wd = new Date(d).getUTCDay(), mo = new Date(d).getUTCMonth();
    for (const [r, R] of Object.entries(ROADS)) {
      const c = [];
      if (R.eve && (!R.season || (mo >= 3 && mo <= 8))) {
        if (hol.has(d)) c.push([6, 'hol']);
        else if (br.has(d)) c.push([6, 'br']);
        else if (hol.has(d + DAY)) c.push([R.eve, 'eve']);
      }
      if ((mo === 6 || mo === 7) && wd in R.wk) c.push([R.wk[wd], 'wk']);
      if (!c.length) continue;
      const [h, k] = c.sort((a, b) => a[0] - b[0])[0];   // gelden er twee regels, dan de langste
      out.push({ r, k, st: bucharestUTC(d, h), en: bucharestUTC(d, 22) });
    }
  }
  return out;
}
// DN1: de week als blokken vanaf maandag 0 uur, in uren; een blok mag over middernacht lopen
const DN1 = { DN1P: [[6, 22], [30, 46], [54, 70], [78, 94], [96, 168]], DN1B: [[6, 22], [30, 46], [54, 70], [78, 94], [96, 97], [101, 121], [125, 168]] };
function dn1RO(from) {
  const t = new Date(from), monday = Date.UTC(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate()) - ((t.getUTCDay() + 6) % 7) * DAY, out = [];
  const at = h => bucharestUTC(monday + Math.floor(h / 24) * DAY, h % 24);
  for (const r in DN1) for (const w of [-168, 0, 168]) for (const [a, b] of DN1[r]) out.push({ r, k: '', st: at(w + a), en: at(w + b) });
  return out;
}
function banRO(now) {
  const y = new Date(now).getUTCFullYear(), f = p => ({ r: p.r, k: p.k, st: isoRO(p.st), en: isoRO(p.en) });
  const split = (per, span) => {
    const next = per.filter(p => p.st > now).sort((a, b) => a.st - b.st);
    return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: next.filter(p => p.st - next[0].st < span).map(f) };
  };
  const dn1 = split(dn1RO(now), 365 * DAY);
  dn1.next = dn1.next.filter((p, i, l) => l.findIndex(q => q.r === p.r) === i);   // per stuk weg de eerstvolgende
  return { ...split([...banDaysRO(y), ...banDaysRO(y + 1)], 12 * HOUR), dn1 };
}

if (typeof module !== 'undefined') module.exports = { banRO, banDaysRO, holidaysRO, easterRO };
