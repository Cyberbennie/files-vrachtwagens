// Bulgarije: rijverboden voor vrachtwagens boven 12 t. Er is geen vast weekendverbod: wegbeheerder API (АПИ) maakt de tijden per feestdag bekend,
// op A1 Trakia, A2 Hemus (Sofia - km 87), A3 Struma en weg I-1 Simitli - Kresna (km 376-402).
// PERIODES zijn dus geen rekenregel, maar de bekendgemaakte tijden. Na elk nieuw bericht van API aanvullen (api.bg, traffic.api.bg);
// zomer 2026 had ook gewone weekends (vrijdag 16-23, zondag 15.30-22). Voor 2027 is op 1-1-2027 alleen de jaarwisseling bekend.
// Bron jaarwisseling: bericht API van 29-12-2026, gelezen op focus-news.net en fakti.bg. De regels van 2026 (op pirinsko.com) staan als tekst in site/i18n.js.
//
// banBG(nowMs) -> {now: [{k, st, en}], next: {k, st, en} of null}; k = 'out' (Sofia uit) of 'in' (richting Sofia)
const HOUR = 3600e3;
// [dag, van, tot, richting] in Bulgaarse tijd; halve uren mogen (15.5)
const PERIODES = [
  ['2026-12-31', 15, 20, 'out'],
  ['2027-01-01', 9, 14, 'out'],
  ['2027-01-03', 12, 20, 'in'],
];
const isoBG = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');

// dag + uur in Bulgaarse tijd -> UTC in ms (zomertijd van de laatste zondag van maart tot de laatste van oktober)
function sofiaUTC(dag, h) {
  const d = Date.parse(dag), y = new Date(d).getUTCFullYear(), lastSun = mo => Date.UTC(y, mo, 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay()), t = d + h * HOUR;
  return t - (t >= lastSun(2) + 3 * HOUR && t < lastSun(9) + 4 * HOUR ? 3 : 2) * HOUR;
}
function banBG(now, periodes = PERIODES) {
  const per = periodes.map(([d, a, b, k]) => ({ k, st: sofiaUTC(d, a), en: sofiaUTC(d, b) })).sort((a, b) => a.st - b.st), f = p => ({ k: p.k, st: isoBG(p.st), en: isoBG(p.en) });
  const next = per.find(p => p.st > now);
  return { now: per.filter(p => p.st <= now && p.en > now).map(f), next: next ? f(next) : null };
}

if (typeof module !== 'undefined') module.exports = { banBG, sofiaUTC, PERIODES };
