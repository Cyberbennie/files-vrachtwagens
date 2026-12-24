// Portugal: rijverboden. Er is geen algemeen rijverbod voor vrachtwagens, wel twee aparte regelingen:
// - VCI (binnenring Porto/Gaia): Decreto-Lei 155-A/2026, sinds 15-9-2026. Vrachtwagens > 3,5 t met 3 of meer assen en minstens
//   1,10 m hoog boven de eerste as mogen er op werkdagen ("dias úteis") van 7 tot 21 uur niet op.
// - Gevaarlijke stoffen: Portaria 281/2019, gewijzigd door Portaria 163/2021 (artikelen 2 t/m 5). Alleen het vasteland.
//
// banPT(nowMs) -> {vci, tank, eve, mon: {now: [{st, en}], next}, roads}
//   vci  = VCI Porto
//   tank = tankwagens met gevaarlijke stoffen, alle wegen, zon- en feestdagen (niet op een feestdag die op zaterdag of maandag valt)
//   eve  = 18-21 uur op de wegen in roads.eve: vrijdag, zondag, feestdagen en de dag ervoor (tankwagens: alleen vrijdag en de dag
//          voor een feestdag, op zondag geldt voor hen al het verbod op alle wegen)
//   mon  = maandag 7-10 uur, de stad in, op de wegen in roads.lis en roads.opo (niet in juli en augustus)
// De feestdagen worden uitgerekend; er hoeft dus geen kalender bijgewerkt te worden.
const HOUR = 3600e3, DAY = 24 * HOUR;
const isoPT = t => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z');

// Portugese wettijd (vasteland, zelfde zomertijdregels als de rest van de EU) -> UTC
function lisbonUTC(y, m, d, h) {
  const lastSun = mo => 31 - new Date(Date.UTC(y, mo, 31)).getUTCDay();
  const t = Date.UTC(y, m - 1, d, h);
  const summer = t >= Date.UTC(y, 2, lastSun(2), 1) && t < Date.UTC(y, 9, lastSun(9), 2);
  return t - (summer ? HOUR : 0);
}
function easter(y) {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = b >> 2, e = b % 4, g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30;
  const i = c >> 2, k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * m + 114;
  return Date.UTC(y, Math.floor(n / 31) - 1, n % 31 + 1);
}
// nationale feestdagen als "JJJJ-MM-DD" (Código do Trabalho, art. 234)
function holidaysPT(y) {
  const e = easter(y), day = t => new Date(t).toISOString().slice(0, 10);
  return new Set([...['01-01', '04-25', '05-01', '06-10', '08-15', '10-05', '11-01', '12-01', '12-08', '12-25'].map(x => y + '-' + x), day(e - 2 * DAY), day(e), day(e + 60 * DAY)]);
}

// Portaria 281/2019: artikel 3 (eve) en artikel 4 (lis = Lissabon in, opo = Porto in)
const ROADS = {
  eve: [['EN6', 'Lisboa – Cascais'], ['EN10', 'Infantado – Vila Franca de Xira'], ['EN14', 'Maia – Braga'], ['IC1', 'Coimbrões – Miramar'], ['EN209', 'Porto – Gondomar'],
    ['EN1', 'Carvalhos – Vila Nova de Gaia (Santo Ovídio)'], ['EN101', 'Braga – Vila Verde'], ['IC4 (EN125)', 'São João da Venda – Faro'], ['EN125', 'Faro – Olhão']],
  lis: [['A1', 'Alverca – Lisboa'], ['A5', 'CREL – Lisboa'], ['A8', 'Loures – Lisboa'], ['IC19', 'CREL – Lisboa (Damaia)'], ['EN6', 'Cascais – Lisboa'], ['EN10', 'Vila Franca de Xira – Alverca'], ['IC22', 'A9 – Odivelas']],
  opo: [['A3', 'IC24 – Porto'], ['A4', 'A3 – Matosinhos'], ['A28', 'Ponte da Arrábida – A4'], ['EN13', 'Moreira – Porto'], ['EN209', 'Gondomar – Porto'], ['EN222', 'Avintes – Porto'], ['A20', 'Ponte do Freixo – A3']]
};

function banPT(now) {
  const out = { vci: [], tank: [], eve: [], mon: [] };
  // de Portugese datum van nu; 1 dag terug voor een verbod dat al loopt, 14 dagen vooruit
  const today = Date.parse(new Date(now).toLocaleDateString('sv-SE', { timeZone: 'Europe/Lisbon' }) + 'T00:00:00Z');
  const hol = t => holidaysPT(new Date(t).getUTCFullYear()).has(new Date(t).toISOString().slice(0, 10));
  for (let i = -1; i <= 14; i++) {
    const t = today + i * DAY, D = new Date(t), wd = D.getUTCDay(), h = hol(t), eveOfHol = hol(t + DAY);
    const add = (k, a, b, x) => out[k].push({ st: lisbonUTC(D.getUTCFullYear(), D.getUTCMonth() + 1, D.getUTCDate(), a), en: lisbonUTC(D.getUTCFullYear(), D.getUTCMonth() + 1, D.getUTCDate(), b), ...x });
    if (wd >= 1 && wd <= 5 && !h) add('vci', 7, 21);
    if (wd === 0 || h && wd !== 6 && wd !== 1) add('tank', 0, 24, h ? { k: 'hol' } : {});
    if (wd === 5 || wd === 0 || h || eveOfHol) add('eve', 18, 21);
    if (wd === 1 && D.getUTCMonth() !== 6 && D.getUTCMonth() !== 7) add('mon', 7, 10);
  }
  // aansluitende dagen (feestdag + zondag) samenvoegen
  out.tank = out.tank.reduce((l, p) => { const z = l[l.length - 1]; if (z && z.en === p.st) { z.en = p.en; if (p.k) z.k = p.k; } else l.push({ ...p }); return l; }, []);
  const res = { roads: ROADS }, iso = p => p && { ...p, st: isoPT(p.st), en: isoPT(p.en) };
  for (const k in out) {
    const l = out[k].filter(p => p.en > now);
    res[k] = { now: l.filter(p => p.st <= now).map(iso), next: iso(l.find(p => p.st > now)) || null };
  }
  return res;
}

if (typeof module !== 'undefined') module.exports = { banPT, holidaysPT, lisbonUTC };
